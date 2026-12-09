import express from 'express';
import multer from 'multer';
import AdmZip from 'adm-zip';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import sequelize from '../database.js';
import {
  User,
  Cohort,
  Notification,
  ProgramReport,
  ProgramAcademicResult,
  ProgramAcademicModule,
  ProgramModuleTemplate,
  ProgramFriendlyWeek,
  ProgramMentorship,
  ProgramAssistance,
  ProgramSupportRequest,
  ProgramAttachment,
  MentorshipSession
} from '../models.js';
import mentorshipSessionsRouter from './mentorshipSessions.js';
import { ensureWeeklyFriendlyWeekPairings } from '../services/friendlyWeekScheduler.js';
import {
  buildSubjectSummary,
  computeAggregate,
  computeTranscriptSummary,
  normalizeAcademicYear,
  normalizeAggregateInput,
  parseRawModules,
  parseTemplateModules,
  roundTwo
} from '../utils/academicUtils.js';
import { buildTablePdfBuffer } from '../utils/pdfExport.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();
const staffRoles = new Set(['mentor', 'teacher', 'admin', 'ceo']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024, files: 1 }
});
const attachmentDirectory = path.resolve(
  process.env.PROGRAM_UPLOAD_DIR || path.join(process.cwd(), 'private_uploads')
);
const attachmentTypes = new Map([
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
]);
const supportAttachmentTypes = new Map([
  ...attachmentTypes,
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp']
]);

function isScholarRole(user) {
  return user?.role === 'scholar' || user?.role === 'beneficiary';
}

function classifyAssistanceCategory(supportType = '') {
  const lower = String(supportType || '').toLowerCase();
  if (/transport|commute|bus|travel|fare/.test(lower)) return 'transport';
  if (/accomm|housing|rent|hostel|lodg|dorm|room/.test(lower)) return 'accommodation';
  if (/stipend|living|allowance|food|meal|upkeep/.test(lower)) return 'stipend';
  if (/computer|laptop|hardware|device|tech|\bpc\b/.test(lower)) return 'computer';
  return 'special';
}

router.use(authenticateToken);
router.use((req, res, next) => {
  const isCeoPaymentApproval =
    req.user?.role === 'ceo' &&
    req.method === 'PATCH' &&
    /^\/financial-assistance\/[^/]+(\/decision)?$/.test(req.path);
  if (req.user?.role === 'ceo' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !isCeoPaymentApproval) {
    return res.status(403).json({
      detail: 'CEO account has read-only executive oversight on program records.',
      error: 'CEO account has read-only executive oversight on program records.'
    });
  }
  if (
    req.user?.role === 'mentor' &&
    (req.path.startsWith('/academic-results') ||
      req.path.startsWith('/academic-templates') ||
      req.path.startsWith('/friendly-weeks'))
  ) {
    return res.status(403).json({
      detail: 'Mentors do not have access to Academic Results or Friendly Weeks.',
      error: 'Mentors do not have access to Academic Results or Friendly Weeks.'
    });
  }
  return next();
});
router.use('/mentorship-sessions', mentorshipSessionsRouter);

function isStaff(user) {
  return staffRoles.has(user.role);
}

function fail(res, status, detail) {
  return res.status(status).json({ detail });
}

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function validText(value, min, max) {
  return typeof value === 'string' && value.trim().length >= min && value.length <= max;
}

function optionalText(value, max) {
  return value == null || (typeof value === 'string' && value.length <= max);
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
}

function validDateTime(value) {
  return value == null || (
    typeof value === 'string' &&
    value.length <= 40 &&
    !Number.isNaN(new Date(value).valueOf())
  );
}

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function validUuid(value) {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function plain(model) {
  return model?.get ? model.get({ plain: true }) : model;
}

function publicPerson(user) {
  const person = plain(user);
  return {
    id: person.id,
    full_name: person.name,
    email: person.email,
    role: person.role,
    university: person.university || null,
    year_level: person.yearLevel || null,
    is_active: true,
    cohort_id: person.cohortId
  };
}

function publicAttachment(file) {
  const attachment = plain(file);
  return {
    id: attachment.id,
    file_name: attachment.fileName,
    content_type: attachment.contentType,
    file_size: attachment.fileSize,
    created_at: attachment.createdAt
  };
}

function publicReport(record) {
  const report = plain(record);
  return {
    id: report.id,
    beneficiary_id: report.beneficiaryId,
    beneficiary_name: report.beneficiary?.name,
    title: report.title,
    content: report.content,
    status: report.status,
    staff_feedback: report.staffFeedback,
    created_at: report.createdAt,
    attachments: (report.attachments || []).map(publicAttachment)
  };
}

function publicAcademicModule(mod) {
  const item = plain(mod);
  const marks = Number(item.marks ?? 0);
  const maxMarks = Number(item.maxMarks ?? 100) || 100;
  const percentage = roundTwo(maxMarks > 0 ? (marks / maxMarks) * 100 : 0);
  return {
    id: item.id,
    academic_result_id: item.academicResultId,
    module_code: item.moduleCode,
    module_name: item.moduleName || '',
    credits: Number(item.credits ?? 0),
    marks,
    max_marks: maxMarks,
    percentage,
    aggregate: item.aggregate || computeAggregate(percentage),
    sort_order: item.sortOrder ?? 0
  };
}

function publicAcademicResult(record) {
  const result = plain(record);
  const rawModules = [...(result.modules || [])].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const modules = rawModules.length
    ? rawModules.map(publicAcademicModule)
    : (result.subject
      ? [{
        id: result.id,
        academic_result_id: result.id,
        module_code: result.subject,
        module_name: '',
        credits: Number(result.totalCredits ?? 0),
        marks: Number(result.score ?? 0),
        max_marks: Number(result.maxScore ?? 100) || 100,
        percentage: roundTwo(
          (Number(result.maxScore ?? 100) || 100) > 0
            ? (Number(result.score ?? 0) / (Number(result.maxScore ?? 100) || 100)) * 100
            : 0
        ),
        aggregate: result.overallAggregate || computeAggregate(
          (Number(result.maxScore ?? 100) || 100) > 0
            ? (Number(result.score ?? 0) / (Number(result.maxScore ?? 100) || 100)) * 100
            : 0
        ),
        sort_order: 0
      }]
      : []);

  const computed = computeTranscriptSummary(modules);
  const totalCredits = result.totalCredits != null ? Number(result.totalCredits) : computed.totalCredits;
  const averageScore = result.averageScore != null ? Number(result.averageScore) : computed.averageScore;
  const overallAggregate = result.overallAggregate || computeAggregate(averageScore);
  const verdict = result.verdict || computed.suggestedVerdict;

  return {
    id: result.id,
    beneficiary_id: result.beneficiaryId,
    beneficiary_name: result.beneficiary?.name,
    beneficiary_email: result.beneficiary?.email,
    beneficiary_university: result.beneficiary?.university || null,
    beneficiary_year_level: result.beneficiary?.yearLevel || null,
    school: result.school,
    campus: result.campus || '',
    combination: result.combination || '',
    year_level: result.yearLevel || '',
    academic_year: result.academicYear,
    term: result.term,
    subject: result.subject,
    score: result.score,
    max_score: result.maxScore,
    total_credits: totalCredits,
    average_score: averageScore,
    overall_aggregate: overallAggregate,
    verdict,
    status: result.status,
    staff_feedback: result.staffFeedback,
    modules,
    created_at: result.createdAt,
    updated_at: result.updatedAt,
    attachments: (result.attachments || []).map(publicAttachment)
  };
}

function publicAcademicTemplate(record) {
  const tpl = plain(record);
  let modules = [];
  try {
    const parsed = JSON.parse(tpl.modulesJson || '[]');
    if (Array.isArray(parsed)) modules = parsed;
  } catch {
    modules = [];
  }
  return {
    id: tpl.id,
    name: tpl.name,
    school: tpl.school,
    campus: tpl.campus || '',
    combination: tpl.combination || '',
    year_level: tpl.yearLevel || '',
    term: tpl.term || '',
    modules,
    created_at: tpl.createdAt,
    updated_at: tpl.updatedAt
  };
}

function publicFriendlyWeek(record) {
  const week = plain(record);
  const cohort = week.beneficiaryOne?.cohort || week.beneficiaryTwo?.cohort || null;
  return {
    id: week.id,
    beneficiary_one_id: week.beneficiaryOneId,
    beneficiary_two_id: week.beneficiaryTwoId,
    beneficiary_one_name: week.beneficiaryOne?.name || 'Unknown participant',
    beneficiary_two_name: week.beneficiaryTwo?.name || 'Unknown participant',
    cohort_id: cohort?.id || week.beneficiaryOne?.cohortId || week.beneficiaryTwo?.cohortId || null,
    cohort_name: cohort?.name || null,
    week_start: week.weekStart,
    status: week.status,
    notes: week.notes,
    created_at: week.createdAt
  };
}

function publicMentorship(record) {
  const mentorship = plain(record);
  return {
    id: mentorship.id,
    beneficiary_id: mentorship.beneficiaryId,
    beneficiary_name: mentorship.beneficiary?.name,
    cohort_id: mentorship.cohortId,
    cohort_name: mentorship.cohort?.name || null,
    mentor_name: mentorship.mentorName,
    goal: mentorship.goal,
    next_session: mentorship.nextSession,
    status: mentorship.status,
    notes: mentorship.notes,
    created_at: mentorship.createdAt
  };
}

function publicSupportRequest(record) {
  const reqItem = plain(record);
  return {
    id: reqItem.id,
    beneficiary_id: reqItem.beneficiaryId,
    beneficiary_name: reqItem.beneficiary?.name || 'Scholar',
    beneficiary_email: reqItem.beneficiary?.email || '',
    beneficiary_university: reqItem.beneficiary?.university || 'University of Rwanda',
    category: reqItem.category || 'General Support',
    situation: reqItem.situation,
    problem: reqItem.problem,
    status: reqItem.status || 'Pending',
    staff_notes: reqItem.staffNotes || '',
    attachment: reqItem.attachmentName ? {
      file_name: reqItem.attachmentName,
      content_type: reqItem.attachmentContentType,
      file_size: reqItem.attachmentFileSize
    } : null,
    created_at: reqItem.createdAt,
    updated_at: reqItem.updatedAt
  };
}

const VALID_RECIPIENT_GROUPS = new Set(['scholar', 'teacher', 'mentor', 'staff']);

function deriveRecipientGroup(role, explicitGroup = '') {
  const normalizedExplicit = String(explicitGroup || '').trim().toLowerCase();
  if (VALID_RECIPIENT_GROUPS.has(normalizedExplicit)) return normalizedExplicit;
  const r = String(role || '').toLowerCase();
  if (r === 'teacher') return 'teacher';
  if (r === 'mentor') return 'mentor';
  if (['admin', 'staff', 'collaborator', 'ceo'].includes(r)) return 'staff';
  return 'scholar';
}

function assistanceInclude() {
  return [
    { model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'phone', 'role', 'university'] },
    { model: User, as: 'createdBy', attributes: ['id', 'name', 'email', 'role'], required: false },
    { model: User, as: 'approvedBy', attributes: ['id', 'name', 'email', 'role'], required: false }
  ];
}

function publicAssistance(record) {
  const assistance = plain(record);
  const recipientGroup = deriveRecipientGroup(assistance.beneficiary?.role, assistance.recipientGroup);
  return {
    id: assistance.id,
    beneficiary_id: assistance.beneficiaryId,
    beneficiary_name: assistance.beneficiary?.name || 'Recipient',
    beneficiary_email: assistance.beneficiary?.email,
    beneficiary_phone: assistance.beneficiary?.phone || '',
    beneficiary_role: assistance.beneficiary?.role || 'scholar',
    beneficiary_university: assistance.beneficiary?.university || 'Generation Rise Foundation',
    recipient_group: recipientGroup,
    support_type: assistance.supportType,
    amount: assistance.amount,
    currency: assistance.currency || 'RWF',
    support_date: assistance.supportDate,
    disbursement_method: assistance.disbursementMethod || 'MTN Mobile Money',
    recipient_account: assistance.recipientAccount || '',
    reference_number: assistance.referenceNumber || '',
    disbursed_by: assistance.disbursedBy || 'Generation Rise Foundation',
    details: assistance.details,
    status: assistance.status || 'Disbursed',
    received_confirmed: Boolean(assistance.receivedConfirmed),
    confirmed_at: assistance.confirmedAt || null,
    confirmation_notes: assistance.confirmationNotes || '',
    created_by_id: assistance.createdById || null,
    created_by_name: assistance.createdBy?.name || assistance.disbursedBy || 'System Admin',
    approved_by_id: assistance.approvedById || null,
    approved_by_name: assistance.approvedBy?.name || null,
    approved_at: assistance.approvedAt || null,
    approval_notes: assistance.approvalNotes || '',
    created_at: assistance.createdAt
  };
}

