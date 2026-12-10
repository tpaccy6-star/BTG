import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Op } from 'sequelize';
import { MentorshipSession, Notification, User } from '../models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

let transporterPromise = null;
let cachedTransportKey = '';

function cleanEnvValue(value) {
  return String(value || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
}

function parseServerUrl(rawServer) {
  const cleaned = cleanEnvValue(rawServer);
  if (!cleaned) return { host: '', port: null, secure: null };

  try {
    const withScheme = /^smtps?:\/\//i.test(cleaned) ? cleaned : `smtp://${cleaned}`;
    const parsed = new URL(withScheme);
    const isSmtps = parsed.protocol.toLowerCase() === 'smtps:';
    const port = parsed.port ? Number(parsed.port) : isSmtps ? 465 : 587;
    return {
      host: parsed.hostname || '',
      port: Number.isFinite(port) && port > 0 ? port : isSmtps ? 465 : 587,
      secure: isSmtps || port === 465
    };
  } catch {
    return { host: cleaned, port: null, secure: null };
  }
}

function resolveSmtpConfig() {
  const gmailUser = cleanEnvValue(process.env.GMAIL_USER);
  const gmailPass = cleanEnvValue(process.env.GMAIL_APP_PASSWORD);
  const envEmail = cleanEnvValue(process.env.Email || process.env.EMAIL || process.env.MAIL_USER);
  const envPwd = cleanEnvValue(
    process.env.email_pwd || process.env.EMAIL_PWD || process.env.EMAIL_PASSWORD || process.env.MAIL_PASS
  );
  const parsedServer = parseServerUrl(
    process.env.SMTP_URL || process.env.server || process.env.SERVER || process.env.MAIL_SERVER || process.env.SMTP_SERVER
  );

  const user = cleanEnvValue(process.env.SMTP_USER) || gmailUser || envEmail;
  const rawPass = cleanEnvValue(process.env.SMTP_PASS) || gmailPass || envPwd;
  const isGmailAddress = /@gmail\.com$/i.test(user);
  const host =
    cleanEnvValue(process.env.SMTP_HOST) ||
    parsedServer.host ||
    ((gmailUser && gmailPass) || (isGmailAddress && rawPass) ? 'smtp.gmail.com' : '');

  // Strip spaces from Gmail App Passwords (e.g. "abcd efgh ijkl mnop")
  const pass = host === 'smtp.gmail.com' ? rawPass.replace(/\s+/g, '') : rawPass;

  const port = Number(
    cleanEnvValue(process.env.SMTP_PORT) ||
    parsedServer.port ||
    (host === 'smtp.gmail.com' ? 465 : 587)
  );
  const secure = process.env.SMTP_SECURE !== undefined
    ? cleanEnvValue(process.env.SMTP_SECURE) === 'true'
    : parsedServer.secure !== null
      ? parsedServer.secure
      : port === 465;
  const from =
    cleanEnvValue(process.env.SMTP_FROM) ||
    (user ? `Rise Her Portal <${user}>` : 'Rise Her Portal <no-reply@generationrise.org>');
  const frontendUrl = (process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173')
    .trim()
    .replace(/\/$/, '');

  return {
    configured: Boolean(host && user && pass),
    provider: host === 'smtp.gmail.com' ? 'Gmail SMTP' : host ? 'Custom SMTP' : 'Not configured (console fallback)',
    host,
    port,
    secure,
    user,
    pass,
    from,
    frontendUrl
  };
}

export function getEmailConfigStatus() {
  const cfg = resolveSmtpConfig();
  return {
    configured: cfg.configured,
    provider: cfg.provider,
    host: cfg.host || null,
    port: cfg.configured ? cfg.port : null,
    secure: cfg.configured ? cfg.secure : null,
    from: cfg.from,
    frontendUrl: cfg.frontendUrl
  };
}

async function getMailTransporter() {
  const cfg = resolveSmtpConfig();
  if (!cfg.configured) {
    return null;
  }

  const key = `${cfg.host}|${cfg.port}|${cfg.secure}|${cfg.user}`;
  if (!transporterPromise || cachedTransportKey !== key) {
    cachedTransportKey = key;
    transporterPromise = (async () => {
      try {
        const nodemailer = await import('nodemailer');
        return nodemailer.default.createTransport({
          host: cfg.host,
          port: cfg.port,
          secure: cfg.secure,
          auth: { user: cfg.user, pass: cfg.pass }
        });
      } catch (err) {
        console.error('Failed to initialize nodemailer transport:', err.message);
        transporterPromise = null;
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

function escapeHtml(value = '') {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderRiseHerEmail({
  badge = 'Rise Her Class Announcement',
  heading = 'Rise Her Portal Update',
  intro = '',
  details = [],
  body = '',
  ctaLabel = 'Open Rise Her Portal',
  ctaUrl = '',
  note = ''
}) {
  const detailRows = (details || [])
    .filter((d) => d && d.label && d.value)
    .map(
      (d) => `
        <tr>
          <td style="padding:8px 12px;font-size:12px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.05em;border-bottom:1px solid #e2e8f0;width:34%;">${escapeHtml(d.label)}</td>
          <td style="padding:8px 12px;font-size:13px;font-weight:600;color:#0f172a;border-bottom:1px solid #e2e8f0;">${escapeHtml(d.value)}</td>
        </tr>`
    )
    .join('');

  return `
  <div style="margin:0;padding:24px 12px;background:#f4f6fa;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
    <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 24px rgba(26,54,95,0.08);">
      <div style="background:linear-gradient(135deg,#1a365f 0%,#0f2342 100%);padding:24px 28px;border-bottom:4px solid #fdc306;">
        <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(253,195,6,0.18);border:1px solid rgba(253,195,6,0.45);color:#fde68a;font-size:10px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;">
          ${escapeHtml(badge)}
        </span>
        <h1 style="margin:12px 0 4px;font-size:22px;line-height:1.3;color:#ffffff;font-weight:800;">
          ${escapeHtml(heading)}
        </h1>
        ${intro ? `<p style="margin:6px 0 0;font-size:13px;line-height:1.5;color:#cbd5e1;">${escapeHtml(intro)}</p>` : ''}
      </div>

      <div style="padding:24px 28px;">
        ${
          detailRows
            ? `<table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;margin-bottom:18px;">${detailRows}</table>`
            : ''
        }
        ${
          body
            ? `<div style="font-size:14px;line-height:1.65;color:#334155;white-space:pre-line;margin-bottom:20px;">${escapeHtml(body)}</div>`
            : ''
        }
        ${
          ctaUrl
            ? `<div style="margin:22px 0 12px;">
                <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;border-radius:12px;background:#1a365f;color:#ffffff;text-decoration:none;font-size:13px;font-weight:800;letter-spacing:0.04em;">
                  ${escapeHtml(ctaLabel)}
                </a>
              </div>`
            : ''
        }
        ${note ? `<p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#64748b;">${escapeHtml(note)}</p>` : ''}
      </div>

      <div style="background:#f8fafc;padding:16px 28px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
        <strong>Rise Her</strong> · Generation Rise Foundation
      </div>
    </div>
  </div>`;
}

export async function sendEmailToRecipients({ recipients, subject, text, html }) {
  const validRecipients = (recipients || []).filter((r) => r?.email);
  if (!validRecipients.length) {
    return { sentCount: 0, mode: 'none', failed: 0 };
  }

  const cfg = resolveSmtpConfig();
  const transporter = await getMailTransporter();

  if (!transporter) {
    console.log(
      `[Rise Her Email Fallback] Subject="${subject}" -> ${validRecipients.length} recipient(s): ${validRecipients.map((r) => r.email).join(', ')}`
    );
    return {
      sentCount: validRecipients.length,
      mode: 'queued_in_app_and_log',
      failed: 0
    };
  }

  let sentCount = 0;
  let failed = 0;
  const errors = [];
  await Promise.all(
    validRecipients.map(async (recipient) => {
      try {
        await transporter.sendMail({
          from: cfg.from,
          to: recipient.email,
          subject,
          text,
          html
        });
        sentCount += 1;
      } catch (err) {
        failed += 1;
        errors.push(`${recipient.email}: ${err.message}`);
        console.error(`[Rise Her Email Error] Failed sending to ${recipient.email}:`, err.message);
      }
    })
  );

  return { sentCount, mode: 'smtp', failed, ...(errors.length ? { errors } : {}) };
}

export async function sendTestEmail(toEmail) {
  const cfg = resolveSmtpConfig();
  if (!cfg.configured) {
    return {
      ok: false,
      mode: 'not_configured',
      error: 'SMTP is not configured yet. Add Email, email_pwd, and server (or SMTP_HOST, SMTP_USER, and SMTP_PASS) to Backend/.env and restart the server.'
    };
  }

  const transporter = await getMailTransporter();
  if (!transporter) {
    return { ok: false, mode: 'error', error: 'Could not initialize email transporter.' };
  }

  await transporter.verify();
  const portalUrl = `${cfg.frontendUrl}/#/dashboard`;
  const result = await sendEmailToRecipients({
    recipients: [{ email: toEmail }],
    subject: 'Rise Her Email Configuration Test',
    text: `Your Rise Her class announcement email configuration (${cfg.provider}) is active and working!\n\nPortal: ${portalUrl}`,
    html: renderRiseHerEmail({
      badge: 'SMTP Verification',
      heading: 'Email Delivery Is Active',
      intro: 'Class announcements, mentorship invitations, and live classroom reminders are ready to send.',
      details: [
        { label: 'Provider', value: cfg.provider },
        { label: 'SMTP Host', value: `${cfg.host}:${cfg.port}` },
        { label: 'Sender', value: cfg.from }
      ],
      ctaLabel: 'Open Rise Her Portal',
      ctaUrl: portalUrl
    })
  });

  if (result.failed > 0) {
    return {
      ok: false,
      mode: 'smtp',
      error: result.errors?.[0] || 'Failed to deliver test email.'
    };
  }
  return { ok: true, mode: 'smtp', sentCount: result.sentCount, to: toEmail };
}

export async function sendClassAnnouncementEmail({
  recipients,
  title,
  content,
  author,
  cohortName = null,
  targetRole = 'all'
}) {
  const cfg = resolveSmtpConfig();
  const portalUrl = `${cfg.frontendUrl}/#/announcements`;
  const audience = cohortName
    ? cohortName
    : targetRole === 'all'
    ? 'All Rise Her Members'
    : `${String(targetRole).charAt(0).toUpperCase()}${String(targetRole).slice(1)}s`;

  const subject = `Rise Her Class Announcement: ${title}`;
  const text =
    `Hello,\n\n` +
    `${author} posted a new announcement on the Rise Her portal.\n\n` +
    `Title: ${title}\n` +
    `Audience: ${audience}\n\n` +
    `${content}\n\n` +
    `View in portal: ${portalUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    badge: 'Class Announcement',
    heading: title,
    intro: `Posted by ${author}`,
    details: [
      { label: 'Posted By', value: author },
      { label: 'Audience', value: audience }
    ],
    body: content,
    ctaLabel: 'View Announcement in Portal',
    ctaUrl: portalUrl
  });

  return sendEmailToRecipients({ recipients, subject, text, html });
}

export async function dispatchFaceToFaceClassEmail(session) {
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

  const cfg = resolveSmtpConfig();
  const portalUrl = `${cfg.frontendUrl}/#/courses`;
  const whenLabel = session.scheduledAt
    ? new Date(session.scheduledAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Date & time TBA';

  const subject = `Course Scheduled (In-Person): ${session.programName} — ${session.title}`;
  const text =
    `Hello,\n\n` +
    `A new face-to-face course has been scheduled.\n\n` +
    `Course: ${session.programName}\n` +
    `Topic: ${session.title}\n` +
    `Facilitator: ${session.mentorName}\n` +
    `Venue: ${session.venue || 'TBA'}\n` +
    `Date & Time: ${whenLabel}\n` +
    `Goal: ${session.goal}\n\n` +
    `Open portal: ${portalUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    badge: 'Face-to-Face Course',
    heading: `${session.programName} — ${session.title}`,
    intro: `Facilitated by ${session.mentorName}`,
    details: [
      { label: 'Format', value: 'Face-to-Face (In-Person)' },
      { label: 'Venue', value: session.venue || 'TBA' },
      { label: 'Date & Time', value: whenLabel },
      { label: 'Facilitator', value: session.mentorName }
    ],
    body: session.goal,
    ctaLabel: 'View Class & Materials',
    ctaUrl: portalUrl
  });

  return sendEmailToRecipients({ recipients: scholars, subject, text, html });
}

export async function dispatchLiveClassStartedEmail(session, liveSessionId, hostName) {
  const scholarIds = safeParseJsonArray(session.scholarIdsJson);
  if (!scholarIds.length) {
    return { sentCount: 0, mode: 'none' };
  }

  const scholars = await User.findAll({
    where: { id: { [Op.in]: scholarIds }, role: 'scholar' },
    attributes: ['id', 'name', 'email']
  });
  if (!scholars.length) {
    return { sentCount: 0, mode: 'none' };
  }

  const cfg = resolveSmtpConfig();
  const liveUrl = `${cfg.frontendUrl}/#/live/${liveSessionId}`;
  const facilitator = hostName || session.mentorName || 'Your instructor';
  const subject = `LIVE NOW: ${session.title} — Join Class`;
  const text =
    `Hello,\n\n` +
    `${facilitator} has started the live online class "${session.title}" (${session.programName}).\n\n` +
    `Join Live Classroom Now: ${liveUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    badge: 'Live Class Started',
    heading: `${session.title} Is Live Now`,
    intro: `${facilitator} has opened the online classroom. Join now to participate.`,
    details: [
      { label: 'Program', value: session.programName },
      { label: 'Facilitator', value: facilitator },
      { label: 'Format', value: 'Online Live Classroom' }
    ],
    body: session.goal || '',
    ctaLabel: 'Join Live Class Now',
    ctaUrl: liveUrl
  });

  return sendEmailToRecipients({ recipients: scholars, subject, text, html });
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

  const cfg = resolveSmtpConfig();
  const whenLabel = session.scheduledAt
    ? new Date(session.scheduledAt).toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short'
      })
    : 'Scheduled time TBA';

  const creator = session.createdById
    ? await User.findByPk(session.createdById, { attributes: ['id', 'role'] }).catch(() => null)
    : null;
  const isMentorSession = creator?.role === 'mentor';
  const kindTitle = isMentorSession ? 'Online Mentorship' : 'Online Course';
  const kindLower = isMentorSession ? 'online mentorship session' : 'online course';
  const portalSection = isMentorSession ? 'Mentorship' : 'Courses';
  const fallbackHash = isMentorSession ? '#/mentorship' : '#/courses';

  const liveHash = session.liveSessionId ? `#/live/${session.liveSessionId}` : fallbackHash;
  const liveUrl = `${cfg.frontendUrl}/${liveHash}`;

  let badge = `${kindTitle} Scheduled`;
  let subject = '';
  let notifTitle = '';
  let intro = '';
  let ctaLabel = 'Open Live Classroom';
  let note = 'Automatic email reminders will be sent 1 day before the class and at the exact start time.';

  if (reminderType === 'day_before') {
    badge = `Tomorrow · ${isMentorSession ? 'Mentorship' : 'Course'} Reminder`;
    subject = `Reminder (Tomorrow): ${session.programName} — ${session.title}`;
    notifTitle = `${kindTitle} Tomorrow: ${session.title}`;
    intro = `This is your 1-day reminder for tomorrow’s ${kindLower}.`;
    note = 'Log in early to review reference materials and test your audio/camera.';
  } else if (reminderType === 'exact_time') {
    badge = 'Starting Now';
    subject = `Starting Now: ${session.programName} — ${session.title}`;
    notifTitle = `${kindTitle} Starting Now: ${session.title}`;
    intro = `Your ${kindLower} live class is starting now!`;
    ctaLabel = 'Join Live Class Now';
    note = `Click the button above or open Rise Her → Program Suite → ${portalSection} to join.`;
  } else {
    badge = `New ${kindTitle}`;
    subject = `New ${kindTitle} Scheduled: ${session.programName} — ${session.title}`;
    notifTitle = `${kindTitle} Scheduled: ${session.title}`;
    intro = `${session.mentorName} has scheduled a new ${kindLower} live class for you.`;
  }

  const text =
    `Hello,\n\n` +
    `${intro}\n\n` +
    `Program: ${session.programName}\n` +
    `Session: ${session.title}\n` +
    `Facilitator: ${session.mentorName}\n` +
    `Date & Time: ${whenLabel}\n` +
    `Format: Online Live Classroom\n` +
    `Live Classroom Link: ${liveUrl}\n` +
    `Goal: ${session.goal}\n\n` +
    `${note}\n`;

  const html = renderRiseHerEmail({
    badge,
    heading: `${session.programName} — ${session.title}`,
    intro,
    details: [
      { label: 'Format', value: 'Online Live Classroom' },
      { label: 'Facilitator', value: session.mentorName },
      { label: 'Date & Time', value: whenLabel }
    ],
    body: session.goal,
    ctaLabel,
    ctaUrl: liveUrl,
    note
  });

  const emailResult = await sendEmailToRecipients({
    recipients: scholars,
    subject,
    text,
    html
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
  setTimeout(() => {
    runMentorshipReminderSweep();
  }, 5000);
  schedulerInterval = setInterval(() => {
    runMentorshipReminderSweep();
  }, 60 * 1000);
  const cfg = resolveSmtpConfig();
  console.log(
    `Mentorship & class email scheduler started (checks every 60s · email mode: ${cfg.configured ? cfg.provider : 'console fallback — configure SMTP in Backend/.env'}).`
  );
}
