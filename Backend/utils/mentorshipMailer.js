import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Op } from 'sequelize';
import { MentorshipSession, Notification, User } from '../models.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOGO_CID = 'rise-her-logo';

const LOGO_CANDIDATE_PATHS = [
  path.resolve(__dirname, '../../Frontend/public/rise-logo.png'),
  path.resolve(process.cwd(), '../Frontend/public/rise-logo.png'),
  path.resolve(process.cwd(), 'public/rise-logo.png')
];

function resolveBrandLogoPath() {
  for (const candidate of LOGO_CANDIDATE_PATHS) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Ignore inaccessible paths
    }
  }
  return null;
}

function getBrandLogoAttachment() {
  const logoPath = resolveBrandLogoPath();
  if (!logoPath) return [];
  return [
    {
      filename: 'rise-logo.png',
      path: logoPath,
      cid: LOGO_CID,
      contentDisposition: 'inline'
    }
  ];
}

function firstNameFrom(name = '') {
  const cleaned = String(name || '').trim();
  if (!cleaned) return '';
  return cleaned.split(/\s+/)[0];
}

let transporterPromise = null;
let cachedTransportKey = '';

function parseSmtpUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return { host: '', port: null, secure: null };
  if (/^smtps?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const isSmtps = parsed.protocol.toLowerCase() === 'smtps:';
      return {
        host: parsed.hostname || '',
        port: parsed.port ? Number(parsed.port) : isSmtps ? 465 : 587,
        secure: isSmtps
      };
    } catch {
      return { host: '', port: null, secure: null };
    }
  }
  return { host: trimmed, port: null, secure: null };
}