async function notifyUser(userId, title, message, link, type) {
  await Notification.create({
    userId,
    title,
    message,
    link: `#/${link}`,
    type
  });
}

async function notifyRole(role, title, message, link, type) {
  const users = await User.findAll({
    attributes: ['id'],
    where: { role }
  });
  await Promise.all(users.map((person) => notifyUser(person.id, title, message, link, type)));
}

async function notifyStaff(title, message, link, type) {
  // ONLY Admin receives beneficiary / support requests
  await notifyRole('admin', title, message, link, type);
}

async function findScholar(id) {
  if (!validUuid(id)) return null;
  return User.findOne({ where: { id, role: 'scholar' } });
}

function includeAttachments() {
  return { model: ProgramAttachment, as: 'attachments', required: false };
}

function attachmentSignatureIsValid(buffer, extension) {
  if (extension === '.pdf') return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  if (extension === '.png') return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]));
  if (extension === '.jpg' || extension === '.jpeg') return buffer.length >= 3 && buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
  if (extension === '.webp') return buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  if (['.doc', '.ppt', '.xls'].includes(extension)) {
    return buffer.subarray(0, 8).equals(Buffer.from('D0CF11E0A1B11AE1', 'hex'));
  }
  const requiredArchiveEntry = {
    '.docx': 'word/document.xml',
    '.pptx': 'ppt/presentation.xml',
    '.xlsx': 'xl/workbook.xml'
  }[extension];
  if (!requiredArchiveEntry) return false;
  try {
    const entries = new Set(new AdmZip(buffer).getEntries().map((entry) => entry.entryName));
    return entries.has('[Content_Types].xml') && entries.has(requiredArchiveEntry);
  } catch {
    return false;
  }
}

function sendPdf(res, filename, pdfOptions) {
  const safeName = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
  const pdfBuffer = buildTablePdfBuffer(pdfOptions);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(pdfBuffer);
}

async function generateText(prompt, fallback) {
  const geminiKey = process.env.GEMINI_API_KEY;
  const groqKey = process.env.GROQ_API_KEY;
  if (!geminiKey && !groqKey) return fallback;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = geminiKey
      ? await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: 260, temperature: 0.7 }
          })
        }
      )
      : await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: 'llama-3.1-8b-instant',
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 260,
          temperature: 0.7
        })
      });
    if (!response.ok) {
      throw new Error(`Text generation provider returned HTTP ${response.status}.`);
    }
    const data = await response.json();
    const text = (geminiKey
      ? data?.candidates?.[0]?.content?.parts?.[0]?.text
      : data?.choices?.[0]?.message?.content)?.trim();
    if (!text) throw new Error('Text generation provider returned no text.');
    return text;
  } finally {
    clearTimeout(timeout);
  }
}

function requireStaff(req, res) {
  if (isStaff(req.user)) return true;
  fail(res, 403, 'Staff access is required.');
  return false;
}

function requireScholar(req, res) {
  if (isScholarRole(req.user)) return true;
  fail(res, 403, 'Only scholars can submit this information.');
  return false;
}

// Dashboard summary
router.get('/dashboard', asyncRoute(async (req, res) => {
  const staff = isStaff(req.user);
  if (!staff && !isScholarRole(req.user)) return fail(res, 403, 'Access denied.');
  const userFilter = staff ? {} : { beneficiaryId: req.user.id };
  const weekFilter = staff
    ? { status: { [Op.ne]: 'Cancelled' } }
    : {
      [Op.or]: [{ beneficiaryOneId: req.user.id }, { beneficiaryTwoId: req.user.id }],
      status: { [Op.in]: ['Pending', 'Confirmed'] }
    };

  const [
    academics,
    friendlyWeeks,
    legacyMentorships,
    mentorshipSessionsCount,
    assistanceRows,
    supportRequestsCount,
    pendingSupportRequestsCount,
    scholarAcademicRows,
    latestFriendlyWeeks,
    recentResults,
    recentSupportRequests,
    recentMentorshipSessions
  ] = await Promise.all([
    ProgramAcademicResult.count({ where: userFilter }),
    ProgramFriendlyWeek.count({ where: weekFilter }),
    ProgramMentorship.count({ where: userFilter }),
    MentorshipSession.count(),
    ProgramAssistance.findAll({
      where: userFilter,
      include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name', 'university'] }],
      order: [['supportDate', 'DESC'], ['createdAt', 'DESC']]
    }),
    ProgramSupportRequest.count({ where: userFilter }),
    ProgramSupportRequest.count({ where: { ...userFilter, status: 'Pending' } }),
    staff
      ? ProgramAcademicResult.findAll({ attributes: ['averageScore', 'score', 'maxScore', 'status'] })
      : ProgramAcademicResult.findAll({
        where: { beneficiaryId: req.user.id },
        attributes: ['averageScore', 'score', 'maxScore', 'status', 'term', 'academicYear', 'verdict', 'overallAggregate', 'totalCredits', 'createdAt'],
        order: [['createdAt', 'DESC']]
      }),
    ProgramFriendlyWeek.findAll({
      where: weekFilter,
      include: [
        { model: User, as: 'beneficiaryOne', attributes: ['id', 'name', 'cohortId'], include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }] },
        { model: User, as: 'beneficiaryTwo', attributes: ['id', 'name', 'cohortId'], include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }] }
      ],
      order: [['weekStart', 'DESC'], ['createdAt', 'DESC']],
      limit: 5
    }),
    ProgramAcademicResult.findAll({
      where: userFilter,
      include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
      limit: 5
    }),
    ProgramSupportRequest.findAll({
      where: userFilter,
      include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
      limit: 5
    }),
    MentorshipSession.findAll({
      order: [['createdAt', 'DESC']],
      limit: 4
    })
  ]);
  const mentorships = legacyMentorships + mentorshipSessionsCount;

  const financial = {
    transport: 0,
    accommodation: 0,
    stipend: 0,
    computer: 0,
    special: 0,
    total_excl_computer: 0,
    total_all: 0,
    pending_approval_count: 0,
    pending_approval_amount: 0,
    record_count: assistanceRows.length,
    latest: assistanceRows[0] ? publicAssistance(assistanceRows[0]) : null
  };
  assistanceRows.forEach((row) => {
    const amount = Number(row.amount) || 0;
    if (row.status === 'Pending CEO Approval') {
      financial.pending_approval_count += 1;
      financial.pending_approval_amount += amount;
      return;
    }
    if (row.status === 'Rejected') return;
    const cat = classifyAssistanceCategory(row.supportType);
    financial[cat] += amount;
    financial.total_all += amount;
    if (cat !== 'computer') financial.total_excl_computer += amount;
  });

  const scorePercentages = scholarAcademicRows
    .map((item) => {
      if (item.averageScore != null && Number.isFinite(Number(item.averageScore))) return Number(item.averageScore);
      const max = Number(item.maxScore) > 0 ? Number(item.maxScore) : 100;
      return item.score != null ? (Number(item.score) / max) * 100 : null;
    })
    .filter((v) => v != null && Number.isFinite(v));

  const overallAverage = scorePercentages.length
    ? Number((scorePercentages.reduce((s, v) => s + v, 0) / scorePercentages.length).toFixed(1))
    : null;

  const activities = [];
  recentMentorshipSessions.forEach((item) => activities.push({
    detail: 'Mentorship',
    title: `${item.programName} (${item.deliveryMode === 'online' ? 'Online' : 'Face-to-Face'})`,
    status: item.status,
    created_at: item.createdAt,
    type: 'blue'
  }));
  recentResults.forEach((item) => activities.push({
    detail: 'Academic Results',
    title: `${staff && item.beneficiary?.name ? `${item.beneficiary.name} · ` : ''}${item.term || item.subject} (${item.academicYear || ''})`.trim(),
    status: item.status,
    created_at: item.createdAt,
    type: 'purple'
  }));
  latestFriendlyWeeks.slice(0, 4).forEach((item) => {
    const fw = publicFriendlyWeek(item);
    activities.push({
      detail: 'Friendly Weeks',
      title: `${fw.beneficiary_one_name} & ${fw.beneficiary_two_name} (Week of ${fw.week_start})`,
      status: fw.status,
      created_at: fw.created_at,
      type: 'blue'
    });
  });
  assistanceRows.slice(0, 4).forEach((item) => activities.push({
    detail: 'Support & Assistance',
    title: `${staff && item.beneficiary?.name ? `${item.beneficiary.name} · ` : ''}${item.supportType} (${Number(item.amount || 0).toLocaleString()} ${item.currency || 'RWF'})`,
    status: item.status || 'Disbursed',
    created_at: item.createdAt,
    type: 'green'
  }));
  recentSupportRequests.forEach((item) => activities.push({
    detail: 'Support Request',
    title: `${staff && item.beneficiary?.name ? `${item.beneficiary.name} · ` : ''}${item.category}`,
    status: item.status,
    created_at: item.createdAt,
    type: 'orange'
  }));
  activities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const latestAcademic = !staff && scholarAcademicRows[0]
    ? {
      term: scholarAcademicRows[0].term,
      academic_year: scholarAcademicRows[0].academicYear,
      average_score: scholarAcademicRows[0].averageScore ?? scholarAcademicRows[0].score,
      overall_aggregate: scholarAcademicRows[0].overallAggregate,
      verdict: scholarAcademicRows[0].verdict,
      total_credits: scholarAcademicRows[0].totalCredits,
      status: scholarAcademicRows[0].status
    }
    : null;

  const latestPairing = latestFriendlyWeeks[0] ? publicFriendlyWeek(latestFriendlyWeeks[0]) : null;

  res.json({
    stats: staff
      ? {
        beneficiaries_count: await User.count({ where: { role: 'scholar' } }),
        cohorts_count: await Cohort.count(),
        friendly_weeks_count: friendlyWeeks,
        academic_results_count: academics,
        average_academic_score: overallAverage,
        financial_assistance_count: assistanceRows.length,
        support_requests_count: supportRequestsCount,
        pending_support_requests_count: pendingSupportRequestsCount
      }
      : {
        academic_results_count: academics,
        friendly_weeks_count: friendlyWeeks,
        reviewed_average: overallAverage,
        financial_assistance_count: assistanceRows.length,
        support_requests_count: supportRequestsCount,
        pending_support_requests_count: pendingSupportRequestsCount
      },
    financial,
    latest_academic: latestAcademic,
    latest_friendly_week: latestPairing,
    counts: {
      academic_results: academics,
      friendly_weeks: friendlyWeeks,
      mentorships,
      assistance: assistanceRows.length,
      support_requests: supportRequestsCount
    },
    activities: activities.slice(0, 8)
  });
}));

// Cohorts reuse BTG cohorts and scholar accounts.
router.get('/cohorts', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const cohorts = await Cohort.findAll({
    include: [{
      model: User, as: 'scholarsList', required: false,
      where: { role: 'scholar' }, attributes: ['id', 'name', 'email', 'role', 'cohortId']
    }],
    order: [['name', 'ASC']]
  });
  res.json(cohorts.map((item) => {
    const cohort = plain(item);
    const members = cohort.scholarsList || [];
    return {
      id: cohort.id, name: cohort.name, description: cohort.description || null,
      created_at: cohort.createdAt, beneficiary_count: members.length,
      beneficiaries: members.map(publicPerson)
    };
  }));
}));

router.post('/cohorts', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { name, description, beneficiary_ids: ids = [] } = req.body || {};
  if (!validText(name, 2, 120) || !optionalText(description, 5000) ||
    !Array.isArray(ids) || !ids.every(validUuid) || new Set(ids).size !== ids.length) {
    return fail(res, 422, 'Enter a valid cohort name, description, and member list.');
  }
  const created = await sequelize.transaction(async (transaction) => {
    const members = ids.length ? await User.findAll({
      where: { id: { [Op.in]: ids }, role: 'scholar' }, transaction
    }) : [];
    if (members.length !== ids.length) {
      throw httpError(404, 'One or more scholar accounts were not found.');
    }
    if (members.some((member) => member.cohortId != null)) {
      throw httpError(409, 'Remove scholars from their current cohorts before reassigning them.');
    }
    const cohorts = await Cohort.findAll({ attributes: ['name'], transaction });
    if (cohorts.some((cohort) => cohort.name.trim().toLowerCase() === name.trim().toLowerCase())) {
      throw httpError(409, 'A cohort with this name already exists.');
    }
    const cohort = await Cohort.create({ name: name.trim(), description: description?.trim() || null }, { transaction });
    await User.update({ cohortId: cohort.id }, {
      where: { id: { [Op.in]: ids } }, transaction
    });
    return cohort;
  });
  res.status(201).json({ id: created.id, name: created.name, description: created.description });
}));

