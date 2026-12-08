import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import { Notification, SchoolMeetingReport, User } from '../models.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
router.use(authenticateToken);

const uploadDir = path.resolve(
  process.env.PROGRAM_UPLOAD_DIR || path.join(process.cwd(), 'private_uploads')
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});

const allowedExtensions = new Map([
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.txt', 'text/plain'],
  ['.csv', 'text/csv'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp']
]);

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function reportIncludes() {
  return [
    { model: User, as: 'collaborator', attributes: ['id', 'name', 'email', 'university', 'phone', 'initials', 'avatarUrl'] },
    { model: User, as: 'reviewedBy', attributes: ['id', 'name', 'role'], required: false }
  ];
}

function serializeReport(record) {
  const item = record?.get ? record.get({ plain: true }) : record;
  return {
    id: item.id,
    collaborator_id: item.collaboratorId,
    collaborator_name: item.collaborator?.name || 'Collaborator',
    collaborator_email: item.collaborator?.email || '',
    collaborator_school: item.collaborator?.university || item.schoolName,
    collaborator_initials: item.collaborator?.initials || 'CO',
    collaborator_avatar: item.collaborator?.avatarUrl || null,
    school_name: item.schoolName,
    program_name: item.programName,
    meeting_title: item.meetingTitle,
    meeting_date: item.meetingDate,
    attendees_count: item.attendeesCount ?? 0,
    summary: item.summary,
    key_outcomes: item.keyOutcomes || '',
    challenges: item.challenges || '',
    next_steps: item.nextSteps || '',
    attachment: item.attachmentStorageKey
      ? {
          file_name: item.attachmentName,
          content_type: item.attachmentContentType,
          file_size: item.attachmentSize
        }
      : null,
    status: item.status || 'Submitted',
    admin_feedback: item.adminFeedback || '',
    reviewed_by_name: item.reviewedBy?.name || null,
    reviewed_at: item.reviewedAt || null,
    created_at: item.createdAt,
    updated_at: item.updatedAt
  };
}

async function saveAttachment(file) {
  const safeName = path
    .basename(file.originalname || 'report')
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .slice(0, 255);
  const ext = path.extname(safeName).toLowerCase();
  const contentType = allowedExtensions.get(ext);
  if (!safeName || !contentType) {
    const err = new Error('Unsupported file type. Allowed: PDF, Word, PowerPoint, Excel, TXT, CSV, PNG, JPG, WEBP.');
    err.status = 415;
    throw err;
  }
  await fs.mkdir(uploadDir, { recursive: true });
  const storageKey = `col_${randomUUID().replaceAll('-', '')}${ext}`;
  await fs.writeFile(path.join(uploadDir, storageKey), file.buffer, { flag: 'wx' });
  return {
    attachmentName: safeName,
    attachmentStorageKey: storageKey,
    attachmentContentType: contentType,
    attachmentSize: file.size || file.buffer.length
  };
}

// 1. List School Meeting Reports (Collaborator sees own; Admin/Teacher/CEO sees all)
router.get('/', asyncRoute(async (req, res) => {
  if (!['collaborator', 'admin', 'teacher', 'ceo'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  const where = req.user.role === 'collaborator' ? { collaboratorId: req.user.id } : {};
  const reports = await SchoolMeetingReport.findAll({
    where,
    include: reportIncludes(),
    order: [['meetingDate', 'DESC'], ['createdAt', 'DESC']]
  });
  res.json(reports.map(serializeReport));
}));

// 2. Submit a New School Meeting Report (Collaborator or Admin)
router.post('/', upload.single('file'), asyncRoute(async (req, res) => {
  if (!['collaborator', 'admin'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Only collaborators and administrators can submit school meeting reports.' });
  }

  const account = await User.findByPk(req.user.id, { attributes: ['id', 'name', 'university'] });
  const schoolName = String(req.body?.school_name || account?.university || '').trim();
  const programName = String(req.body?.program_name || 'School Volunteering Program').trim();
  const meetingTitle = String(req.body?.meeting_title || '').trim();
  const meetingDate = String(req.body?.meeting_date || new Date().toISOString().slice(0, 10)).trim();
  const attendeesCount = Math.max(0, parseInt(req.body?.attendees_count, 10) || 0);
  const summary = String(req.body?.summary || '').trim();
  const keyOutcomes = String(req.body?.key_outcomes || '').trim();
  const challenges = String(req.body?.challenges || '').trim();
  const nextSteps = String(req.body?.next_steps || '').trim();

  if (!schoolName || schoolName.length < 2) {
    return res.status(422).json({ error: 'School name is required.' });
  }
  if (!meetingTitle || meetingTitle.length < 2) {
    return res.status(422).json({ error: 'Meeting title is required.' });
  }
  if (!summary || summary.length < 5) {
    return res.status(422).json({ error: 'Please write a summary of the school meeting and activities.' });
  }

  let fileMeta = {};
  if (req.file) {
    fileMeta = await saveAttachment(req.file);
  }

  const report = await SchoolMeetingReport.create({
    collaboratorId: req.user.id,
    schoolName,
    programName: programName || 'School Volunteering Program',
    meetingTitle,
    meetingDate,
    attendeesCount,
    summary,
    keyOutcomes: keyOutcomes || null,
    challenges: challenges || null,
    nextSteps: nextSteps || null,
    status: 'Submitted',
    ...fileMeta
  });

  // Notify administrators and CEO about the new school meeting report
  const leadership = await User.findAll({
    where: { role: { [Op.in]: ['admin', 'ceo'] } },
    attributes: ['id']
  });
  if (leadership.length) {
    await Notification.bulkCreate(
      leadership.map((a) => ({
        userId: a.id,
        title: `School Meeting Report: ${schoolName}`,
        message: `${account?.name || req.user.name} submitted "${meetingTitle}" (${attendeesCount} attendees).`,
        type: 'school_report',
        link: '#/school-reports'
      }))
    ).catch(() => {});
  }

  const reloaded = await SchoolMeetingReport.findByPk(report.id, { include: reportIncludes() });
  res.status(201).json(serializeReport(reloaded));
}));

// 3. Review / Update School Meeting Report
router.patch('/:id', asyncRoute(async (req, res) => {
  const report = await SchoolMeetingReport.findByPk(req.params.id);
  if (!report) return res.status(404).json({ error: 'Meeting report not found.' });

  if (req.user.role === 'admin') {
    const { status, admin_feedback: adminFeedback } = req.body || {};
    const updates = {};
    if (status && ['Submitted', 'Reviewed', 'Follow-up'].includes(status)) {
      updates.status = status;
    }
    if (adminFeedback !== undefined) {
      updates.adminFeedback = String(adminFeedback || '').trim() || null;
    }
    updates.reviewedById = req.user.id;
    updates.reviewedAt = new Date();

    await report.update(updates);

    await Notification.create({
      userId: report.collaboratorId,
      title: `Meeting Report ${updates.status || 'Updated'}: ${report.schoolName}`,
      message: updates.adminFeedback
        ? `Admin feedback on "${report.meetingTitle}": ${updates.adminFeedback.slice(0, 140)}`
        : `Your report "${report.meetingTitle}" was marked as ${updates.status || report.status}.`,
      type: 'school_report',
      link: '#/school-reports'
    }).catch(() => {});

    const reloaded = await SchoolMeetingReport.findByPk(report.id, { include: reportIncludes() });
    return res.json(serializeReport(reloaded));
  }

  if (req.user.role === 'collaborator' && report.collaboratorId === req.user.id) {
    if (report.status === 'Reviewed') {
      return res.status(403).json({ error: 'Reviewed reports cannot be edited.' });
    }
    const body = req.body || {};
    const updates = {};
    if (typeof body.school_name === 'string' && body.school_name.trim().length >= 2) updates.schoolName = body.school_name.trim();
    if (typeof body.program_name === 'string' && body.program_name.trim().length >= 2) updates.programName = body.program_name.trim();
    if (typeof body.meeting_title === 'string' && body.meeting_title.trim().length >= 2) updates.meetingTitle = body.meeting_title.trim();
    if (typeof body.meeting_date === 'string' && body.meeting_date.trim()) updates.meetingDate = body.meeting_date.trim();
    if (body.attendees_count !== undefined) updates.attendeesCount = Math.max(0, parseInt(body.attendees_count, 10) || 0);
    if (typeof body.summary === 'string' && body.summary.trim().length >= 5) updates.summary = body.summary.trim();
    if (body.key_outcomes !== undefined) updates.keyOutcomes = String(body.key_outcomes || '').trim() || null;
    if (body.challenges !== undefined) updates.challenges = String(body.challenges || '').trim() || null;
    if (body.next_steps !== undefined) updates.nextSteps = String(body.next_steps || '').trim() || null;

    await report.update(updates);
    const reloaded = await SchoolMeetingReport.findByPk(report.id, { include: reportIncludes() });
    return res.json(serializeReport(reloaded));
  }

  return res.status(403).json({ error: 'Access denied.' });
}));

// 4. Delete Report
router.delete('/:id', asyncRoute(async (req, res) => {
  const report = await SchoolMeetingReport.findByPk(req.params.id);
  if (!report) return res.status(404).json({ error: 'Meeting report not found.' });

  const canDelete =
    req.user.role === 'admin' ||
    (req.user.role === 'collaborator' && report.collaboratorId === req.user.id && report.status !== 'Reviewed');
  if (!canDelete) {
    return res.status(403).json({ error: 'You cannot delete this meeting report.' });
  }

  const key = report.attachmentStorageKey;
  await report.destroy();
  if (key) {
    await fs.unlink(path.join(uploadDir, path.basename(key))).catch(() => {});
  }
  res.json({ success: true });
}));

// 5. Read / Download Attachment (supports ?format=base64 so download extensions never intercept)
router.get('/:id/attachment', asyncRoute(async (req, res) => {
  const report = await SchoolMeetingReport.findByPk(req.params.id);
  if (!report || !report.attachmentStorageKey) {
    return res.status(404).json({ error: 'Attachment not found.' });
  }
  const allowed =
    ['admin', 'teacher', 'ceo'].includes(req.user.role) ||
    (req.user.role === 'collaborator' && report.collaboratorId === req.user.id);
  if (!allowed) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const location = path.join(uploadDir, path.basename(report.attachmentStorageKey));
  try {
    await fs.access(location);
  } catch {
    return res.status(404).json({ error: 'Attachment file is missing on server.' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.format === 'base64') {
    const buffer = await fs.readFile(location);
    return res.json({
      fileName: report.attachmentName,
      contentType: report.attachmentContentType || 'application/octet-stream',
      data: buffer.toString('base64')
    });
  }
  return res.download(location, report.attachmentName || 'report-attachment');
}));

export default router;