function resolveSmtpConfig() {
  const gmailUser = (process.env.GMAIL_USER || process.env.Email || process.env.EMAIL || '').trim();
  const rawGmailPass = (process.env.GMAIL_APP_PASSWORD || process.env.email_pwd || process.env.EMAIL_PWD || '').trim();
  const parsedServer = parseSmtpUrl(process.env.SMTP_URL || process.env.SMTP_SERVER || process.env.server || '');

  const host = (
    process.env.SMTP_HOST ||
    parsedServer.host ||
    (gmailUser && rawGmailPass ? 'smtp.gmail.com' : '')
  ).trim();
  const user = (process.env.SMTP_USER || gmailUser).trim();
  const rawPass = (process.env.SMTP_PASS || rawGmailPass).trim();
  const pass = host === 'smtp.gmail.com' ? rawPass.replace(/\s+/g, '') : rawPass;
  const port = Number(
    process.env.SMTP_PORT ||
    parsedServer.port ||
    (host === 'smtp.gmail.com' ? 465 : 587)
  );
  const secure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === 'true'
    : parsedServer.secure !== null
      ? parsedServer.secure
      : port === 465;
  const from = (
    process.env.SMTP_FROM ||
    (user ? `Rise Her Portal <${user}>` : 'Rise Her Portal <no-reply@generationrise.org>')
  ).trim();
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

const EMAIL_TONES = {
  navy: {
    ribbon: 'linear-gradient(90deg,#f74f22 0%,#fdc306 50%,#1a365f 100%)',
    badgeBg: 'rgba(253,195,6,0.16)',
    badgeBorder: 'rgba(253,195,6,0.5)',
    badgeText: '#fde68a',
    accent: '#fdc306',
    ctaBg: '#1a365f',
    ctaBorder: '#10284b',
    ctaText: '#ffffff'
  },
  course: {
    ribbon: 'linear-gradient(90deg,#f74f22 0%,#fdc306 55%,#22c55e 100%)',
    badgeBg: 'rgba(253,195,6,0.18)',
    badgeBorder: 'rgba(253,195,6,0.55)',
    badgeText: '#fde68a',
    accent: '#f74f22',
    ctaBg: '#1a365f',
    ctaBorder: '#10284b',
    ctaText: '#ffffff'
  },
  mentorship: {
    ribbon: 'linear-gradient(90deg,#4f46e5 0%,#6366f1 55%,#fdc306 100%)',
    badgeBg: 'rgba(129,140,248,0.22)',
    badgeBorder: 'rgba(165,180,252,0.5)',
    badgeText: '#e0e7ff',
    accent: '#4f46e5',
    ctaBg: '#4f46e5',
    ctaBorder: '#3730a3',
    ctaText: '#ffffff'
  },
  live: {
    ribbon: 'linear-gradient(90deg,#059669 0%,#10b981 60%,#fdc306 100%)',
    badgeBg: 'rgba(16,185,129,0.22)',
    badgeBorder: 'rgba(52,211,153,0.6)',
    badgeText: '#a7f3d0',
    accent: '#10b981',
    ctaBg: '#059669',
    ctaBorder: '#047857',
    ctaText: '#ffffff'
  },
  reminder: {
    ribbon: 'linear-gradient(90deg,#f74f22 0%,#f59e0b 55%,#fdc306 100%)',
    badgeBg: 'rgba(247,79,34,0.24)',
    badgeBorder: 'rgba(253,195,6,0.55)',
    badgeText: '#fef08a',
    accent: '#f59e0b',
    ctaBg: '#1a365f',
    ctaBorder: '#10284b',
    ctaText: '#ffffff'
  },
  announcement: {
    ribbon: 'linear-gradient(90deg,#1a365f 0%,#f74f22 50%,#fdc306 100%)',
    badgeBg: 'rgba(253,195,6,0.18)',
    badgeBorder: 'rgba(253,195,6,0.55)',
    badgeText: '#fde68a',
    accent: '#fdc306',
    ctaBg: '#1a365f',
    ctaBorder: '#10284b',
    ctaText: '#ffffff'
  }
};

export function renderRiseHerEmail({
  tone = 'navy',
  preheader = '',
  badge = 'Rise Her Update',
  heading = 'Rise Her Portal Update',
  greeting = '{{RECIPIENT_GREETING}}',
  intro = '',
  details = [],
  bodyTitle = '',
  body = '',
  highlights = [],
  ctaLabel = 'Open Rise Her Portal',
  ctaUrl = '',
  note = '',
  portalUrl = ''
}) {
  const palette = EMAIL_TONES[tone] || EMAIL_TONES.navy;
  const hasLogo = Boolean(resolveBrandLogoPath());
  const year = new Date().getFullYear();
  const cfg = resolveSmtpConfig();
  const homeUrl = portalUrl || `${cfg.frontendUrl}/#/dashboard`;
  const preheaderText = preheader || intro || heading;

  const filteredDetails = (details || []).filter((d) => d && d.label && d.value);
  const detailRows = filteredDetails
    .map((d, index) => {
      const isLast = index === filteredDetails.length - 1;
      const borderStyle = isLast ? '' : 'border-bottom:1px solid #e2e8f0;';
      return `
        <tr>
          <td style="padding:11px 16px;font-size:11px;font-weight:800;color:#64748b;text-transform:uppercase;letter-spacing:0.07em;vertical-align:top;width:34%;${borderStyle}">
            ${escapeHtml(d.label)}
          </td>
          <td style="padding:11px 16px;font-size:13px;font-weight:700;color:#0f172a;vertical-align:top;${borderStyle}">
            ${escapeHtml(d.value)}
          </td>
        </tr>`;
    })
    .join('');

  const highlightItems = (highlights || [])
    .filter(Boolean)
    .map(
      (item) => `
        <tr>
          <td style="padding:4px 0;font-size:13px;line-height:1.5;color:#334155;">
            <span style="display:inline-block;color:${palette.accent};font-weight:900;margin-right:8px;">&#10003;</span>${escapeHtml(item)}
          </td>
        </tr>`
    )
    .join('');

  const logoBlock = hasLogo
    ? `<img src="cid:${LOGO_CID}" alt="Rise Her" width="42" height="42" style="display:block;width:42px;height:42px;object-fit:contain;border:0;" />`
    : `<span style="display:inline-block;font-size:16px;font-weight:900;color:#1a365f;line-height:42px;">RH</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <title>${escapeHtml(heading)}</title>
</head>
<body style="margin:0;padding:0;background-color:#eef2f7;font-family:'Nunito Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1e293b;-webkit-font-smoothing:antialiased;">
  <!-- Hidden Inbox Preheader -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#eef2f7;">
    ${escapeHtml(preheaderText)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#eef2f7;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" style="width:100%;max-width:600px;background-color:#ffffff;border-radius:24px;overflow:hidden;border:1px solid #dbe3ee;box-shadow:0 12px 32px rgba(16,40,75,0.10);">
          <!-- Top Brand Accent Ribbon -->
          <tr>
            <td style="height:5px;background:${palette.ribbon};font-size:0;line-height:0;">&nbsp;</td>
          </tr>

          <!-- Hero Brand Header -->
          <tr>
            <td style="background-color:#1a365f;background-image:linear-gradient(135deg,#10284b 0%,#1a365f 62%,#23477a 100%);padding:28px 32px 26px;">
              <!-- Brand Masthead -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:22px;">
                <tr>
                  <td width="56" valign="middle">
                    <div style="width:48px;height:48px;border-radius:14px;background-color:#ffffff;border:2px solid rgba(253,195,6,0.75);padding:3px;text-align:center;box-sizing:border-box;">
                      ${logoBlock}
                    </div>
                  </td>
                  <td valign="middle" style="padding-left:12px;">
                    <div style="font-size:19px;font-weight:900;letter-spacing:-0.02em;color:#ffffff;line-height:1.15;">
                      Rise <span style="color:#fdc306;font-style:italic;">Her</span>
                    </div>
                    <div style="margin-top:3px;font-size:10px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#cbd5e1;">
                      Generation Rise Foundation
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block;padding:5px 12px;border-radius:999px;background-color:${palette.badgeBg};border:1px solid ${palette.badgeBorder};color:${palette.badgeText};font-size:10px;font-weight:800;letter-spacing:0.1em;text-transform:uppercase;white-space:nowrap;">
                      ${escapeHtml(badge)}
                    </span>
                  </td>
                </tr>
              </table>

              <!-- Email Title & Lead -->
              <h1 style="margin:0;font-size:23px;line-height:1.3;font-weight:900;color:#ffffff;letter-spacing:-0.015em;">
                ${escapeHtml(heading)}
              </h1>
              ${
                intro
                  ? `<p style="margin:10px 0 0;font-size:14px;line-height:1.55;color:#dbe7f5;font-weight:500;">${escapeHtml(intro)}</p>`
                  : ''
              }
            </td>
          </tr>

          <!-- Main Body Canvas -->
          <tr>
            <td style="padding:28px 32px 24px;">
              ${
                greeting
                  ? `<p style="margin:0 0 18px;font-size:14px;font-weight:700;color:#0f172a;">${escapeHtml(greeting)}</p>`
                  : ''
              }

              ${
                detailRows
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;margin-bottom:20px;">
                      ${detailRows}
                    </table>`
                  : ''
              }

              ${
                body
                  ? `<div style="margin-bottom:22px;padding:16px 18px;background-color:#fafbfd;border:1px solid #e8eef6;border-left:4px solid ${palette.accent};border-radius:12px;">
                      ${
                        bodyTitle
                          ? `<div style="margin-bottom:6px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#64748b;">${escapeHtml(bodyTitle)}</div>`
                          : ''
                      }
                      <div style="font-size:14px;line-height:1.68;color:#334155;white-space:pre-line;">${escapeHtml(body)}</div>
                    </div>`
                  : ''
              }

              ${
                highlightItems
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin-bottom:22px;padding:14px 16px;background-color:#fffbeb;border:1px solid #fde68a;border-radius:14px;">
                      <tr>
                        <td style="padding-bottom:6px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.12em;color:#92400e;">
                          Quick Preparation Checklist
                        </td>
                      </tr>
                      ${highlightItems}
                    </table>`
                  : ''
              }

              ${
                ctaUrl
                  ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 14px;">
                      <tr>
                        <td align="center" style="border-radius:14px;background-color:${palette.ctaBg};border-bottom:3px solid ${palette.ctaBorder};">
                          <a href="${escapeHtml(ctaUrl)}" target="_blank" style="display:inline-block;padding:13px 26px;font-size:13px;font-weight:800;letter-spacing:0.04em;color:${palette.ctaText};text-decoration:none;">
                            ${escapeHtml(ctaLabel)} &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                    <p style="margin:0 0 8px;font-size:11px;line-height:1.5;color:#94a3b8;word-break:break-all;">
                      Direct link: <a href="${escapeHtml(ctaUrl)}" style="color:#1a365f;text-decoration:underline;">${escapeHtml(ctaUrl)}</a>
                    </p>`
                  : ''
              }

              ${
                note
                  ? `<p style="margin:14px 0 0;padding-top:14px;border-top:1px dashed #e2e8f0;font-size:12px;line-height:1.6;color:#64748b;">${escapeHtml(note)}</p>`
                  : ''
              }
            </td>
          </tr>

          <!-- Branded Footer -->
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:20px 32px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="font-size:12px;font-weight:800;color:#1a365f;">
                    Rise <span style="color:#d99f00;">Her</span> <span style="color:#94a3b8;font-weight:600;">&middot;</span> Generation Rise Foundation
                  </td>
                  <td align="right" style="font-size:11px;font-weight:700;">
                    <a href="${escapeHtml(homeUrl)}" style="color:#1a365f;text-decoration:none;">Open Portal</a>
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:6px;font-size:11px;line-height:1.5;color:#64748b;">
                    Empowering university scholars across Rwanda through courses, mentorship, and community support.
                  </td>
                </tr>
                <tr>
                  <td colspan="2" style="padding-top:8px;font-size:10px;color:#94a3b8;">
                    &copy; ${year} Generation Rise Foundation &middot; Automated portal notification &mdash; please do not reply directly to this email.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function sendEmailToRecipients({ recipients, subject, text, html, attachments = [] }) {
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

  const logoAttachments = html && html.includes(`cid:${LOGO_CID}`) ? getBrandLogoAttachment() : [];
  const mergedAttachments = [...logoAttachments, ...(Array.isArray(attachments) ? attachments : [])];

  let sentCount = 0;
  let failed = 0;
  const errors = [];
  await Promise.all(
    validRecipients.map(async (recipient) => {
      try {
        const first = firstNameFrom(recipient.name);
        const greetingLine = first ? `Hello ${first},` : 'Hello,';
        const personalizedHtml = typeof html === 'string'
          ? html.replaceAll('{{RECIPIENT_GREETING}}', escapeHtml(greetingLine))
          : html;
        const personalizedText = typeof text === 'string'
          ? text.replaceAll('{{RECIPIENT_GREETING}}', greetingLine)
          : text;

        await transporter.sendMail({
          from: cfg.from,
          to: recipient.email,
          subject,
          text: personalizedText,
          html: personalizedHtml,
          ...(mergedAttachments.length ? { attachments: mergedAttachments } : {})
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
      error: 'SMTP is not configured yet. Add SMTP_HOST, SMTP_USER, and SMTP_PASS (or GMAIL_USER and GMAIL_APP_PASSWORD) to Backend/.env and restart the server.'
    };
  }

  const transporter = await getMailTransporter();
  if (!transporter) {
    return { ok: false, mode: 'error', error: 'Could not initialize email transporter.' };
  }

  await transporter.verify();
  const portalUrl = `${cfg.frontendUrl}/#/dashboard`;
  const result = await sendEmailToRecipients({
    recipients: [{ email: toEmail, name: 'Rise Her Admin' }],
    subject: 'Rise Her · Email Delivery Verified',
    text:
      `{{RECIPIENT_GREETING}}\n\n` +
      `Your Rise Her Portal email delivery (${cfg.provider}) is active and verified.\n` +
      `Courses, online mentorship invitations, broadcasts, and live classroom reminders are ready to send.\n\n` +
      `Portal: ${portalUrl}\n\n` +
      `— Rise Her · Generation Rise Foundation`,
    html: renderRiseHerEmail({
      tone: 'navy',
      preheader: 'Your Rise Her Portal Gmail SMTP email delivery is active and verified.',
      badge: 'SMTP Verified',
      heading: 'Email Delivery Is Active',
      intro: 'Your Rise Her Portal is connected and ready to deliver branded notifications.',
      details: [
        { label: 'Provider', value: cfg.provider },
        { label: 'SMTP Server', value: `${cfg.host}:${cfg.port} (${cfg.secure ? 'TLS/SSL' : 'STARTTLS'})` },
        { label: 'Sender Identity', value: cfg.from }
      ],
      bodyTitle: 'Enabled Automated Mailers',
      body: 'Broadcast announcements, Face-to-Face & Online Course schedules, Online Mentorship invitations, 1-day & exact-time reminders, and Live Classroom alerts.',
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

  const subject = `Rise Her Announcement: ${title}`;
  const text =
    `{{RECIPIENT_GREETING}}\n\n` +
    `${author} published a new broadcast on the Rise Her Portal.\n\n` +
    `Title: ${title}\n` +
    `Audience: ${audience}\n\n` +
    `${content}\n\n` +
    `Read in portal: ${portalUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    tone: 'announcement',
    preheader: `${author}: ${title}`,
    badge: 'Broadcast',
    heading: title,
    intro: `Published by ${author} for ${audience}.`,
    details: [
      { label: 'Published By', value: author },
      { label: 'Audience', value: audience }
    ],
    bodyTitle: 'Announcement Details',
    body: content,
    ctaLabel: 'View Broadcast in Portal',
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

  const subject = `Course Scheduled (In-Person): ${session.title}`;
  const text =
    `{{RECIPIENT_GREETING}}\n\n` +
    `A new face-to-face course has been scheduled for you.\n\n` +
    `Course: ${session.programName}\n` +
    `Topic: ${session.title}\n` +
    `Facilitator: ${session.mentorName}\n` +
    `Venue: ${session.venue || 'TBA'}\n` +
    `Date & Time: ${whenLabel}\n` +
    `Objectives: ${session.goal}\n\n` +
    `Open Courses workspace: ${portalUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    tone: 'course',
    preheader: `${session.title} at ${session.venue || 'Venue TBA'} · ${whenLabel}`,
    badge: 'In-Person Course',
    heading: session.title,
    intro: `${session.programName} · Facilitated by ${session.mentorName}`,
    details: [
      { label: 'Course', value: session.programName },
      { label: 'Format', value: 'Face-to-Face (In-Person)' },
      { label: 'Venue', value: session.venue || 'TBA' },
      { label: 'Date & Time', value: whenLabel },
      { label: 'Facilitator', value: session.mentorName }
    ],
    bodyTitle: 'Learning Objectives',
    body: session.goal,
    ctaLabel: 'View Course & Materials',
    ctaUrl: portalUrl,
    note: 'Please arrive on time and check your Courses workspace for any pre-reading materials or assignments.'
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

  const creator = session.createdById
    ? await User.findByPk(session.createdById, { attributes: ['id', 'role'] }).catch(() => null)
    : null;
  const isMentorSession = creator?.role === 'mentor';
  const sessionLabel = isMentorSession ? 'Online Mentorship' : 'Online Course';

  const cfg = resolveSmtpConfig();
  const liveUrl = `${cfg.frontendUrl}/#/live/${liveSessionId}`;
  const facilitator = hostName || session.mentorName || 'Your facilitator';
  const subject = `LIVE NOW: ${session.title} — Join ${sessionLabel}`;
  const text =
    `{{RECIPIENT_GREETING}}\n\n` +
    `${facilitator} has started the live ${sessionLabel.toLowerCase()} "${session.title}".\n\n` +
    `Join Live Classroom Now: ${liveUrl}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    tone: 'live',
    preheader: `${facilitator} is live now in "${session.title}" — click to join immediately.`,
    badge: 'Live Now',
    heading: `${session.title} Is Live Now`,
    intro: `${facilitator} has opened the live room. Join now to participate.`,
    details: [
      { label: isMentorSession ? 'Session Type' : 'Course', value: session.programName },
      { label: isMentorSession ? 'Mentor' : 'Facilitator', value: facilitator },
      { label: 'Classroom', value: 'Rise Her Live Video Room' }
    ],
    bodyTitle: isMentorSession ? 'Session Agenda' : 'Course Objectives',
    body: session.goal || '',
    ctaLabel: 'Join Live Room Now',
    ctaUrl: liveUrl,
    note: 'Attendance is recorded automatically as soon as you enter the live classroom.'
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

  let tone = isMentorSession ? 'mentorship' : 'course';
  let badge = kindTitle;
  let subject = '';
  let notifTitle = '';
  let intro = '';
  let preheader = '';
  let ctaLabel = 'Open Live Classroom';
  let highlights = [];
  let note = 'Automatic email reminders will be sent 1 day before the session and at the exact start time.';

  if (reminderType === 'day_before') {
    tone = 'reminder';
    badge = 'Tomorrow · Reminder';
    subject = `Reminder (Tomorrow): ${session.title} — ${kindTitle}`;
    notifTitle = `${kindTitle} Tomorrow: ${session.title}`;
    intro = `Friendly 1-day reminder for tomorrow’s ${kindLower} with ${session.mentorName}.`;
    preheader = `Tomorrow at ${whenLabel} · ${session.title}`;
    highlights = [
      'Join 5 minutes early to test your microphone and camera.',
      `Review any shared reference materials inside Rise Her → ${portalSection}.`
    ];
    note = 'Your live room link is ready below and will open directly in Rise Her.';
  } else if (reminderType === 'exact_time') {
    tone = 'live';
    badge = 'Starting Now';
    subject = `Starting Now: ${session.title} — Join ${kindTitle}`;
    notifTitle = `${kindTitle} Starting Now: ${session.title}`;
    intro = `Your ${kindLower} with ${session.mentorName} is starting right now!`;
    preheader = `Starting now · Click to join "${session.title}" live.`;
    ctaLabel = 'Join Live Room Now';
    note = `Click the button above or open Rise Her → ${portalSection} to enter the room.`;
  } else {
    badge = `New ${kindTitle}`;
    subject = `Scheduled: ${session.title} (${kindTitle})`;
    notifTitle = `${kindTitle} Scheduled: ${session.title}`;
    intro = `${session.mentorName} scheduled an upcoming ${kindLower} for you.`;
    preheader = `${whenLabel} · ${session.title} with ${session.mentorName}`;
  }

  const text =
    `{{RECIPIENT_GREETING}}\n\n` +
    `${intro}\n\n` +
    `${isMentorSession ? 'Mentorship' : 'Course'}: ${session.programName}\n` +
    `Topic: ${session.title}\n` +
    `${isMentorSession ? 'Mentor' : 'Facilitator'}: ${session.mentorName}\n` +
    `Date & Time: ${whenLabel}\n` +
    `Format: Online Live Classroom\n` +
    `Live Classroom Link: ${liveUrl}\n` +
    `Agenda / Objectives: ${session.goal}\n\n` +
    `${note}\n\n` +
    `— Rise Her · Generation Rise Foundation`;

  const html = renderRiseHerEmail({
    tone,
    preheader,
    badge,
    heading: session.title,
    intro,
    details: [
      { label: isMentorSession ? 'Program' : 'Course', value: session.programName },
      { label: 'Format', value: 'Online Live Classroom' },
      { label: isMentorSession ? 'Mentor' : 'Facilitator', value: session.mentorName },
      { label: 'Date & Time', value: whenLabel }
    ],
    bodyTitle: isMentorSession ? 'Session Agenda' : 'Course Objectives',
    body: session.goal && session.goal !== session.title ? session.goal : '',
    highlights,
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