router.put('/cohorts/:cohortId/members', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const cohortId = Number(req.params.cohortId);
  const ids = req.body?.beneficiary_ids;
  if (!Number.isInteger(cohortId) || cohortId < 1 || !Array.isArray(ids) ||
    !ids.every(validUuid) || new Set(ids).size !== ids.length) {
    return fail(res, 422, 'Enter a valid list of cohort members.');
  }
  await sequelize.transaction(async (transaction) => {
    const cohort = await Cohort.findByPk(cohortId, { transaction });
    if (!cohort) {
      throw httpError(404, 'Cohort not found.');
    }
    const members = ids.length ? await User.findAll({
      where: { id: { [Op.in]: ids }, role: 'scholar' }, transaction
    }) : [];
    if (members.length !== ids.length) {
      throw httpError(404, 'One or more scholar accounts were not found.');
    }
    if (members.some((member) => member.cohortId != null && member.cohortId !== cohortId)) {
      throw httpError(409, 'Remove scholars from their current cohorts before reassigning them.');
    }
    await User.update({ cohortId: null }, { where: { cohortId }, transaction });
    if (ids.length) await User.update({ cohortId }, {
      where: { id: { [Op.in]: ids } }, transaction
    });
  });
  res.json({ success: true });
}));

router.post('/cohorts/:cohortId/mentorship', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const cohortId = Number(req.params.cohortId);
  const { mentor_name: mentorName, goal, next_session: nextSession, notes, status = 'Pending' } = req.body || {};
  if (!Number.isInteger(cohortId) || cohortId < 1 || !validText(mentorName, 2, 150) ||
    !validText(goal, 3, 5000) || !optionalText(notes, 5000) ||
    !validDateTime(nextSession) ||
    !['Pending', 'Completed', 'Cancelled'].includes(status)) {
    return fail(res, 422, 'Enter valid mentorship details.');
  }
  const cohort = await Cohort.findByPk(cohortId, {
    include: [{ model: User, as: 'scholarsList', where: { role: 'scholar' }, required: false }]
  });
  if (!cohort) return fail(res, 404, 'Cohort not found.');
  const members = cohort.scholarsList || [];
  if (!members.length) return fail(res, 409, 'Add scholars to this cohort before assigning a mentor.');
  const rows = await ProgramMentorship.bulkCreate(members.map((member) => ({
    beneficiaryId: member.id, cohortId, mentorName: mentorName.trim(),
    goal: goal.trim(), nextSession: nextSession || null, notes: notes?.trim() || null, status
  })));
  res.status(201).json(rows.map(publicMentorship));
}));

// Reports
router.get('/reports', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && req.user.role !== 'scholar') return fail(res, 403, 'Access denied.');
  const reports = await ProgramReport.findAll({
    where: isStaff(req.user) ? {} : { beneficiaryId: req.user.id },
    include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name'] }, includeAttachments()],
    order: [['createdAt', 'DESC']]
  });
  res.json(reports.map(publicReport));
}));

router.post('/reports', asyncRoute(async (req, res) => {
  if (!requireScholar(req, res)) return;
  const { title, content } = req.body || {};
  if (!validText(title, 3, 160) || !validText(content, 5, 10000)) {
    return fail(res, 422, 'Enter a report title and content.');
  }
  const report = await ProgramReport.create({
    beneficiaryId: req.user.id, title: title.trim(), content: content.trim()
  });
  res.status(201).json(publicReport(report));
}));

router.patch('/reports/:reportId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { status, staff_feedback: feedback } = req.body || {};
  if (!['Pending', 'Viewed', 'Reviewed', 'Follow-up'].includes(status) || !optionalText(feedback, 10000)) {
    return fail(res, 422, 'Enter a valid report status.');
  }
  const report = await ProgramReport.findByPk(req.params.reportId);
  if (!report) return fail(res, 404, 'Report not found.');
  const nextFeedback = feedback !== undefined ? feedback : report.staffFeedback;
  await report.update({ status, staffFeedback: nextFeedback });
  const feedbackSnippet = nextFeedback ? ` Feedback: "${nextFeedback.slice(0, 100)}${nextFeedback.length > 100 ? '...' : ''}"` : '';
  await notifyUser(
    report.beneficiaryId,
    status === 'Viewed' ? 'Report viewed' : 'Report reviewed',
    status === 'Viewed'
      ? `Your report "${report.title}" has been viewed by the administration.`
      : `Your report "${report.title}" has been reviewed (${status}).${feedbackSnippet}`,
    'reports',
    'report'
  );
  res.json(publicReport(report));
}));

function academicInclude() {
  return [
    { model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'university', 'yearLevel'] },
    { model: ProgramAcademicModule, as: 'modules', required: false },
    includeAttachments()
  ];
}

function validateAndBuildAcademicPayload(body = {}) {
  const rawSchool = body.school;
  const campus = typeof body.campus === 'string' ? body.campus.trim() : '';
  const combination = typeof body.combination === 'string' ? body.combination.trim() : '';
  const yearLevel = typeof body.year_level === 'string' ? body.year_level.trim() : '';
  const school = validText(rawSchool, 2, 160)
    ? rawSchool.trim()
    : (campus ? 'University of Rwanda' : '');
  const academicYear = normalizeAcademicYear(String(body.academic_year || ''));
  const term = typeof body.term === 'string' ? body.term.trim() : '';
  const explicitVerdict = typeof body.verdict === 'string' ? body.verdict.trim() : '';

  if (!validText(school, 2, 160) || !validText(academicYear, 4, 30) || !validText(term, 1, 80)) {
    return { error: 'Enter a valid institution, academic year, and semester/term.' };
  }
  if (campus.length > 120 || combination.length > 120 || yearLevel.length > 60 || explicitVerdict.length > 80) {
    return { error: 'Campus, combination, year level, or verdict exceeds maximum length.' };
  }

  let rawModules = body.modules;
  if (!Array.isArray(rawModules) && body.subject !== undefined) {
    rawModules = [{
      module_code: body.subject,
      credits: body.credits ?? 0,
      marks: body.score,
      max_marks: body.max_score ?? 100,
      aggregate: body.aggregate
    }];
  }

  const parsed = parseRawModules(rawModules);
  if (parsed.error) return { error: parsed.error };

  const summary = computeTranscriptSummary(parsed.modules);
  const verdict = explicitVerdict || summary.suggestedVerdict;

  return {
    header: {
      school,
      campus: campus || null,
      combination: combination || null,
      yearLevel: yearLevel || null,
      academicYear,
      term,
      subject: buildSubjectSummary(parsed.modules, combination),
      score: summary.averageScore,
      maxScore: 100,
      totalCredits: summary.totalCredits,
      averageScore: summary.averageScore,
      overallAggregate: summary.overallAggregate,
      verdict
    },
    modules: parsed.modules,
    summary
  };
}

function filterAcademicRecords(records, query = {}) {
  const {
    beneficiary_id: beneficiaryId,
    campus,
    combination,
    year_level: yearLevel,
    academic_year: academicYear,
    term,
    verdict,
    status,
    aggregate,
    search
  } = query;

  const q = typeof search === 'string' ? search.trim().toLowerCase() : '';
  const norm = (v) => String(v || '').trim().toLowerCase();

  return records.filter((item) => {
    if (beneficiaryId && beneficiaryId !== 'all' && item.beneficiary_id !== beneficiaryId) return false;
    if (campus && campus !== 'all' && norm(item.campus) !== norm(campus)) return false;
    if (combination && combination !== 'all' && norm(item.combination) !== norm(combination)) return false;
    if (yearLevel && yearLevel !== 'all' && norm(item.year_level) !== norm(yearLevel)) return false;
    if (academicYear && academicYear !== 'all' && norm(item.academic_year) !== norm(normalizeAcademicYear(academicYear))) return false;
    if (term && term !== 'all' && norm(item.term) !== norm(term)) return false;
    if (verdict && verdict !== 'all' && norm(item.verdict) !== norm(verdict)) return false;
    if (status && status !== 'all' && norm(item.status) !== norm(status)) return false;
    if (aggregate && aggregate !== 'all') {
      const targetAgg = norm(aggregate);
      const matchesOverall = norm(item.overall_aggregate) === targetAgg;
      const matchesModule = (item.modules || []).some((m) => norm(m.aggregate) === targetAgg);
      if (!matchesOverall && !matchesModule) return false;
    }
    if (q) {
      const haystack = [
        item.beneficiary_name,
        item.beneficiary_email,
        item.beneficiary_university,
        item.school,
        item.campus,
        item.combination,
        item.year_level,
        item.academic_year,
        item.term,
        item.subject,
        item.verdict,
        item.status,
        item.overall_aggregate,
        item.staff_feedback,
        ...(item.modules || []).flatMap((m) => [m.module_code, m.module_name, m.aggregate])
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

// Academic results
router.get('/academic-results', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && req.user.role !== 'scholar') return fail(res, 403, 'Access denied.');
  const records = await ProgramAcademicResult.findAll({
    where: isStaff(req.user) ? {} : { beneficiaryId: req.user.id },
    include: academicInclude(),
    order: [['createdAt', 'DESC']]
  });
  const serialized = records.map(publicAcademicResult);
  res.json(filterAcademicRecords(serialized, req.query));
}));

router.post('/academic-results', asyncRoute(async (req, res) => {
  if (!requireScholar(req, res)) return;
  const beneficiaryId = req.user.id;
  if (!(await findScholar(beneficiaryId))) {
    return fail(res, 404, 'Scholar account not found.');
  }
  const built = validateAndBuildAcademicPayload(req.body);
  if (built.error) return fail(res, 422, built.error);

  const created = await sequelize.transaction(async (transaction) => {
    const result = await ProgramAcademicResult.create({
      beneficiaryId,
      ...built.header
    }, { transaction });
    await ProgramAcademicModule.bulkCreate(
      built.modules.map((mod) => ({
        academicResultId: result.id,
        moduleCode: mod.moduleCode,
        moduleName: mod.moduleName,
        credits: mod.credits,
        marks: mod.marks,
        maxMarks: mod.maxMarks,
        aggregate: mod.aggregate,
        sortOrder: mod.sortOrder
      })),
      { transaction }
    );
    return result;
  });

  const reloaded = await ProgramAcademicResult.findByPk(created.id, { include: academicInclude() });
  await notifyStaff(
    'Academic results submitted',
    `${reloaded.beneficiary?.name || 'A scholar'} submitted ${reloaded.term} marks (${reloaded.yearLevel || reloaded.school} · ${reloaded.academicYear}).`,
    'academic-results',
    'academic'
  );
  res.status(201).json(publicAcademicResult(reloaded));
}));

router.put('/academic-results/:resultId', asyncRoute(async (req, res) => {
  if (!requireScholar(req, res)) return;

  const result = await ProgramAcademicResult.findByPk(req.params.resultId);
  if (!result || result.beneficiaryId !== req.user.id) {
    return fail(res, 404, 'Academic result not found.');
  }

  const beneficiaryId = result.beneficiaryId;
  const built = validateAndBuildAcademicPayload(req.body);
  if (built.error) return fail(res, 422, built.error);

  const updates = {
    beneficiaryId,
    ...built.header,
    status: 'Pending'
  };

  await sequelize.transaction(async (transaction) => {
    await result.update(updates, { transaction });
    await ProgramAcademicModule.destroy({
      where: { academicResultId: result.id },
      transaction
    });
    await ProgramAcademicModule.bulkCreate(
      built.modules.map((mod) => ({
        academicResultId: result.id,
        moduleCode: mod.moduleCode,
        moduleName: mod.moduleName,
        credits: mod.credits,
        marks: mod.marks,
        maxMarks: mod.maxMarks,
        aggregate: mod.aggregate,
        sortOrder: mod.sortOrder
      })),
      { transaction }
    );
  });

  const reloaded = await ProgramAcademicResult.findByPk(result.id, { include: academicInclude() });
  res.json(publicAcademicResult(reloaded));
}));

router.patch('/academic-results/:resultId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { status, staff_feedback: feedback, verdict } = req.body || {};
  if (!['Pending', 'Viewed', 'Reviewed', 'Follow-up'].includes(status) || !optionalText(feedback, 10000) || !optionalText(verdict, 80)) {
    return fail(res, 422, 'Enter a valid academic result status.');
  }
  const result = await ProgramAcademicResult.findByPk(req.params.resultId);
  if (!result) return fail(res, 404, 'Academic result not found.');
  const updates = {
    status,
    staffFeedback: feedback !== undefined ? feedback : result.staffFeedback
  };
  if (typeof verdict === 'string' && verdict.trim()) {
    updates.verdict = verdict.trim();
  }
  await result.update(updates);
  await notifyUser(
    result.beneficiaryId,
    status === 'Viewed' ? 'Academic results viewed' : 'Academic results reviewed',
    status === 'Viewed'
      ? `Your ${result.subject} transcript for ${result.term} has been viewed by the administration.`
      : `Your ${result.subject} result for ${result.term} has been reviewed (${status}).`,
    'academic-results',
    'academic'
  );
  const reloaded = await ProgramAcademicResult.findByPk(result.id, { include: academicInclude() });
  res.json(publicAcademicResult(reloaded));
}));

