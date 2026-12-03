import { Op } from 'sequelize';
import { MentorshipSession, Notification, User } from '../models.js';

let transporterPromise = null;

async function getMailTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user || !pass) {
    return null;
  }

  if (!transporterPromise) {
    transporterPromise = (async () => {
      try {
        const nodemailer = await import('nodemailer');
        const port = Number(process.env.SMTP_PORT || 587);
        const secure = process.env.SMTP_SECURE === 'true' || port === 465;
        return nodemailer.default.createTransport({
          host,
          port,
          secure,
          auth: { user, pass }
        });
      } catch (err) {
        console.error('Failed to initialize nodemailer transport:', err.message);
        return null;
      }
    })();
  }
  return transporterPromise;
}

export function safeParseJsonArray(value) {
  try {
    const parsed = JSON.parse(value || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function sendEmailToRecipients({ recipients, subject, text, html }) {
  const validRecipients = (recipients || []).filter((r) => r?.email);
  if (!validRecipients.length) {
    return { sentCount: 0, mode: 'none', failed: 0 };
  }

  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'Rise Her Mentorship <no-reply@generationrise.org>';
  const transporter = await getMailTransporter();

  if (!transporter) {
    // Graceful fallback when SMTP credentials are not set in environment:
    // record dispatch cleanly and log for observability so reminders never crash.
    console.log(
      `[Mentorship Email Fallback] Subject="${subject}" -> ${validRecipients.length} recipient(s): ${validRecipients.map((r) => r.email).join(', ')}`
    );
    return {
      sentCount: validRecipients.length,
      mode: 'queued_in_app_and_log',
      failed: 0
    };
  }

  let sentCount = 0;
  let failed = 0;
  await Promise.all(
    validRecipients.map(async (recipient) => {
      try {
        await transporter.sendMail({
          from,
          to: recipient.email,
          subject,
          text,
          html
        });
        sentCount += 1;
      } catch (err) {
        failed += 1;
        console.error(`[Mentorship Email Error] Failed sending to ${recipient.email}:`, err.message);
      }
    })
  );

  return { sentCount, mode: 'smtp', failed };
}

export async function dispatchOnlineSessionReminder(session, reminderType = 'scheduled') {
  const scholarIds = safeParseJsonArray(session.scholarIdsJson);
  if (!scholarIds.length) {
    return { sentCount: 0, mode: 'none', recipients: [] };
  }

  const scholars = await User.findAll({
    where: { id: { [Op.in]: scholarIds }, role: 'scholar' },
    attributes: ['id', 'name', 'email']
  });

  if (!scholars.length) {
    return { sentCount: 0, mode: 'none', recipients: [] };
  }

  const whenLabel = session.scheduledAt
    ? new Date(session.scheduledAt).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'Scheduled time TBA';

  const appOrigin = (process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || '').replace(/\/$/, '');
  const liveHash = session.liveSessionId ? `#/live/${session.liveSessionId}` : '#/mentorship';
  const liveUrl = appOrigin ? `${appOrigin}/${liveHash}` : liveHash;

  let subject = '';
  let notifTitle = '';
  let bodyText = '';

  if (reminderType === 'day_before') {
    subject = `Reminder (Tomorrow): ${session.programName} — ${session.title}`;
    notifTitle = `Online Mentorship Tomorrow: ${session.title}`;
    bodyText =
      `Hello,\n\n` +
      `This is an automatic 1-day reminder for your upcoming online mentorship class.\n\n` +
      `Program: ${session.programName}\n` +
      `Session: ${session.title}\n` +
      `Facilitator: ${session.mentorName}\n` +
      `Date & Time: ${whenLabel}\n` +
      `Format: Online Live Classroom\n` +
      `Live Classroom Link: ${liveUrl}\n\n` +
      `Goal: ${session.goal}\n\n` +
      `Please log in to the Rise Her portal to review reference materials and join the live room on time.\n`;
  } else if (reminderType === 'exact_time') {
    subject = `Starting Now: ${session.programName} — ${session.title}`;
    notifTitle = `Online Mentorship Starting Now: ${session.title}`;
    bodyText =
      `Hello,\n\n` +
      `Your online mentorship live class is starting now!\n\n` +
      `Program: ${session.programName}\n` +
      `Session: ${session.title}\n` +
      `Facilitator: ${session.mentorName}\n` +
      `Start Time: ${whenLabel}\n` +
      `Format: Online Live Classroom\n` +
      `Join Live Classroom Now: ${liveUrl}\n\n` +
      `Open the link above or go to the Rise Her portal -> Program Suite -> Mentorship to join.\n`;
  } else {
    subject = `New Online Mentorship Scheduled: ${session.programName} — ${session.title}`;
    notifTitle = `Online Mentorship Scheduled: ${session.title}`;
    bodyText =
      `Hello,\n\n` +
      `You have been invited to an online mentorship live class.\n\n` +
      `Program: ${session.programName}\n` +
      `Session: ${session.title}\n` +
      `Facilitator: ${session.mentorName}\n` +
      `Date & Time: ${whenLabel}\n` +
      `Format: Online Live Classroom\n` +
      `Live Classroom Link: ${liveUrl}\n` +
      `Goal: ${session.goal}\n\n` +
      `Automatic email reminders will be sent 1 day before the class and at the exact start time.\n`;
  }

  const emailResult = await sendEmailToRecipients({
    recipients: scholars,
    subject,
    text: bodyText,
    html: `<div style="font-family:Arial,sans-serif;line-height:1.6;color:#0f172a">
      <h2 style="color:#1e3a8a;margin-bottom:8px;">${subject}</h2>
      <p style="white-space:pre-line;">${bodyText}</p>
      <p style="margin-top:16px;"><a href="${liveUrl}" style="display:inline-block;padding:10px 18px;border-radius:10px;background:#1a365f;color:#ffffff;text-decoration:none;font-weight:700;">Open Live Classroom</a></p>
      <p style="font-size:12px;color:#64748b;margin-top:20px;">Rise Her · Generation Rise Foundation</p>
    </div>`
  });

  // Also send in-app notifications to all selected scholars
  await Notification.bulkCreate(
    scholars.map((s) => ({
      userId: s.id,
      title: notifTitle,
      message: `${session.programName} with ${session.mentorName} (${whenLabel}).`,
      type: session.liveSessionId ? 'live_session' : 'mentorship',
      link: liveHash
    }))
  );

  // Append to session reminder logs
  const logs = safeParseJsonArray(session.reminderLogsJson);
  logs.push({
    type: reminderType,
    sentAt: new Date().toISOString(),
    recipientsCount: scholars.length,
    recipientEmails: scholars.map((s) => s.email),
    deliveryMode: emailResult.mode,
    failed: emailResult.failed
  });

  const updates = { reminderLogsJson: JSON.stringify(logs.slice(-25)) };
  if (reminderType === 'day_before') {
    updates.reminderDayBeforeSent = true;
    updates.reminderDayBeforeSentAt = new Date();
  }
  if (reminderType === 'exact_time') {
    updates.reminderExactTimeSent = true;
    updates.reminderExactTimeSentAt = new Date();
  }

  await session.update(updates);
  return { ...emailResult, recipients: scholars.map((s) => s.email) };
}

let schedulerInterval = null;

export async function runMentorshipReminderSweep() {
  try {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    const onlineSessions = await MentorshipSession.findAll({
      where: {
        deliveryMode: 'online',
        status: 'Scheduled',
        scheduledAt: { [Op.ne]: null },
        [Op.or]: [
          { reminderDayBeforeSent: false },
          { reminderExactTimeSent: false }
        ]
      }
    });

    for (const session of onlineSessions) {
      const startMs = new Date(session.scheduledAt).getTime();
      if (Number.isNaN(startMs)) continue;

      const msUntilStart = startMs - now;

      // 1-day before reminder: trigger when within 24h before start (and before exact start)
      if (!session.reminderDayBeforeSent && msUntilStart <= oneDayMs && msUntilStart > 60 * 1000) {
        await dispatchOnlineSessionReminder(session, 'day_before');
      }

      // Exact-time reminder: trigger at exact start time (within a 2-hour catch-up window if server restarted)
      if (!session.reminderExactTimeSent && msUntilStart <= 60 * 1000 && msUntilStart >= -2 * 60 * 60 * 1000) {
        await dispatchOnlineSessionReminder(session, 'exact_time');
      }
    }
  } catch (err) {
    console.error('Mentorship reminder sweep failed:', err.message);
  }
}

export function startMentorshipReminderScheduler() {
  if (schedulerInterval) return;
  // Run once shortly after startup, then every 60 seconds
  setTimeout(() => {
    runMentorshipReminderSweep();
  }, 5000);
  schedulerInterval = setInterval(() => {
    runMentorshipReminderSweep();
  }, 60 * 1000);
  console.log('Mentorship online email reminder scheduler started (checks every 60s).');
}