router.patch('/academic-results/:resultId/modules/:moduleId', asyncRoute(async (req, res) => {
  if (!requireScholar(req, res)) return;

  const result = await ProgramAcademicResult.findByPk(req.params.resultId, {
    include: [{ model: ProgramAcademicModule, as: 'modules', required: false }]
  });
  if (!result || result.beneficiaryId !== req.user.id) {
    return fail(res, 404, 'Academic result not found.');
  }

  const mod = (result.modules || []).find((m) => m.id === req.params.moduleId);
  if (!mod) return fail(res, 404, 'Module not found on this academic result.');

  const body = req.body || {};
  const nextModuleCode = body.module_code !== undefined ? String(body.module_code || '').trim() : mod.moduleCode;
  const nextModuleName = body.module_name !== undefined ? String(body.module_name || '').trim() : (mod.moduleName || '');
  const nextCredits = body.credits !== undefined
    ? (body.credits === '' || body.credits == null ? 0 : Number(body.credits))
    : mod.credits;
  const nextMarks = body.marks !== undefined ? Number(body.marks) : mod.marks;
  const nextMaxMarks = 100;

  if (!nextModuleCode || nextModuleCode.length > 60 || nextModuleName.length > 160) {
    return fail(res, 422, 'Enter a valid module code and name.');
  }
  if (!Number.isFinite(nextCredits) || nextCredits < 0 || !Number.isFinite(nextMarks) || nextMarks < 0 ||
    nextMarks > nextMaxMarks) {
    return fail(res, 422, 'Enter valid non-negative credits and marks (0–100).');
  }

  const pct = roundTwo((nextMarks / nextMaxMarks) * 100);
  const nextAggregate = body.aggregate !== undefined
    ? normalizeAggregateInput(body.aggregate, pct)
    : (body.marks !== undefined || body.max_marks !== undefined ? computeAggregate(pct) : mod.aggregate);

  await sequelize.transaction(async (transaction) => {
    await mod.update({
      moduleCode: nextModuleCode,
      moduleName: nextModuleName || null,
      credits: roundTwo(nextCredits),
      marks: roundTwo(nextMarks),
      maxMarks: roundTwo(nextMaxMarks),
      aggregate: nextAggregate
    }, { transaction });

    const updatedModules = await ProgramAcademicModule.findAll({
      where: { academicResultId: result.id },
      order: [['sortOrder', 'ASC']],
      transaction
    });
    const summary = computeTranscriptSummary(updatedModules);
    const parentUpdates = {
      subject: buildSubjectSummary(updatedModules, result.combination),
      score: summary.averageScore,
      maxScore: 100,
      totalCredits: summary.totalCredits,
      averageScore: summary.averageScore,
      overallAggregate: summary.overallAggregate,
      verdict: result.verdict && !['PASS', 'PROCEED WITH RETAKE', 'FAIL', 'PENDING'].includes(result.verdict)
        ? result.verdict
        : summary.suggestedVerdict
    };
    if (body.marks !== undefined || body.max_marks !== undefined || body.module_code !== undefined) {
      parentUpdates.status = 'Pending';
    }
    await result.update(parentUpdates, { transaction });
  });

  const reloaded = await ProgramAcademicResult.findByPk(result.id, { include: academicInclude() });
  res.json(publicAcademicResult(reloaded));
}));

router.delete('/academic-results/:resultId', asyncRoute(async (req, res) => {
  return fail(res, 403, 'Academic results cannot be deleted once submitted.');
}));

// Academic module templates
router.get('/academic-templates', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && req.user.role !== 'scholar') return fail(res, 403, 'Access denied.');
  const templates = await ProgramModuleTemplate.findAll({
    order: [['name', 'ASC']]
  });
  res.json(templates.map(publicAcademicTemplate));
}));

router.post('/academic-templates', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { name, school = 'University of Rwanda', campus = '', combination = '', year_level: yearLevel = '', term = '', modules } = req.body || {};
  if (!validText(name, 2, 160) || !validText(school, 2, 160) ||
    !optionalText(campus, 120) || !optionalText(combination, 120) ||
    !optionalText(yearLevel, 60) || !optionalText(term, 80)) {
    return fail(res, 422, 'Enter a valid template name and metadata.');
  }
  const parsed = parseTemplateModules(modules);
  if (parsed.error) return fail(res, 422, parsed.error);

  const created = await ProgramModuleTemplate.create({
    name: name.trim(),
    school: school.trim(),
    campus: campus?.trim() || null,
    combination: combination?.trim() || null,
    yearLevel: yearLevel?.trim() || null,
    term: term?.trim() || null,
    modulesJson: JSON.stringify(parsed.modules),
    createdById: req.user.id
  });
  res.status(201).json(publicAcademicTemplate(created));
}));

router.put('/academic-templates/:templateId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const template = await ProgramModuleTemplate.findByPk(req.params.templateId);
  if (!template) return fail(res, 404, 'Module template not found.');
  const { name, school = 'University of Rwanda', campus = '', combination = '', year_level: yearLevel = '', term = '', modules } = req.body || {};
  if (!validText(name, 2, 160) || !validText(school, 2, 160) ||
    !optionalText(campus, 120) || !optionalText(combination, 120) ||
    !optionalText(yearLevel, 60) || !optionalText(term, 80)) {
    return fail(res, 422, 'Enter a valid template name and metadata.');
  }
  const parsed = parseTemplateModules(modules);
  if (parsed.error) return fail(res, 422, parsed.error);

  await template.update({
    name: name.trim(),
    school: school.trim(),
    campus: campus?.trim() || null,
    combination: combination?.trim() || null,
    yearLevel: yearLevel?.trim() || null,
    term: term?.trim() || null,
    modulesJson: JSON.stringify(parsed.modules)
  });
  res.json(publicAcademicTemplate(template));
}));

router.delete('/academic-templates/:templateId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const template = await ProgramModuleTemplate.findByPk(req.params.templateId);
  if (!template) return fail(res, 404, 'Module template not found.');
  await template.destroy();
  res.json({ success: true, message: 'Module template deleted.' });
}));

// Private document attachments for reports and academic results.
async function addAttachment(req, res, recordType) {
  const recordId = recordType === 'report' ? req.params.reportId : req.params.resultId;
  const Model = recordType === 'report' ? ProgramReport : ProgramAcademicResult;
  const record = await Model.findByPk(recordId);
  if (!record || (!isStaff(req.user) && record.beneficiaryId !== req.user.id)) {
    return fail(res, 404, 'Record not found.');
  }
  const file = req.file;
  if (!file) return fail(res, 400, 'Choose an attachment to upload.');
  const fileName = path.basename(file.originalname || '').replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 255);
  const extension = path.extname(fileName).toLowerCase();
  if (recordType === 'report' && extension !== '.pdf') {
    return fail(res, 415, 'Reports are limited to PDF files only (.pdf).');
  }
  const contentType = attachmentTypes.get(extension);
  if (!fileName || !contentType) return fail(res, 415, 'Choose a valid supported document.');
  if (!file.size || !attachmentSignatureIsValid(file.buffer, extension)) {
    return fail(res, 400, 'The file contents do not match the selected document type.');
  }
  await fs.mkdir(attachmentDirectory, { recursive: true });
  const storageKey = `${randomUUID().replaceAll('-', '')}${extension}`;
  const location = path.join(attachmentDirectory, storageKey);
  await fs.writeFile(location, file.buffer, { flag: 'wx' });
  try {
    const attachment = await ProgramAttachment.create({
      ...(recordType === 'report' ? { reportId: record.id } : { academicResultId: record.id }),
      uploadedById: req.user.id, fileName, storageKey, contentType, fileSize: file.size
    });
    return res.status(201).json(publicAttachment(attachment));
  } catch (error) {
    await fs.unlink(location).catch((cleanupError) => console.error('Attachment cleanup failed:', cleanupError));
    throw error;
  }
}

router.post('/reports/:reportId/attachments', upload.single('file'), asyncRoute((req, res) => addAttachment(req, res, 'report')));
router.post('/academic-results/:resultId/attachments', upload.single('file'), asyncRoute((req, res) => addAttachment(req, res, 'academic')));

router.get('/attachments/:attachmentId/download', asyncRoute(async (req, res) => {
  const attachment = await ProgramAttachment.findByPk(req.params.attachmentId);
  if (!attachment) return fail(res, 404, 'Attachment not found.');
  let record;
  if (attachment.reportId) record = await ProgramReport.findByPk(attachment.reportId);
  if (attachment.academicResultId) record = await ProgramAcademicResult.findByPk(attachment.academicResultId);
  if (!record || (!isStaff(req.user) && record.beneficiaryId !== req.user.id)) {
    return fail(res, 404, 'Attachment not found.');
  }
  const location = path.join(attachmentDirectory, path.basename(attachment.storageKey));
  const isInline = req.query.inline === '1' || req.query.inline === 'true';
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (isInline) {
    const safeFileName = String(attachment.fileName || 'document.pdf').replace(/"/g, '');
    res.setHeader('Content-Type', attachment.contentType || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${safeFileName}"`);
    return res.sendFile(location, (error) => {
      if (error && !res.headersSent) {
        res.status(error.code === 'ENOENT' ? 404 : 500).json({ detail: 'Attachment could not be opened.' });
      }
    });
  }
  res.download(location, attachment.fileName, (error) => {
    if (error && !res.headersSent) res.status(error.code === 'ENOENT' ? 404 : 500).json({ detail: 'Attachment could not be downloaded.' });
  });
}));

// Friendly Weeks pairings & Cohort Round-Robin Algorithm
function friendlyPairKey(idA, idB) {
  return idA < idB ? `${idA}:${idB}` : `${idB}:${idA}`;
}

function friendlyWeekInclude() {
  return [
    {
      model: User,
      as: 'beneficiaryOne',
      attributes: ['id', 'name', 'cohortId'],
      include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }]
    },
    {
      model: User,
      as: 'beneficiaryTwo',
      attributes: ['id', 'name', 'cohortId'],
      include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }]
    }
  ];
}

// Circle Method (Berger round-robin): produces M-1 disjoint matchings covering every unordered pair exactly once.
function buildCircleMethodRounds(members) {
  const sorted = [...members].sort((a, b) => a.id.localeCompare(b.id));
  const slots = sorted.length % 2 === 0 ? [...sorted] : [...sorted, null];
  const m = slots.length;
  const totalRounds = m - 1;
  const rounds = [];

  for (let roundIdx = 0; roundIdx < totalRounds; roundIdx += 1) {
    const pairs = [];
    let byeScholar = null;
    for (let i = 0; i < m / 2; i += 1) {
      const a = slots[i];
      const b = slots[m - 1 - i];
      if (!a || !b) {
        byeScholar = a || b;
      } else {
        pairs.push([a, b]);
      }
    }
    rounds.push({ pairs, byeScholar });
    // Fix slots[0], rotate slots[1..m-1] clockwise
    const last = slots.pop();
    slots.splice(1, 0, last);
  }
  return rounds;
}

// Maximum-cardinality matching strictly over eligible (minCount) edges when manual pairings broke canonical order.
function findMaxEligibleMatching(members, eligibleKeys) {
  const n = members.length;
  if (n < 2) return { pairs: [], byeScholar: members[0] || null };

  // Build adjacency list of eligible edges
  const adj = new Map(members.map((m) => [m.id, []]));
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      if (eligibleKeys.has(friendlyPairKey(members[i].id, members[j].id))) {
        adj.get(members[i].id).push(members[j]);
        adj.get(members[j].id).push(members[i]);
      }
    }
  }

  // Exact backtracking for small/medium cohorts (<= 22), minimum-degree greedy for larger cohorts
  if (n <= 22) {
    const targetPairs = Math.floor(n / 2);
    let best = [];
    const used = new Set();
    const ordered = [...members].sort((a, b) => adj.get(a.id).length - adj.get(b.id).length);

    const search = (idx, current) => {
      if (current.length > best.length) {
        best = [...current];
      }
      if (best.length === targetPairs) return;

      // Upper bound pruning
      let remaining = 0;
      for (let k = idx; k < n; k += 1) {
        if (!used.has(ordered[k].id)) remaining += 1;
      }
      if (current.length + Math.floor(remaining / 2) <= best.length) return;

      while (idx < n && used.has(ordered[idx].id)) idx += 1;
      if (idx >= n) return;

      const u = ordered[idx];
      used.add(u.id);
      const neighbors = adj.get(u.id).filter((v) => !used.has(v.id));
      neighbors.sort((a, b) => adj.get(a.id).length - adj.get(b.id).length);

      for (const v of neighbors) {
        used.add(v.id);
        current.push([u, v]);
        search(idx + 1, current);
        current.pop();
        used.delete(v.id);
        if (best.length === targetPairs) {
          used.delete(u.id);
          return;
        }
      }
      used.delete(u.id);
      // Also allow leaving u unmatched (e.g. odd cohort or constrained graph)
      search(idx + 1, current);
    };

    search(0, []);
    const matchedIds = new Set(best.flatMap(([a, b]) => [a.id, b.id]));
    const unmatched = members.filter((m) => !matchedIds.has(m.id));
    return { pairs: best, byeScholar: unmatched[0] || null };
  }

  // Minimum-degree greedy matching for larger cohorts
  const used = new Set();
  const pairs = [];
  const sorted = [...members].sort((a, b) => adj.get(a.id).length - adj.get(b.id).length);
  for (const u of sorted) {
    if (used.has(u.id)) continue;
    const candidates = adj.get(u.id)
      .filter((v) => !used.has(v.id))
      .sort((a, b) => adj.get(a.id).length - adj.get(b.id).length);
    if (candidates.length > 0) {
      const v = candidates[0];
      used.add(u.id);
      used.add(v.id);
      pairs.push([u, v]);
    }
  }
  const unmatched = members.filter((m) => !used.has(m.id));
  return { pairs, byeScholar: unmatched[0] || null };
}

function computeCohortCycleStats(members, historyCounts) {
  const n = members.length;
  const totalPossiblePairs = (n * (n - 1)) / 2;
  if (totalPossiblePairs === 0) {
    return { minCount: 0, cycle: 1, completedInCycle: 0, totalPossiblePairs: 0, eligibleKeys: new Set() };
  }
  let minCount = Infinity;
  const allKeys = [];
  for (let i = 0; i < n; i += 1) {
    for (let j = i + 1; j < n; j += 1) {
      const key = friendlyPairKey(members[i].id, members[j].id);
      const count = historyCounts.get(key) || 0;
      allKeys.push([key, count]);
      if (count < minCount) minCount = count;
    }
  }
  const eligibleKeys = new Set();
  let completedInCycle = 0;
  allKeys.forEach(([key, count]) => {
    if (count === minCount) eligibleKeys.add(key);
    else completedInCycle += 1;
  });
  return {
    minCount,
    cycle: minCount + 1,
    completedInCycle,
    totalPossiblePairs,
    eligibleKeys
  };
}

router.get('/friendly-weeks', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && !isScholarRole(req.user)) return fail(res, 403, 'Access denied.');
  // Automatically ensure the current week's pairings exist (Confirmed, no manual confirm needed)
  await ensureWeeklyFriendlyWeekPairings();
  // Auto-confirm any legacy Pending pairings so nothing requires manual confirmation
  await ProgramFriendlyWeek.update(
    { status: 'Confirmed' },
    { where: { status: 'Pending' } }
  ).catch(() => { });

  const where = isStaff(req.user) ? {} : {
    [Op.or]: [{ beneficiaryOneId: req.user.id }, { beneficiaryTwoId: req.user.id }],
    status: { [Op.in]: ['Pending', 'Confirmed'] }
  };
  const weeks = await ProgramFriendlyWeek.findAll({
    where,
    include: friendlyWeekInclude(),
    order: [['weekStart', 'DESC'], ['createdAt', 'DESC']]
  });
  res.json(weeks.map(publicFriendlyWeek));
}));

router.post('/friendly-weeks', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { beneficiary_one_id: oneId, beneficiary_two_id: twoId, week_start: weekStart, notes, status = 'Confirmed' } = req.body || {};
  if (!validUuid(oneId) || !validUuid(twoId) || oneId === twoId || !validDate(weekStart) ||
    !optionalText(notes, 5000) || !['Pending', 'Confirmed', 'Cancelled'].includes(status)) {
    return fail(res, 422, 'Enter valid Friendly Week pairing details.');
  }
  const [one, two] = await Promise.all([findScholar(oneId), findScholar(twoId)]);
  if (!one || !two) return fail(res, 404, 'Scholar account not found.');

  // Enforce same-cohort pairing & full-cycle non-repetition rule
  if (one.cohortId !== two.cohortId) {
    return fail(res, 422, 'Friendly Week partners must belong to the same cohort.');
  }
  const cohortScholars = await User.findAll({
    where: { role: 'scholar', cohortId: one.cohortId },
    attributes: ['id']
  });
  const history = await ProgramFriendlyWeek.findAll({
    where: { status: { [Op.ne]: 'Cancelled' } },
    attributes: ['beneficiaryOneId', 'beneficiaryTwoId']
  });
  const historyCounts = new Map();
  history.forEach(({ beneficiaryOneId, beneficiaryTwoId }) => {
    const key = friendlyPairKey(beneficiaryOneId, beneficiaryTwoId);
    historyCounts.set(key, (historyCounts.get(key) || 0) + 1);
  });
  const cycleStats = computeCohortCycleStats(cohortScholars, historyCounts);
  const chosenKey = friendlyPairKey(oneId, twoId);
  if (!cycleStats.eligibleKeys.has(chosenKey)) {
    return fail(
      res,
      422,
      `${one.name} and ${two.name} have already paired in Cycle ${cycleStats.cycle}. All remaining cohort pairs (${cycleStats.eligibleKeys.size} left) must pair before this pair can repeat.`
    );
  }

  const week = await ProgramFriendlyWeek.create({
    beneficiaryOneId: oneId, beneficiaryTwoId: twoId, weekStart,
    notes: notes?.trim() || null, status
  });
  await Promise.all([
    notifyUser(oneId, 'Friendly Week pairing', `${two.name} is your peer partner for the week of ${weekStart}.`, 'friendly-weeks', 'program'),
    notifyUser(twoId, 'Friendly Week pairing', `${one.name} is your peer partner for the week of ${weekStart}.`, 'friendly-weeks', 'program')
  ]);
  await week.reload({ include: friendlyWeekInclude() });
  res.status(201).json(publicFriendlyWeek(week));
}));

router.patch('/friendly-weeks/:pairingId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { status } = req.body || {};
  if (!['Pending', 'Confirmed', 'Cancelled'].includes(status)) {
    return fail(res, 422, 'Enter a valid Friendly Week status.');
  }
  const week = await ProgramFriendlyWeek.findByPk(req.params.pairingId);
  if (!week) return fail(res, 404, 'Friendly Week pairing not found.');
  await week.update({ status });
  await week.reload({ include: friendlyWeekInclude() });
  res.json(publicFriendlyWeek(week));
}));

router.post('/friendly-weeks/ai-generate', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { week_start: weekStart, cohort_id: cohortId, focus = 'all', auto_save: autoSave = false } = req.body || {};
  if (weekStart && !validDate(weekStart)) return fail(res, 422, 'Enter a valid week start date.');
  if (cohortId !== undefined && cohortId !== null && cohortId !== '' &&
    (!Number.isInteger(Number(cohortId)) || Number(cohortId) < 1)) {
    return fail(res, 422, 'Enter a valid cohort.');
  }
  const start = weekStart || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const where = { role: 'scholar' };
  if (cohortId !== undefined && cohortId !== null && cohortId !== '') where.cohortId = Number(cohortId);

  const scholars = await User.findAll({
    where,
    attributes: ['id', 'name', 'cohortId'],
    include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }],
    order: [['id', 'ASC']]
  });
  if (scholars.length < 2) return fail(res, 400, 'At least two scholars are required to generate pairings.');

  // Group scholars by their respective cohort so every pairing is strictly within its own cohort
  const cohortGroups = new Map();
  scholars.forEach((scholar) => {
    const groupKey = scholar.cohortId == null ? 'unassigned' : String(scholar.cohortId);
    if (!cohortGroups.has(groupKey)) {
      cohortGroups.set(groupKey, {
        cohortId: scholar.cohortId ?? null,
        cohortName: scholar.cohort?.name || 'Unassigned Cohort',
        members: []
      });
    }
    cohortGroups.get(groupKey).members.push(scholar);
  });

  const history = await ProgramFriendlyWeek.findAll({
    where: { status: { [Op.ne]: 'Cancelled' } },
    attributes: ['beneficiaryOneId', 'beneficiaryTwoId', 'weekStart']
  });
  const historyCounts = new Map();
  history.forEach(({ beneficiaryOneId, beneficiaryTwoId }) => {
    const key = friendlyPairKey(beneficiaryOneId, beneficiaryTwoId);
    historyCounts.set(key, (historyCounts.get(key) || 0) + 1);
  });

  const pairings = [];
  const cohortSummaries = [];
  const focusLabel = {
    academic: 'peer study and revision',
    leadership: 'leadership reflection',
    sisterhood: 'wellbeing and sisterhood',
    accountability: 'goal setting and accountability'
  }[focus] || 'supportive weekly';

  for (const group of cohortGroups.values()) {
    if (group.members.length < 2) continue;

    const cycleStats = computeCohortCycleStats(group.members, historyCounts);
    const circleRounds = buildCircleMethodRounds(group.members);

    // Prefer the first canonical Circle Method round whose every pair has count === minCount
    // (guarantees 100% of all cohort pairs occur once before ANY pair can repeat).
    let chosen = circleRounds.find(
      (round) => round.pairs.length > 0 && round.pairs.every(([a, b]) => cycleStats.eligibleKeys.has(friendlyPairKey(a.id, b.id)))
    );

    if (!chosen) {
      chosen = findMaxEligibleMatching(group.members, cycleStats.eligibleKeys);
    }

    chosen.pairs.forEach(([first, second]) => {
      pairings.push({
        beneficiary_one_id: first.id,
        beneficiary_two_id: second.id,
        beneficiary_one_name: first.name,
        beneficiary_two_name: second.name,
        cohort_id: group.cohortId,
        cohort_name: group.cohortName,
        cycle: cycleStats.cycle,
        week_start: start,
        status: 'Confirmed',
        notes: `[${group.cohortName} · Cycle ${cycleStats.cycle}] ${first.name} and ${second.name} will connect for a ${focusLabel} check-in.`
      });
    });

    cohortSummaries.push({
      cohort_id: group.cohortId,
      cohort_name: group.cohortName,
      member_count: group.members.length,
      cycle: cycleStats.cycle,
      pairs_generated: chosen.pairs.length,
      completed_pairs_after: cycleStats.completedInCycle + chosen.pairs.length,
      total_possible_pairs: cycleStats.totalPossiblePairs,
      bye_scholar: chosen.byeScholar ? chosen.byeScholar.name : null
    });
  }

  if (!pairings.length) {
    return fail(res, 400, 'No cohorts with at least two scholars were available to generate pairings.');
  }

  if (!autoSave) {
    return res.json({ week_start: start, pairings, cohorts: cohortSummaries, saved: false });
  }

  const records = await sequelize.transaction(async (transaction) => Promise.all(pairings.map((pair) =>
    ProgramFriendlyWeek.create({
      beneficiaryOneId: pair.beneficiary_one_id,
      beneficiaryTwoId: pair.beneficiary_two_id,
      weekStart: pair.week_start,
      status: pair.status,
      notes: pair.notes
    }, { transaction })
  )));

  await Promise.all(pairings.flatMap((pair) => [
    notifyUser(pair.beneficiary_one_id, 'Friendly Week pairing',
      `${pair.beneficiary_two_name} is your peer partner for the week of ${start}.`, 'friendly-weeks', 'program'),
    notifyUser(pair.beneficiary_two_id, 'Friendly Week pairing',
      `${pair.beneficiary_one_name} is your peer partner for the week of ${start}.`, 'friendly-weeks', 'program')
  ]));

  res.status(201).json({
    week_start: start,
    pairings,
    cohorts: cohortSummaries,
    saved: true,
    saved_count: records.length
  });
}));

router.post('/friendly-weeks/bulk-create', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { pairings, status = 'Confirmed' } = req.body || {};
  if (!Array.isArray(pairings) || !pairings.length || pairings.length > 100 ||
    !['Pending', 'Confirmed', 'Cancelled'].includes(status) ||
    pairings.some((pair) => !validUuid(pair.beneficiary_one_id) ||
      !validUuid(pair.beneficiary_two_id) || pair.beneficiary_one_id === pair.beneficiary_two_id ||
      !validDate(pair.week_start) || !optionalText(pair.notes, 5000))) {
    return fail(res, 422, 'Provide a valid list of pairings to save.');
  }
  const scholarIds = [...new Set(pairings.flatMap((pair) => [
    pair.beneficiary_one_id, pair.beneficiary_two_id
  ]))];
  const scholarsFound = await User.count({
    where: { id: { [Op.in]: scholarIds }, role: 'scholar' }
  });
  if (scholarsFound !== scholarIds.length) return fail(res, 404, 'One or more scholar accounts were not found.');
  const saved = await sequelize.transaction(async (transaction) => Promise.all(pairings.map((pair) =>
    ProgramFriendlyWeek.create({
      beneficiaryOneId: pair.beneficiary_one_id, beneficiaryTwoId: pair.beneficiary_two_id,
      weekStart: pair.week_start, status, notes: pair.notes?.trim() || null
    }, { transaction })
  )));
  await Promise.all(pairings.flatMap((pair) => [
    notifyUser(pair.beneficiary_one_id, 'Friendly Week pairing',
      `${pair.beneficiary_two_name || 'Your peer partner'} is your peer partner for the week of ${pair.week_start}.`, 'friendly-weeks', 'program'),
    notifyUser(pair.beneficiary_two_id, 'Friendly Week pairing',
      `${pair.beneficiary_one_name || 'Your peer partner'} is your peer partner for the week of ${pair.week_start}.`, 'friendly-weeks', 'program')
  ]));
  res.status(201).json({ count: saved.length, records: saved.map(publicFriendlyWeek) });
}));

router.post('/friendly-weeks/ai-suggest-activity', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { beneficiary_one_id: oneId, beneficiary_two_id: twoId, week_start: weekStart, focus = 'all' } = req.body || {};
  if (!validUuid(oneId) || !validUuid(twoId) || oneId === twoId) {
    return fail(res, 422, 'Select two different scholars.');
  }
  const [one, two] = await Promise.all([findScholar(oneId), findScholar(twoId)]);
  if (!one || !two) return fail(res, 404, 'Scholar account not found.');
  const activity = await generateText(
    `Suggest a short positive peer activity for ${one.name} and ${two.name}. Theme: ${focus}. Week starting ${weekStart || 'next week'}.`,
    `${one.name} and ${two.name} will share a 45-minute study or wellbeing check-in, exchange one useful idea, and agree on a small goal for the week.`
  );
  res.json({ activity });
}));

router.get('/friendly-weeks/ai-suggest-partner/:beneficiaryId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const person = await findScholar(req.params.beneficiaryId);
  if (!person) return fail(res, 404, 'Scholar account not found.');
  const cohortPeers = await User.findAll({
    where: { role: 'scholar', cohortId: person.cohortId },
    attributes: ['id', 'name'],
    order: [['name', 'ASC']]
  });
  const history = await ProgramFriendlyWeek.findAll({
    where: { status: { [Op.ne]: 'Cancelled' } },
    attributes: ['beneficiaryOneId', 'beneficiaryTwoId']
  });
  const historyCounts = new Map();
  history.forEach(({ beneficiaryOneId, beneficiaryTwoId }) => {
    const key = friendlyPairKey(beneficiaryOneId, beneficiaryTwoId);
    historyCounts.set(key, (historyCounts.get(key) || 0) + 1);
  });
  const cycleStats = computeCohortCycleStats(cohortPeers, historyCounts);
  const candidate = cohortPeers.find(
    (peer) => peer.id !== person.id && cycleStats.eligibleKeys.has(friendlyPairKey(person.id, peer.id))
  );
  if (!candidate) return fail(res, 404, 'No eligible peer partner is available in this cohort cycle.');
  res.json({ beneficiary_id: candidate.id, beneficiary_name: candidate.name, cycle: cycleStats.cycle });
}));

// Mentorship
router.get('/mentorship', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && req.user.role !== 'scholar') return fail(res, 403, 'Access denied.');
  const records = await ProgramMentorship.findAll({
    where: isStaff(req.user) ? {} : {
      beneficiaryId: req.user.id, status: { [Op.in]: ['Pending', 'Completed'] }
    },
    include: [
      { model: User, as: 'beneficiary', attributes: ['id', 'name'] },
      { model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }
    ],
    order: [['createdAt', 'DESC']]
  });
  res.json(records.map(publicMentorship));
}));

router.post('/mentorship', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { beneficiary_id: beneficiaryId, mentor_name: mentorName, goal, next_session: nextSession, notes, status = 'Pending' } = req.body || {};
  if (!validUuid(beneficiaryId) || !validText(mentorName, 2, 150) || !validText(goal, 3, 5000) ||
    !optionalText(notes, 5000) || !['Pending', 'Completed', 'Cancelled'].includes(status)) {
    return fail(res, 422, 'Enter valid mentorship details.');
  }
  const scholar = await findScholar(beneficiaryId);
  if (!scholar) return fail(res, 404, 'Scholar account not found.');
  const row = await ProgramMentorship.create({
    beneficiaryId, cohortId: scholar.cohortId, mentorName: mentorName.trim(),
    goal: goal.trim(), nextSession: nextSession || null, notes: notes?.trim() || null, status
  });
  res.status(201).json(publicMentorship(await ProgramMentorship.findByPk(row.id, {
    include: [
      { model: User, as: 'beneficiary', attributes: ['id', 'name'] },
      { model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }
    ]
  })));
}));

router.patch('/mentorship/:mentorshipId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { status } = req.body || {};
  if (!['Pending', 'Completed', 'Cancelled'].includes(status)) return fail(res, 422, 'Enter a valid mentorship status.');
  const row = await ProgramMentorship.findByPk(req.params.mentorshipId);
  if (!row) return fail(res, 404, 'Mentorship plan not found.');
  await row.update({ status });
  const updated = await ProgramMentorship.findByPk(row.id, {
    include: [
      { model: User, as: 'beneficiary', attributes: ['id', 'name'] },
      { model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }
    ]
  });
  res.json(publicMentorship(updated));
}));

// Recipient directory grouped by section (Scholars, Teachers, Mentors, Staff) for Admin & CEO
router.get('/disbursement-recipients', asyncRoute(async (req, res) => {
  if (!['admin', 'ceo'].includes(req.user.role)) {
    return fail(res, 403, 'Access denied.');
  }
  const users = await User.findAll({
    attributes: ['id', 'name', 'email', 'phone', 'role', 'university', 'yearLevel', 'cohortId'],
    order: [['name', 'ASC']]
  });
  const grouped = { scholar: [], teacher: [], mentor: [], staff: [] };
  users.forEach((u) => {
    const person = plain(u);
    const group = deriveRecipientGroup(person.role);
    grouped[group].push({
      id: person.id,
      name: person.name,
      full_name: person.name,
      email: person.email,
      phone: person.phone || '',
      role: person.role,
      university: person.university || '',
      year_level: person.yearLevel || '',
      cohort_id: person.cohortId || null,
      recipient_group: group
    });
  });
  res.json(grouped);
}));

// Support and financial assistance (Admin creates payment orders -> CEO approves/rejects -> Admin disburses)
router.get('/financial-assistance', asyncRoute(async (req, res) => {
  const isScholar = req.user.role === 'scholar' || req.user.role === 'beneficiary';
  const role = req.user.role;
  const allowed = isScholar || ['admin', 'staff', 'teacher', 'mentor', 'ceo', 'collaborator'].includes(role);
  if (!allowed) return fail(res, 403, 'Access denied.');

  let where = {};
  if (isScholar) {
    where = {
      beneficiaryId: req.user.id,
      status: { [Op.notIn]: ['Pending CEO Approval', 'Rejected'] }
    };
  } else if (role === 'teacher') {
    where = {
      [Op.or]: [
        { recipientGroup: 'scholar', status: { [Op.notIn]: ['Pending CEO Approval', 'Rejected'] } },
        { beneficiaryId: req.user.id, status: { [Op.notIn]: ['Pending CEO Approval', 'Rejected'] } }
      ]
    };
  } else if (role === 'mentor' || role === 'collaborator') {
    where = {
      beneficiaryId: req.user.id,
      status: { [Op.notIn]: ['Pending CEO Approval', 'Rejected'] }
    };
  }

  const records = await ProgramAssistance.findAll({
    where,
    include: assistanceInclude(),
    order: [['supportDate', 'DESC'], ['createdAt', 'DESC']]
  });
  res.json(records.map(publicAssistance));
}));

router.get('/financial-assistance/summary', asyncRoute(async (req, res) => {
  const isScholar = req.user.role === 'scholar' || req.user.role === 'beneficiary';
  const isStaffMember = ['admin', 'staff', 'teacher', 'mentor', 'ceo'].includes(req.user.role);
  if (!isScholar && !isStaffMember) return fail(res, 403, 'Access denied.');

  const where = isScholar
    ? { beneficiaryId: req.user.id, status: { [Op.notIn]: ['Pending CEO Approval', 'Rejected'] } }
    : {};
  const records = await ProgramAssistance.findAll({
    where,
    attributes: ['currency', 'amount', 'supportType', 'disbursementMethod', 'status', 'recipientGroup']
  });

  const totals = {};
  const byMethod = {};
  const byCategory = {};
  const byGroup = { scholar: 0, teacher: 0, mentor: 0, staff: 0 };
  let totalDisbursedRwf = 0;
  let pendingApprovalCount = 0;
  let pendingApprovalRwf = 0;

  records.forEach((record) => {
    const amount = Number(record.amount) || 0;
    const curr = record.currency || 'RWF';
    if (record.status === 'Pending CEO Approval') {
      pendingApprovalCount += 1;
      if (curr === 'RWF') pendingApprovalRwf += amount;
      return;
    }
    if (record.status === 'Rejected') return;

    totals[curr] = (totals[curr] || 0) + amount;
    if (curr === 'RWF') totalDisbursedRwf += amount;

    const grp = deriveRecipientGroup(null, record.recipientGroup);
    byGroup[grp] = (byGroup[grp] || 0) + amount;

    const method = record.disbursementMethod || 'MTN Mobile Money';
    byMethod[method] = (byMethod[method] || 0) + amount;

    const cat = record.supportType || 'General Support';
    byCategory[cat] = (byCategory[cat] || 0) + amount;
  });

  res.json({
    record_count: records.length,
    total_rwf: totalDisbursedRwf,
    pending_approval_count: pendingApprovalCount,
    pending_approval_rwf: pendingApprovalRwf,
    totals_by_currency: totals,
    by_group: byGroup,
    by_method: byMethod,
    by_category: byCategory
  });
}));

// Admin creates a payment / disbursement order (ALWAYS enters "Pending CEO Approval" — CEO must approve!)
router.post('/financial-assistance', asyncRoute(async (req, res) => {
  if (req.user.role !== 'admin') {
    return fail(res, 403, 'Access denied. Only administrators can initiate payment orders.');
  }
  const {
    beneficiary_id: beneficiaryId,
    recipient_group: requestedGroup = 'scholar',
    support_type: supportType,
    amount,
    currency = 'RWF',
    support_date: supportDate = new Date().toISOString().slice(0, 10),
    disbursement_method: disbursementMethod = 'MTN Mobile Money',
    recipient_account: recipientAccount = '',
    reference_number: referenceNumber = '',
    disbursed_by: disbursedBy = req.user.name || 'Generation Rise Foundation',
    details
  } = req.body || {};

  const numericAmount = amount === '' || amount == null ? 0 : Number(amount);
  const finalCurrency = String(currency).trim().toUpperCase();
  const normalizedGroup = deriveRecipientGroup(null, requestedGroup);

  if (!validText(supportType, 2, 100) ||
    !Number.isFinite(numericAmount) || numericAmount < 0 ||
    !/^[A-Z]{3}$/.test(finalCurrency) || !validDate(supportDate) || !optionalText(details, 5000)) {
    return fail(res, 422, 'Enter valid disbursement and support details.');
  }

  // Bulk payment orders per section: ALL / ALL_SCHOLARS / ALL_TEACHERS / ALL_MENTORS / ALL_STAFF
  const bulkMap = {
    ALL: { group: normalizedGroup, roles: normalizedGroup === 'staff' ? ['admin', 'collaborator', 'ceo'] : [normalizedGroup] },
    ALL_SCHOLARS: { group: 'scholar', roles: ['scholar'] },
    ALL_TEACHERS: { group: 'teacher', roles: ['teacher'] },
    ALL_MENTORS: { group: 'mentor', roles: ['mentor'] },
    ALL_STAFF: { group: 'staff', roles: ['admin', 'collaborator', 'ceo'] }
  };

  if (bulkMap[beneficiaryId]) {
    const { group, roles } = bulkMap[beneficiaryId];
    const recipients = await User.findAll({ where: { role: { [Op.in]: roles } } });
    if (!recipients.length) return fail(res, 404, `No active ${group} accounts found to create payment orders for.`);

    const createdList = [];
    for (const recipient of recipients) {
      const rec = await ProgramAssistance.create({
        beneficiaryId: recipient.id,
        recipientGroup: group,
        supportType: supportType.trim(),
        amount: numericAmount,
        currency: finalCurrency,
        supportDate,
        disbursementMethod: String(disbursementMethod || 'MTN Mobile Money').trim(),
        recipientAccount: String(recipientAccount || recipient.phone || recipient.email || '').trim(),
        referenceNumber: String(referenceNumber || `ORD-${Date.now().toString().slice(-6)}`).trim(),
        disbursedBy: String(disbursedBy || req.user.name || 'Generation Rise Foundation').trim(),
        details: details?.trim() || null,
        status: 'Pending CEO Approval',
        createdById: req.user.id,
        receivedConfirmed: false,
        confirmedAt: null
      });
      createdList.push(rec);
    }

    const totalBatchAmount = numericAmount * createdList.length;
    await notifyRole(
      'ceo',
      `Payment Orders Awaiting CEO Approval (${createdList.length})`,
      `${req.user.name} submitted ${createdList.length} ${group} payment order(s) for "${supportType.trim()}" totaling ${totalBatchAmount.toLocaleString()} ${finalCurrency}.`,
      'assistance',
      'support'
    );

    const firstFull = await ProgramAssistance.findByPk(createdList[0].id, { include: assistanceInclude() });
    return res.status(201).json({
      ...publicAssistance(firstFull),
      created_count: createdList.length
    });
  }

  if (!validUuid(beneficiaryId)) {
    return fail(res, 422, 'Please select a valid recipient.');
  }

  const recipient = await User.findByPk(beneficiaryId);
  if (!recipient) return fail(res, 404, 'Selected recipient account was not found.');

  const resolvedGroup = deriveRecipientGroup(recipient.role, requestedGroup);

  const record = await ProgramAssistance.create({
    beneficiaryId: recipient.id,
    recipientGroup: resolvedGroup,
    supportType: supportType.trim(),
    amount: numericAmount,
    currency: finalCurrency,
    supportDate,
    disbursementMethod: String(disbursementMethod || 'MTN Mobile Money').trim(),
    recipientAccount: String(recipientAccount || recipient.phone || '').trim(),
    referenceNumber: String(referenceNumber || `ORD-${Date.now().toString().slice(-6)}`).trim(),
    disbursedBy: String(disbursedBy || req.user.name || 'Generation Rise Foundation').trim(),
    details: details?.trim() || null,
    status: 'Pending CEO Approval',
    createdById: req.user.id,
    receivedConfirmed: false,
    confirmedAt: null
  });

  await notifyRole(
    'ceo',
    'Payment Order Awaiting CEO Approval',
    `${req.user.name} created a ${resolvedGroup} payment order of ${numericAmount.toLocaleString()} ${finalCurrency} for ${recipient.name} (${supportType.trim()}).`,
    'assistance',
    'support'
  );

  res.status(201).json(publicAssistance(await ProgramAssistance.findByPk(record.id, {
    include: assistanceInclude()
  })));
}));

// CEO-Only Approval / Rejection Decision Endpoint
router.patch('/financial-assistance/:id/decision', asyncRoute(async (req, res) => {
  if (req.user.role !== 'ceo') {
    return fail(res, 403, 'Access denied. Only the CEO can approve or reject payment orders.');
  }
  const record = await ProgramAssistance.findByPk(req.params.id, { include: assistanceInclude() });
  if (!record) return fail(res, 404, 'Payment order not found.');

  const { decision, approval_notes: approvalNotes = '' } = req.body || {};
  const normalized = String(decision || '').trim().toLowerCase();
  if (!['approve', 'approved', 'reject', 'rejected'].includes(normalized)) {
    return fail(res, 422, 'Decision must be "approve" or "reject".');
  }

  const nextStatus = normalized.startsWith('approve') ? 'Approved' : 'Rejected';
  await record.update({
    status: nextStatus,
    approvedById: req.user.id,
    approvedAt: new Date(),
    approvalNotes: String(approvalNotes || '').trim() || null
  });

  const amountText = `${Number(record.amount || 0).toLocaleString()} ${record.currency || 'RWF'}`;
  const noteSuffix = approvalNotes ? ` Note: ${String(approvalNotes).trim()}` : '';
  await notifyRole(
    'admin',
    nextStatus === 'Approved' ? 'Payment Order Approved by CEO' : 'Payment Order Rejected by CEO',
    `CEO ${req.user.name} ${nextStatus.toLowerCase()} the ${amountText} payment order for ${record.beneficiary?.name || 'recipient'} (${record.supportType}).${noteSuffix}`,
    'assistance',
    'support'
  );

  const updated = await ProgramAssistance.findByPk(record.id, { include: assistanceInclude() });
  res.json(publicAssistance(updated));
}));

// Update Disbursement (CEO approves/rejects; Admin can disburse ONLY after CEO approval or edit pending/rejected orders)
router.patch('/financial-assistance/:id', asyncRoute(async (req, res) => {
  if (!['admin', 'ceo'].includes(req.user.role)) {
    return fail(res, 403, 'Access denied. Only administrators or the CEO can update payment orders.');
  }
  const record = await ProgramAssistance.findByPk(req.params.id, { include: assistanceInclude() });
  if (!record) return fail(res, 404, 'Disbursement record not found.');

  const {
    status,
    details,
    amount,
    currency,
    support_type: supportType,
    support_date: supportDate,
    disbursement_method: disbursementMethod,
    recipient_account: recipientAccount,
    reference_number: referenceNumber,
    disbursed_by: disbursedBy,
    approval_notes: approvalNotes
  } = req.body || {};

  if (req.user.role === 'ceo') {
    if (!['Approved', 'Rejected'].includes(status)) {
      return fail(res, 422, 'CEO can mark a payment order as Approved or Rejected.');
    }
    await record.update({
      status,
      approvedById: req.user.id,
      approvedAt: new Date(),
      approvalNotes: approvalNotes !== undefined ? (String(approvalNotes).trim() || null) : record.approvalNotes
    });
    const amountText = `${Number(record.amount || 0).toLocaleString()} ${record.currency || 'RWF'}`;
    await notifyRole(
      'admin',
      status === 'Approved' ? 'Payment Order Approved by CEO' : 'Payment Order Rejected by CEO',
      `CEO ${req.user.name} ${status.toLowerCase()} the ${amountText} payment order for ${record.beneficiary?.name || 'recipient'}.`,
      'assistance',
      'support'
    );
    const updated = await ProgramAssistance.findByPk(record.id, { include: assistanceInclude() });
    return res.json(publicAssistance(updated));
  }

  // Admin updates
  const updates = {};
  if (status !== undefined) {
    const cleanStatus = String(status).trim();
    if (cleanStatus === 'Approved' || cleanStatus === 'Rejected') {
      return fail(res, 403, 'Only the CEO can approve or reject payment orders.');
    }
    if (cleanStatus === 'Disbursed') {
      if (record.status !== 'Approved' && record.status !== 'Disbursed') {
        return fail(res, 403, 'CEO approval is required before sending or marking funds as Disbursed.');
      }
      updates.status = 'Disbursed';
      updates.receivedConfirmed = true;
      updates.confirmedAt = new Date();
    } else if (cleanStatus === 'Pending CEO Approval') {
      updates.status = 'Pending CEO Approval';
      updates.approvedById = null;
      updates.approvedAt = null;
      updates.approvalNotes = null;
    } else {
      return fail(res, 422, 'Invalid status transition for administrator.');
    }
  }

  if (details !== undefined) updates.details = details?.trim() || null;
  if (supportType !== undefined && validText(supportType, 2, 100)) updates.supportType = supportType.trim();
  if (amount !== undefined && Number.isFinite(Number(amount)) && Number(amount) >= 0) updates.amount = Number(amount);
  if (currency !== undefined && /^[A-Z]{3}$/.test(String(currency).trim().toUpperCase())) updates.currency = String(currency).trim().toUpperCase();
  if (supportDate !== undefined && validDate(supportDate)) updates.supportDate = supportDate;
  if (disbursementMethod !== undefined) updates.disbursementMethod = String(disbursementMethod).trim();
  if (recipientAccount !== undefined) updates.recipientAccount = String(recipientAccount).trim();
  if (referenceNumber !== undefined) updates.referenceNumber = String(referenceNumber).trim();
  if (disbursedBy !== undefined) updates.disbursedBy = String(disbursedBy).trim();

  const wasDisbursed = record.status === 'Disbursed';
  await record.update(updates);

  if (updates.status === 'Disbursed' && !wasDisbursed) {
    await notifyUser(
      record.beneficiaryId,
      'Payment / Allowance Disbursed',
      `Your ${record.supportType} of ${Number(record.amount || 0).toLocaleString()} ${record.currency || 'RWF'} via ${record.disbursementMethod} has been approved by the CEO and sent.`,
      'assistance',
      'support'
    );
  } else if (updates.status === 'Pending CEO Approval') {
    await notifyRole(
      'ceo',
      'Payment Order Resubmitted for CEO Approval',
      `${req.user.name} resubmitted the ${Number(record.amount || 0).toLocaleString()} ${record.currency || 'RWF'} payment order for ${record.beneficiary?.name || 'recipient'}.`,
      'assistance',
      'support'
    );
  }

  const updated = await ProgramAssistance.findByPk(record.id, { include: assistanceInclude() });
  res.json(publicAssistance(updated));
}));

// Admin CRUD: Delete Disbursement
router.delete('/financial-assistance/:id', asyncRoute(async (req, res) => {
  if (req.user.role !== 'admin') {
    return fail(res, 403, 'Access denied. Only administrators can delete disbursement records.');
  }
  const record = await ProgramAssistance.findByPk(req.params.id);
  if (!record) return fail(res, 404, 'Disbursement record not found.');
  await record.destroy();
  res.json({ success: true, message: 'Disbursement record deleted successfully.' });
}));

// Scholar Support Requests ("Ask Support" modal with optional attachment)
router.get('/support-requests', asyncRoute(async (req, res) => {
  const scholar = isScholarRole(req.user);
  const staff = isStaff(req.user);
  if (!scholar && !staff) return fail(res, 403, 'Access denied.');

  const where = scholar ? { beneficiaryId: req.user.id } : {};
  const items = await ProgramSupportRequest.findAll({
    where,
    include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'university'] }],
    order: [['createdAt', 'DESC']]
  });
  res.json(items.map(publicSupportRequest));
}));

router.post('/support-requests', upload.single('attachment'), asyncRoute(async (req, res) => {
  if (!requireScholar(req, res)) return;
  const {
    category = 'General Support',
    situation = '',
    problem = ''
  } = req.body || {};

  if (!validText(category, 2, 100) || !validText(situation, 5, 5000) || !validText(problem, 5, 5000)) {
    return fail(res, 422, 'Please explain both your situation and your problem clearly (at least 5 characters each).');
  }

  let attachmentMeta = {};
  let writtenFilePath = null;
  if (req.file) {
    const file = req.file;
    const fileName = path.basename(file.originalname || '').replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 255);
    const extension = path.extname(fileName).toLowerCase();
    const contentType = supportAttachmentTypes.get(extension);
    if (!fileName || !contentType) {
      return fail(res, 415, 'Attachment must be a PDF, Office document, or image (PNG, JPG, WEBP).');
    }
    if (!file.size || !attachmentSignatureIsValid(file.buffer, extension)) {
      return fail(res, 400, 'The uploaded file contents do not match its file type.');
    }
    await fs.mkdir(attachmentDirectory, { recursive: true });
    const storageKey = `${randomUUID().replaceAll('-', '')}${extension}`;
    writtenFilePath = path.join(attachmentDirectory, storageKey);
    await fs.writeFile(writtenFilePath, file.buffer, { flag: 'wx' });
    attachmentMeta = {
      attachmentName: fileName,
      attachmentStorageKey: storageKey,
      attachmentContentType: contentType,
      attachmentFileSize: file.size
    };
  }

  try {
    const created = await ProgramSupportRequest.create({
      beneficiaryId: req.user.id,
      category: category.trim(),
      situation: situation.trim(),
      problem: problem.trim(),
      status: 'Pending',
      ...attachmentMeta
    });

    const fullRecord = await ProgramSupportRequest.findByPk(created.id, {
      include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'university'] }]
    });

    await notifyStaff(
      'New Scholar Support Request',
      `${fullRecord.beneficiary?.name || 'A scholar'} requested support (${fullRecord.category}).`,
      'assistance',
      'support'
    );

    res.status(201).json(publicSupportRequest(fullRecord));
  } catch (err) {
    if (writtenFilePath) {
      await fs.unlink(writtenFilePath).catch(() => null);
    }
    throw err;
  }
}));

router.get('/support-requests/:requestId/attachment', asyncRoute(async (req, res) => {
  const item = await ProgramSupportRequest.findByPk(req.params.requestId);
  if (!item || !item.attachmentStorageKey) return fail(res, 404, 'Attachment not found.');
  if (!isStaff(req.user) && item.beneficiaryId !== req.user.id) {
    return fail(res, 404, 'Attachment not found.');
  }
  const location = path.join(attachmentDirectory, path.basename(item.attachmentStorageKey));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.download(location, item.attachmentName || 'support-attachment', (error) => {
    if (error && !res.headersSent) {
      res.status(error.code === 'ENOENT' ? 404 : 500).json({ detail: 'Attachment could not be downloaded.' });
    }
  });
}));

router.patch('/support-requests/:requestId', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { status, staff_notes: staffNotes } = req.body || {};
  if (status !== undefined && !['Pending', 'In Review', 'Resolved', 'Declined'].includes(status)) {
    return fail(res, 422, 'Enter a valid support request status.');
  }
  if (!optionalText(staffNotes, 5000)) {
    return fail(res, 422, 'Staff notes are too long.');
  }
  const item = await ProgramSupportRequest.findByPk(req.params.requestId);
  if (!item) return fail(res, 404, 'Support request not found.');
  const updates = {};
  if (status !== undefined) updates.status = status;
  if (staffNotes !== undefined) updates.staffNotes = staffNotes?.trim() || null;
  await item.update(updates);

  await notifyUser(
    item.beneficiaryId,
    'Support Request Updated',
    `Your support request (${item.category}) status is now ${item.status}.`,
    'assistance',
    'support'
  );

  const reloaded = await ProgramSupportRequest.findByPk(item.id, {
    include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'university'] }]
  });
  res.json(publicSupportRequest(reloaded));
}));

// PDF exports
router.get('/academic-results/export', asyncRoute(async (req, res) => {
  const staff = isStaff(req.user);
  if (!staff && req.user.role !== 'scholar') return fail(res, 403, 'Access denied.');
  const records = await ProgramAcademicResult.findAll({
    where: staff ? {} : { beneficiaryId: req.user.id },
    include: academicInclude(),
    order: [['createdAt', 'DESC']]
  });
  const filtered = filterAcademicRecords(records.map(publicAcademicResult), req.query);
  const dateStamp = new Date().toISOString().slice(0, 10);

  if (req.query.mode === 'summary') {
    return sendPdf(res, `academic-results-summary-${dateStamp}.pdf`, {
      title: 'Academic Results Transcripts Report',
      subtitle: `Generated ${dateStamp} · ${filtered.length} transcript(s)`,
      columns: [
        { label: 'Scholar', weight: 1.5, value: (row) => row.beneficiary_name },
        { label: 'Campus', weight: 1, value: (row) => row.campus || '-' },
        { label: 'Combo', weight: 0.9, value: (row) => row.combination || '-' },
        { label: 'Year', weight: 0.8, value: (row) => row.year_level || '-' },
        { label: 'Ac. Year', weight: 0.9, value: (row) => row.academic_year },
        { label: 'Semester', weight: 1, value: (row) => row.term },
        { label: 'Mods', weight: 0.6, value: (row) => (row.modules || []).length },
        { label: 'Credits', weight: 0.7, value: (row) => row.total_credits },
        { label: 'Avg %', weight: 0.8, value: (row) => `${Number(row.average_score ?? 0).toFixed(2)}%` },
        { label: 'Grade', weight: 0.6, value: (row) => row.overall_aggregate },
        { label: 'Verdict', weight: 1.3, value: (row) => row.verdict },
        { label: 'Status', weight: 0.8, value: (row) => row.status }
      ],
      rows: filtered
    });
  }

  const moduleRows = filtered.flatMap((row) =>
    (row.modules || []).map((mod) => ({ row, mod }))
  );
  sendPdf(res, `academic-results-modules-${dateStamp}.pdf`, {
    title: 'Academic Results Modules & Credits Report',
    subtitle: `Generated ${dateStamp} · ${moduleRows.length} module row(s)`,
    columns: [
      { label: 'Scholar', weight: 1.5, value: ({ row }) => row.beneficiary_name },
      { label: 'Campus', weight: 0.9, value: ({ row }) => row.campus || '-' },
      { label: 'Combo', weight: 0.8, value: ({ row }) => row.combination || '-' },
      { label: 'Year', weight: 0.7, value: ({ row }) => row.year_level || '-' },
      { label: 'Semester', weight: 0.9, value: ({ row }) => row.term },
      { label: 'Module', weight: 0.9, value: ({ mod }) => mod.module_code },
      { label: 'Title', weight: 1.4, value: ({ mod }) => mod.module_name || '-' },
      { label: 'Credits', weight: 0.6, value: ({ mod }) => mod.credits },
      { label: 'Marks', weight: 0.8, value: ({ mod }) => `${mod.marks}/${mod.max_marks}` },
      { label: 'Grade', weight: 0.6, value: ({ mod }) => mod.aggregate },
      { label: 'Verdict', weight: 1.1, value: ({ row }) => row.verdict }
    ],
    rows: moduleRows
  });
}));

router.get('/financial-assistance/export', asyncRoute(async (req, res) => {
  if (req.user.role !== 'admin') return fail(res, 403, 'Access denied. Only administrators can export support records.');
  const records = await ProgramAssistance.findAll({
    include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name', 'email', 'university'] }],
    order: [['supportDate', 'DESC']]
  });
  const dateStamp = new Date().toISOString().slice(0, 10);
  sendPdf(res, `support-disbursements-${dateStamp}.pdf`, {
    title: 'Financial Support & Stipend Disbursements',
    subtitle: `Generated ${dateStamp} · ${records.length} disbursement(s)`,
    columns: [
      { label: 'Scholar', weight: 1.5, value: (row) => row.beneficiary?.name },
      { label: 'University', weight: 1.4, value: (row) => row.beneficiary?.university || 'University of Rwanda' },
      { label: 'Category', weight: 1.4, value: (row) => row.supportType },
      { label: 'Amount', weight: 0.9, value: (row) => `${row.amount} ${row.currency}` },
      { label: 'Method', weight: 1.1, value: (row) => row.disbursementMethod },
      { label: 'Reference', weight: 1.1, value: (row) => row.referenceNumber || '-' },
      { label: 'Date', weight: 0.8, value: (row) => row.supportDate },
      { label: 'Status', weight: 0.8, value: (row) => row.status }
    ],
    rows: records
  });
}));

router.get('/beneficiaries/export', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const people = await User.findAll({
    where: { role: 'scholar' },
    include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }],
    order: [['name', 'ASC']]
  });
  const dateStamp = new Date().toISOString().slice(0, 10);
  sendPdf(res, `participants-${dateStamp}.pdf`, {
    title: 'Rise Her Scholars Roster',
    subtitle: `Generated ${dateStamp} · ${people.length} scholar(s)`,
    columns: [
      { label: 'Full Name', weight: 1.6, value: (row) => row.name },
      { label: 'Email', weight: 1.8, value: (row) => row.email },
      { label: 'Cohort', weight: 1.2, value: (row) => row.cohort?.name || 'Unassigned' },
      { label: 'University', weight: 1.5, value: (row) => row.university || '-' },
      { label: 'Year Level', weight: 0.9, value: (row) => row.yearLevel || '-' }
    ],
    rows: people
  });
}));

// AI assistance tools
router.post('/ai/report-assist', asyncRoute(async (req, res) => {
  if (!['scholar', ...staffRoles].includes(req.user.role)) return fail(res, 403, 'Access denied.');
  const { raw_title: title, raw_content: content } = req.body || {};
  if (!optionalText(title, 160) || !optionalText(content, 10000)) return fail(res, 422, 'Enter valid report notes.');
  const result = await generateText(
    `Polish this participant progress report. Title: ${title || 'Progress report'}. Notes: ${content || ''}. Include concise highlights, challenges, and next-step goals. Return only the report body.`,
    `Highlights & milestones:\n${content || 'I attended sessions and worked on my assignments.'}\n\nChallenges & needs:\nAdd any support or clarification you need.\n\nGoals for next week:\nSet one practical study or personal development goal.`
  );
  res.json({ content: result });
}));

router.post('/ai/report-feedback', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const report = req.body?.report_id ? await ProgramReport.findByPk(req.body.report_id, {
    include: [{ model: User, as: 'beneficiary', attributes: ['id', 'name'] }]
  }) : null;
  if (req.body?.report_id && !report) return fail(res, 404, 'Report not found.');
  const title = report?.title || req.body?.report_title;
  const content = report?.content || req.body?.report_content;
  if (!validText(title, 1, 160) || !validText(content, 1, 10000)) return fail(res, 422, 'Report details are required.');
  const name = report?.beneficiary?.name || req.body?.beneficiary_name || 'the scholar';
  const status = req.body?.status || 'Reviewed';
  const feedback = await generateText(
    `Write encouraging, constructive, actionable 2-3 sentence staff feedback for ${name}. Report title: ${title}. Content: ${content}. Review status: ${status}.`,
    `Thank you for sharing your progress, ${name.split(' ')[0]}. Your effort is appreciated; keep building on what is working and reach out if you need help with the challenges you described.`
  );
  res.json({ feedback });
}));

router.post('/ai/academic-feedback', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const result = req.body?.result_id ? await ProgramAcademicResult.findByPk(req.body.result_id, {
    include: [
      { model: User, as: 'beneficiary', attributes: ['id', 'name'] },
      { model: ProgramAcademicModule, as: 'modules', required: false }
    ]
  }) : null;
  if (req.body?.result_id && !result) return fail(res, 404, 'Academic result not found.');
  const serialized = result ? publicAcademicResult(result) : null;
  const subject = serialized?.subject || req.body?.subject || 'Academic Modules';
  const score = serialized?.average_score ?? serialized?.score ?? req.body?.score;
  const maxScore = serialized ? 100 : (req.body?.max_score ?? 100);
  if (!validText(subject, 1, 120) || !Number.isFinite(Number(score)) || !Number.isFinite(Number(maxScore)) || Number(maxScore) <= 0) {
    return fail(res, 422, 'Valid academic result details are required.');
  }
  const percentage = Math.round(Number(score) / Number(maxScore) * 100);
  const name = serialized?.beneficiary_name || req.body?.beneficiary_name || 'Scholar';
  const modulesDetail = serialized?.modules?.length
    ? ` Modules: ${serialized.modules.map((m) => `${m.module_code} (${m.marks}%, ${m.aggregate}, ${m.credits} cr)`).join(', ')}. Total credits: ${serialized.total_credits}, Verdict: ${serialized.verdict}.`
    : '';
  const feedback = await generateText(
    `Write encouraging, constructive, two-sentence academic feedback for ${name}, achieving ${percentage}% overall in ${subject}.${modulesDetail}`,
    percentage >= 80
      ? `Excellent work across ${subject}, ${name.split(' ')[0]} (${percentage}%). Your performance reflects strong preparation; consider sharing your study strategies with peers.`
      : `Thank you for submitting your ${subject} results, ${name.split(' ')[0]} (${percentage}%). Keep building on your stronger modules and schedule targeted practice for lower-scoring units.`
  );
  res.json({ feedback });
}));

router.post('/ai/mentorship-goal', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { cohort_id: cohortId, cohort_name: cohortName, mentor_name: mentorName, notes } = req.body || {};
  if (!optionalText(cohortName, 120) || !optionalText(mentorName, 150) || !optionalText(notes, 5000)) {
    return fail(res, 422, 'Enter valid mentorship context.');
  }
  const cohort = cohortId ? await Cohort.findByPk(cohortId) : null;
  const name = cohortName || cohort?.name || 'Cohort';
  const goal = await generateText(
    `Create a practical 2-3 sentence mentorship goal and session roadmap for ${name}, mentor ${mentorName || 'cohort mentor'}. Context: ${notes || 'academic and personal development'}.`,
    `Support ${name} members in building consistent study habits, confidence, and career goals. Review progress in each session and agree on one achievable action before the next check-in.`
  );
  res.json({ goal });
}));

router.post('/ai/cohort-mission', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const { name } = req.body || {};
  if (!validText(name, 2, 120)) return fail(res, 422, 'Cohort name is required.');
  const description = await generateText(
    `Write a short, inspiring mission statement for a Generation Rise cohort named ${name}.`,
    `${name} is a community of learners growing through academic progress, mentorship, and mutual support.`
  );
  res.json({ description });
}));

// Expose the BTG user directory as the participant list for staff workflows.
router.get('/beneficiaries', asyncRoute(async (req, res) => {
  if (!requireStaff(req, res)) return;
  const where = { role: 'scholar' };
  if (req.user.role === 'mentor') {
    where.assignedMentorId = req.user.id;
  }
  const people = await User.findAll({
    where,
    attributes: ['id', 'name', 'email', 'role', 'cohortId', 'university', 'yearLevel'],
    order: [['name', 'ASC']]
  });
  res.json(people.map(publicPerson));
}));

export default router;
