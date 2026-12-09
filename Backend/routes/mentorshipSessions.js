import express from 'express';
import multer from 'multer';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { Op } from 'sequelize';
import {
  Cohort,
  LiveSession,
  LiveSessionParticipant,
  MentorshipAttendance,
  MentorshipMaterial,
  MentorshipSession,
  MentorshipSubmission,
  Notification,
  User
} from '../models.js';
import { authenticateToken } from '../middleware/auth.js';
import {
  dispatchFaceToFaceClassEmail,
  dispatchLiveClassStartedEmail,
  dispatchOnlineSessionReminder,
  runMentorshipReminderSweep,
  safeParseJsonArray
} from '../utils/mentorshipMailer.js';
import { clearLiveRoom, getLiveIO, getLiveRoomParticipants } from '../sockets/liveClassroom.js';

const router = express.Router();
router.use(authenticateToken);
router.use((req, res, next) => {
  if (req.user?.role === 'ceo' && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    return res.status(403).json({
      detail: 'CEO account has read-only executive oversight on mentorship sessions.',
      error: 'CEO account has read-only executive oversight on mentorship sessions.'
    });
  }
  return next();
});

const staffRoles = new Set(['teacher', 'admin', 'mentor', 'ceo']);
const isStaff = (user) => staffRoles.has(user?.role);

async function getMentorAssignedScholarIds(mentorId) {
  const mentees = await User.findAll({
    where: { role: 'scholar', assignedMentorId: mentorId },
    attributes: ['id']
  });
  return new Set(mentees.map((m) => m.id));
}

function canMentorManageSession(user, session) {
  if (user?.role !== 'mentor') return true;
  return session.createdById === user.id;
}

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
  ['.zip', 'application/zip']
]);

function asyncRoute(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

function fail(res, status, detail) {
  return res.status(status).json({ detail, error: detail });
}

function plain(model) {
  return model?.get ? model.get({ plain: true }) : model;
}

async function saveUploadedFile(file) {
  const safeName = path
    .basename(file.originalname || 'file')
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .slice(0, 255);
  const ext = path.extname(safeName).toLowerCase();
  const contentType = allowedExtensions.get(ext);
  if (!safeName || !contentType) {
    const err = new Error('Unsupported file type. Allowed: PDF, Word, PowerPoint, Excel, TXT, CSV, PNG, JPG, ZIP.');
    err.status = 415;
    throw err;
  }
  await fs.mkdir(uploadDir, { recursive: true });
  const storageKey = `ms_${randomUUID().replaceAll('-', '')}${ext}`;
  const location = path.join(uploadDir, storageKey);
  await fs.writeFile(location, file.buffer, { flag: 'wx' });
  return {
    fileName: safeName,
    storageKey,
    contentType,
    fileSize: file.size || file.buffer.length
  };
}

async function serializeSessions(rawSessions, viewer) {
  const cohortIdSet = new Set();
  const scholarIdSet = new Set();

  const parsedMeta = rawSessions.map((s) => {
    const item = plain(s);
    const cohortIds = safeParseJsonArray(item.cohortIdsJson)
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0);
    const scholarIds = safeParseJsonArray(item.scholarIdsJson).filter((id) => typeof id === 'string');
    cohortIds.forEach((id) => cohortIdSet.add(id));
    scholarIds.forEach((id) => scholarIdSet.add(id));
    return { item, cohortIds, scholarIds };
  });

  const [cohorts, scholars] = await Promise.all([
    cohortIdSet.size
      ? Cohort.findAll({
          where: { id: { [Op.in]: [...cohortIdSet] } },
          attributes: ['id', 'name', 'university']
        })
      : [],
    scholarIdSet.size
      ? User.findAll({
          where: { id: { [Op.in]: [...scholarIdSet] } },
          attributes: ['id', 'name', 'email', 'phone', 'university', 'yearLevel', 'cohortId', 'avatarUrl', 'initials']
        })
      : []
  ]);

  const cohortMap = new Map(cohorts.map((c) => [c.id, plain(c)]));
  const scholarMap = new Map(scholars.map((u) => [u.id, plain(u)]));
  const staffView = isStaff(viewer);

  return parsedMeta.map(({ item, cohortIds, scholarIds }) => {
    const resolvedCohorts = cohortIds.map((id) => cohortMap.get(id)).filter(Boolean);
    const resolvedScholars = scholarIds
      .map((id) => scholarMap.get(id))
      .filter(Boolean)
      .map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone || '',
        university: u.university || '',
        year_level: u.yearLevel || '',
        cohort_id: u.cohortId,
        cohort_name: cohortMap.get(u.cohortId)?.name || null,
        avatar_url: u.avatarUrl || null,
        initials: u.initials
      }));

    const materials = (item.materials || []).map((m) => ({
      id: m.id,
      category: m.category,
      file_name: m.fileName,
      content_type: m.contentType,
      file_size: m.fileSize,
      created_at: m.createdAt
    }));

    const attendanceRecords = (item.attendanceRecords || [])
      .filter((a) => staffView || a.scholarId === viewer.id)
      .map((a) => ({
        id: a.id,
        scholar_id: a.scholarId,
        scholar_name: a.scholar?.name || scholarMap.get(a.scholarId)?.name || 'Scholar',
        status: a.status,
        notes: a.notes || '',
        updated_at: a.updatedAt
      }));

    const submissions = (item.submissions || [])
      .filter((sub) => staffView || sub.scholarId === viewer.id)
      .map((sub) => ({
        id: sub.id,
        scholar_id: sub.scholarId,
        scholar_name: sub.scholar?.name || scholarMap.get(sub.scholarId)?.name || 'Scholar',
        scholar_email: sub.scholar?.email || scholarMap.get(sub.scholarId)?.email || '',
        file_name: sub.fileName || null,
        content_type: sub.contentType || null,
        file_size: sub.fileSize || null,
        notes: sub.notes || '',
        score: sub.score ?? null,
        feedback: sub.feedback || '',
        status: sub.status,
        submitted_at: sub.submittedAt,
        reviewed_at: sub.reviewedAt || null
      }));

    const reminderLogs = safeParseJsonArray(item.reminderLogsJson);
    const presentCount = attendanceRecords.filter((a) => a.status === 'present').length;
    const lateCount = attendanceRecords.filter((a) => a.status === 'late').length;

    const liveParticipants = item.liveSession?.participants || [];
    const activeInMemory = item.liveSessionId ? getLiveRoomParticipants(item.liveSessionId) : [];
    const joinedParticipants = liveParticipants.filter((p) => p.status === 'JOINED' || p.joinedAt);
    const liveJoinedCount = Math.max(
      joinedParticipants.length,
      activeInMemory.filter((p) => !p.isHost).length
    );
    const liveActiveScholars = activeInMemory
      .filter((p) => !p.isHost)
      .map((p) => `${p.firstName || ''} ${p.lastName || ''}`.trim() || p.email || 'Scholar');

    const creatorRole = item.createdBy?.role || 'teacher';
    const sessionKind = creatorRole === 'mentor' ? 'mentorship' : 'course';

    return {
      id: item.id,
      created_by_id: item.createdById,
      creator_role: creatorRole,
      session_kind: sessionKind,
      mentor_name: item.mentorName,
      program_name: item.programName,
      title: item.title,
      goal: item.goal,
      notes: item.notes || '',
      delivery_mode: item.deliveryMode, // 'face_to_face' | 'online'
      venue: item.deliveryMode === 'online' ? null : (item.venue || ''),
      live_session_id: item.liveSessionId || null,
      live_room_status: item.deliveryMode === 'online'
        ? (item.liveSession?.status || (item.status === 'Completed' || item.status === 'Cancelled' ? 'ENDED' : 'UPCOMING'))
        : null,
      live_started_at: item.liveSession?.startedAt || null,
      live_ended_at: item.liveSession?.endedAt || null,
      live_joined_count: liveJoinedCount,
      live_active_scholars: liveActiveScholars,
      scheduled_at: item.scheduledAt,
      status: item.status,
      cohort_ids: cohortIds,
      cohorts: resolvedCohorts,
      scholar_ids: scholarIds,
      scholars: staffView ? resolvedScholars : resolvedScholars.filter((s) => s.id === viewer.id),
      scholar_count: resolvedScholars.length,
      has_assignment: Boolean(item.hasAssignment),
      assignment_title: item.assignmentTitle || '',
      assignment_instructions: item.assignmentInstructions || '',
      assignment_due_date: item.assignmentDueDate || null,
      assignment_grading_optional: item.assignmentGradingOptional !== false,
      assignment_max_score: item.assignmentMaxScore ?? 100,
      materials,
      reference_materials: materials.filter((m) => m.category !== 'assignment_brief'),
      assignment_materials: materials.filter((m) => m.category === 'assignment_brief'),
      attendance: attendanceRecords,
      attendance_summary: {
        marked: attendanceRecords.length,
        present: presentCount,
        late: lateCount,
        absent: attendanceRecords.filter((a) => a.status === 'absent').length,
        excused: attendanceRecords.filter((a) => a.status === 'excused').length,
        total_scholars: resolvedScholars.length
      },
      submissions,
      submission_count: submissions.length,
      reminder_day_before_sent: Boolean(item.reminderDayBeforeSent),
      reminder_day_before_sent_at: item.reminderDayBeforeSentAt || null,
      reminder_exact_time_sent: Boolean(item.reminderExactTimeSent),
      reminder_exact_time_sent_at: item.reminderExactTimeSentAt || null,
      reminder_logs: staffView ? reminderLogs : [],
      created_at: item.createdAt,
      updated_at: item.updatedAt
    };
  });
}

async function resolveOnlineScholarIds(session) {
  const explicitIds = safeParseJsonArray(session.scholarIdsJson).filter((id) => typeof id === 'string' && id.trim());
  const cohortIds = safeParseJsonArray(session.cohortIdsJson)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  if (explicitIds.length) {
    const users = await User.findAll({
      where: { id: { [Op.in]: explicitIds }, role: 'scholar' },
      attributes: ['id']
    });
    return users.map((u) => u.id);
  }
  if (cohortIds.length) {
    const users = await User.findAll({
      where: { cohortId: { [Op.in]: cohortIds }, role: 'scholar' },
      attributes: ['id']
    });
    return users.map((u) => u.id);
  }
  return [];
}

async function ensureLinkedLiveSession(session, fallbackHostId) {
  if (!session || session.deliveryMode !== 'online') return null;

  if (session.liveSessionId) {
    const existing = await LiveSession.findByPk(session.liveSessionId, {
      include: [{ model: LiveSessionParticipant, as: 'participants', required: false }]
    });
    if (existing) return existing;
  }

  const scholarIds = await resolveOnlineScholarIds(session);
  const cohortIds = safeParseJsonArray(session.cohortIdsJson)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

  const liveSession = await LiveSession.create({
    hostId: session.createdById || fallbackHostId,
    cohortId: cohortIds[0] || null,
    title: session.title || session.programName,
    topic: session.goal || '',
    type: scholarIds.length === 1 ? 'ONE_ON_ONE' : 'GROUP',
    status: session.status === 'Completed' || session.status === 'Cancelled' ? 'ENDED' : 'UPCOMING',
    scheduledAt: session.scheduledAt || null
  });

  if (scholarIds.length > 0) {
    await LiveSessionParticipant.bulkCreate(
      scholarIds.map((scholarId) => ({
        sessionId: liveSession.id,
        scholarId,
        status: 'INVITED'
      })),
      { ignoreDuplicates: true }
    );
  }

  await session.update({ liveSessionId: liveSession.id });
  return LiveSession.findByPk(liveSession.id, {
    include: [{ model: LiveSessionParticipant, as: 'participants', required: false }]
  });
}

function sessionIncludes() {
  return [
    { model: User, as: 'createdBy', attributes: ['id', 'role', 'name'], required: false },
    { model: MentorshipMaterial, as: 'materials', required: false },
    {
      model: MentorshipAttendance,
      as: 'attendanceRecords',
      required: false,
      include: [{ model: User, as: 'scholar', attributes: ['id', 'name', 'email'] }]
    },
    {
      model: MentorshipSubmission,
      as: 'submissions',
      required: false,
      include: [{ model: User, as: 'scholar', attributes: ['id', 'name', 'email'] }]
    },
    {
      model: LiveSession,
      as: 'liveSession',
      required: false,
      include: [{ model: LiveSessionParticipant, as: 'participants', required: false }]
    }
  ];
}

// 1. List Mentorship Sessions
router.get('/', asyncRoute(async (req, res) => {
  if (!isStaff(req.user) && req.user.role !== 'scholar') {
    return fail(res, 403, 'Access denied.');
  }

  const allSessions = await MentorshipSession.findAll({
    include: sessionIncludes(),
    order: [['scheduledAt', 'DESC'], ['createdAt', 'DESC']]
  });

  let filtered = allSessions;
  if (req.user.role === 'scholar') {
    const account = await User.findByPk(req.user.id, { attributes: ['id', 'cohortId'] });
    filtered = allSessions.filter((s) => {
      const scholarIds = safeParseJsonArray(s.scholarIdsJson);
      const cohortIds = safeParseJsonArray(s.cohortIdsJson).map(Number);
      return scholarIds.includes(req.user.id) || (account?.cohortId && cohortIds.includes(Number(account.cohortId)));
    });
  } else if (req.user.role === 'mentor') {
    // Mentors only see online mentorship sessions they scheduled themselves (never courses)
    filtered = allSessions.filter(
      (s) => s.createdById === req.user.id && s.deliveryMode === 'online'
    );
  } else if (req.user.role === 'teacher') {
    // Teachers see Courses only (non-mentor entries)
    filtered = allSessions.filter((s) => (s.createdBy?.role || 'teacher') !== 'mentor');
  }

  res.json(await serializeSessions(filtered, req.user));
}));

// 2. Create Mentorship Session (Teacher / Staff)
router.post('/', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) {
    return fail(res, 403, 'Staff access is required to create mentorship sessions.');
  }

  const {
    program_name: programName,
    title,
    mentor_name: mentorName,
    goal,
    notes,
    delivery_mode: rawDeliveryMode,
    venue,
    scheduled_at: scheduledAt,
    cohort_ids: rawCohortIds = [],
    scholar_ids: rawScholarIds = [],
    has_assignment: hasAssignment = false,
    assignment_title: assignmentTitle = '',
    assignment_instructions: assignmentInstructions = '',
    assignment_due_date: assignmentDueDate = null,
    assignment_grading_optional: assignmentGradingOptional = true,
    assignment_max_score: assignmentMaxScore = 100
  } = req.body || {};

  const isMentorCreator = req.user.role === 'mentor';
  const rawProgram = typeof programName === 'string' ? programName.trim() : '';
  const rawTitle = typeof title === 'string' ? title.trim() : '';
  const rawGoal = typeof goal === 'string' ? goal.trim() : '';

  if (isMentorCreator) {
    if (rawTitle.length < 2 && rawProgram.length < 2) {
      return fail(res, 422, 'Please enter a short session topic.');
    }
  } else {
    if (rawProgram.length < 2) {
      return fail(res, 422, 'Course name is required.');
    }
    if (rawGoal.length < 3) {
      return fail(res, 422, 'Course goal or description is required.');
    }
  }

  const effectiveProgramName = isMentorCreator
    ? (rawProgram || 'Online Mentorship')
    : rawProgram;
  const effectiveTitle = rawTitle || rawProgram || 'Online Mentorship Session';
  const effectiveGoal = rawGoal || effectiveTitle;
  if (isMentorCreator && rawDeliveryMode !== undefined && rawDeliveryMode !== null && rawDeliveryMode !== '' && rawDeliveryMode !== 'online') {
    return fail(res, 422, 'Mentors can only schedule online mentorship sessions.');
  }
  const normalizedMode = isMentorCreator ? 'online' : (rawDeliveryMode === 'online' ? 'online' : 'face_to_face');
  if (normalizedMode === 'face_to_face' && (!venue || !String(venue).trim())) {
    return fail(res, 422, 'Please provide the venue or place for a face-to-face course.');
  }
  if (normalizedMode === 'online' && !scheduledAt) {
    return fail(
      res,
      422,
      isMentorCreator
        ? 'Please choose a date and time for an online mentorship session so automatic reminders can be scheduled.'
        : 'Please choose a date and time for an online course so automatic reminders can be scheduled.'
    );
  }

  let cohortIds = [...new Set((Array.isArray(rawCohortIds) ? rawCohortIds : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  let scholarIds = [...new Set((Array.isArray(rawScholarIds) ? rawScholarIds : []).filter((id) => typeof id === 'string' && id.trim()))];

  // Mentors may only schedule mentorship sessions with their assigned mentee(s)
  if (req.user.role === 'mentor') {
    const menteeIds = await getMentorAssignedScholarIds(req.user.id);
    cohortIds = [];
    if (scholarIds.length === 0) {
      scholarIds = [...menteeIds];
    } else {
      const hasUnauthorized = scholarIds.some((id) => !menteeIds.has(id));
      if (hasUnauthorized) {
        return fail(res, 403, 'Mentors can only create mentorship sessions with their assigned mentee(s).');
      }
    }
    if (scholarIds.length === 0) {
      return fail(res, 422, 'You do not have any assigned mentees to invite.');
    }
  } else if (cohortIds.length > 0 && scholarIds.length === 0) {
    // If cohorts are selected and no explicit scholar list was sent, resolve all scholars in selected cohorts
    const cohortScholars = await User.findAll({
      where: { role: 'scholar', cohortId: { [Op.in]: cohortIds } },
      attributes: ['id']
    });
    scholarIds = cohortScholars.map((u) => u.id);
  }

  if (cohortIds.length === 0 && scholarIds.length === 0) {
    return fail(res, 422, 'Please select at least one cohort or scholar.');
  }

  const nowWithGrace = Date.now() - 60_000;
  const parsedScheduledAt = scheduledAt ? new Date(scheduledAt) : null;
  if (scheduledAt && Number.isNaN(parsedScheduledAt.valueOf())) {
    return fail(res, 422, 'Invalid session date and time.');
  }
  if (parsedScheduledAt && parsedScheduledAt.getTime() < nowWithGrace) {
    return fail(
      res,
      422,
      isMentorCreator
        ? 'Cannot schedule a mentorship session in the past. Please choose a future date and time.'
        : 'Cannot schedule a course in the past. Please choose a future date and time.'
    );
  }

  const parsedDueDate = assignmentDueDate ? new Date(assignmentDueDate) : null;
  if (assignmentDueDate && Number.isNaN(parsedDueDate.valueOf())) {
    return fail(res, 422, 'Invalid assignment due date.');
  }
  if (hasAssignment && parsedDueDate && parsedDueDate.getTime() < nowWithGrace) {
    return fail(res, 422, 'Assignment due date cannot be in the past. Please choose a future date and time.');
  }

  const session = await MentorshipSession.create({
    createdById: req.user.id,
    mentorName: (mentorName && String(mentorName).trim()) || req.user.name || (isMentorCreator ? 'Rise Her Mentor' : 'Rise Her Teacher'),
    programName: effectiveProgramName,
    title: effectiveTitle,
    goal: effectiveGoal,
    notes: notes ? String(notes).trim() : null,
    deliveryMode: normalizedMode,
    venue: normalizedMode === 'online' ? null : String(venue).trim(),
    scheduledAt: parsedScheduledAt,
    cohortIdsJson: JSON.stringify(cohortIds),
    scholarIdsJson: JSON.stringify(scholarIds),
    hasAssignment: Boolean(hasAssignment),
    assignmentTitle: hasAssignment ? (String(assignmentTitle || '').trim() || `${effectiveTitle} Assignment`) : null,
    assignmentInstructions: hasAssignment ? (String(assignmentInstructions || '').trim() || null) : null,
    assignmentDueDate: hasAssignment ? parsedDueDate : null,
    assignmentGradingOptional: assignmentGradingOptional !== false,
    assignmentMaxScore: assignmentMaxScore ? Number(assignmentMaxScore) : 100,
    status: 'Scheduled'
  });

  // Provision integrated WebRTC Live Classroom for online mentorship sessions
  if (normalizedMode === 'online') {
    const linkedLive = await ensureLinkedLiveSession(session, req.user.id);
    const io = getLiveIO();
    if (io && linkedLive) {
      scholarIds.forEach((sid) => {
        io.to(`user:${sid}`).emit('live:session-created', {
          sessionId: linkedLive.id,
          mentorshipSessionId: session.id,
          title: session.title,
          topic: session.goal,
          hostName: session.mentorName,
          scheduledAt: session.scheduledAt,
          type: linkedLive.type
        });
      });
    }
  }

  // Notify scholars
  if (normalizedMode === 'online' && scholarIds.length > 0) {
    await dispatchOnlineSessionReminder(session, 'scheduled');
    // Immediately sweep in case the online session is within 24 hours already
    runMentorshipReminderSweep().catch(() => {});
  } else if (scholarIds.length > 0) {
    const whenText = parsedScheduledAt ? ` on ${parsedScheduledAt.toLocaleString()}` : '';
    await Notification.bulkCreate(
      scholarIds.map((sid) => ({
        userId: sid,
        title: `New Face-to-Face Course: ${session.programName}`,
        message: `${session.title} at ${session.venue || 'TBA'}${whenText}.`,
        type: 'mentorship',
        link: '#/courses'
      }))
    );
    dispatchFaceToFaceClassEmail(session).catch((err) => {
      console.error('Face-to-face class email dispatch failed:', err.message);
    });
  }

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.status(201).json(serialized);
}));

// 3. Update Mentorship Session (status, assignment, venue, schedule, etc.)
router.patch('/:sessionId', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Mentorship session not found.');
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only manage mentorship sessions they scheduled.');
  }

  const body = req.body || {};
  const updates = {};

  if (body.status && ['Scheduled', 'Completed', 'Cancelled'].includes(body.status)) {
    updates.status = body.status;
  }
  if (typeof body.program_name === 'string' && body.program_name.trim().length >= 2) {
    updates.programName = body.program_name.trim();
  }
  if (typeof body.title === 'string' && body.title.trim().length >= 2) {
    updates.title = body.title.trim();
  }
  if (typeof body.goal === 'string' && body.goal.trim().length >= 3) {
    updates.goal = body.goal.trim();
  }
  if (body.notes !== undefined) {
    updates.notes = body.notes ? String(body.notes).trim() : null;
  }
  if (body.venue !== undefined && session.deliveryMode !== 'online') {
    updates.venue = body.venue ? String(body.venue).trim() : null;
  }
  const nowWithGrace = Date.now() - 60_000;
  if (body.scheduled_at !== undefined) {
    const nextScheduled = body.scheduled_at ? new Date(body.scheduled_at) : null;
    if (body.scheduled_at && Number.isNaN(nextScheduled.valueOf())) {
      return fail(res, 422, 'Invalid session date and time.');
    }
    const prevTime = session.scheduledAt ? new Date(session.scheduledAt).getTime() : null;
    if (nextScheduled && nextScheduled.getTime() !== prevTime && nextScheduled.getTime() < nowWithGrace) {
      return fail(res, 422, 'Cannot reschedule to a past date and time. Please select a future slot.');
    }
    updates.scheduledAt = nextScheduled;
  }
  if (body.has_assignment !== undefined) {
    updates.hasAssignment = Boolean(body.has_assignment);
  }
  if (body.assignment_title !== undefined) {
    updates.assignmentTitle = body.assignment_title ? String(body.assignment_title).trim() : null;
  }
  if (body.assignment_instructions !== undefined) {
    updates.assignmentInstructions = body.assignment_instructions ? String(body.assignment_instructions).trim() : null;
  }
  if (body.assignment_due_date !== undefined) {
    const nextDue = body.assignment_due_date ? new Date(body.assignment_due_date) : null;
    if (body.assignment_due_date && Number.isNaN(nextDue.valueOf())) {
      return fail(res, 422, 'Invalid assignment due date.');
    }
    const prevDue = session.assignmentDueDate ? new Date(session.assignmentDueDate).getTime() : null;
    if (nextDue && nextDue.getTime() !== prevDue && nextDue.getTime() < nowWithGrace) {
      return fail(res, 422, 'Assignment due date cannot be in the past.');
    }
    updates.assignmentDueDate = nextDue;
  }
  if (body.assignment_grading_optional !== undefined) {
    updates.assignmentGradingOptional = Boolean(body.assignment_grading_optional);
  }
  if (body.assignment_max_score !== undefined) {
    updates.assignmentMaxScore = body.assignment_max_score ? Number(body.assignment_max_score) : 100;
  }

  await session.update(updates);

  // Sync changes with linked Live Classroom if present
  if (session.deliveryMode === 'online' && session.liveSessionId) {
    const linkedLive = await LiveSession.findByPk(session.liveSessionId, {
      include: [{ model: LiveSessionParticipant, as: 'participants', required: false }]
    });
    if (linkedLive) {
      const liveUpdates = {};
      if (updates.title) liveUpdates.title = updates.title;
      if (updates.goal) liveUpdates.topic = updates.goal;
      if (updates.scheduledAt !== undefined) liveUpdates.scheduledAt = updates.scheduledAt;

      if ((updates.status === 'Completed' || updates.status === 'Cancelled') && linkedLive.status !== 'ENDED') {
        liveUpdates.status = 'ENDED';
        liveUpdates.endedAt = new Date();
        await LiveSessionParticipant.update(
          { status: 'LEFT', leftAt: new Date() },
          { where: { sessionId: linkedLive.id, status: 'JOINED' } }
        );
        const io = getLiveIO();
        if (io) {
          io.to(`room:live-session:${linkedLive.id}`).emit('live:session-ended', { sessionId: linkedLive.id });
          (linkedLive.participants || []).forEach((p) => {
            io.to(`user:${p.scholarId}`).emit('live:session-ended', { sessionId: linkedLive.id });
          });
        }
        clearLiveRoom(linkedLive.id);
      }
      if (Object.keys(liveUpdates).length) {
        await linkedLive.update(liveUpdates);
      }
    }
  }

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.json(serialized);
}));

// 3b. Launch or Join Integrated Live Room for an Online Mentorship Session
router.post('/:sessionId/launch-live', asyncRoute(async (req, res) => {
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Mentorship session not found.');
  if (session.deliveryMode !== 'online') {
    return fail(res, 400, 'Live Classroom is only available for online mentorship sessions.');
  }

  const staffCaller = isStaff(req.user);
  if (req.user.role === 'mentor' && !canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only launch mentorship sessions they scheduled.');
  }
  if (!staffCaller) {
    const scholarIds = safeParseJsonArray(session.scholarIdsJson);
    const cohortIds = safeParseJsonArray(session.cohortIdsJson).map(Number);
    const account = await User.findByPk(req.user.id, { attributes: ['id', 'cohortId'] });
    const allowed =
      scholarIds.includes(req.user.id) ||
      (account?.cohortId && cohortIds.includes(Number(account.cohortId)));
    if (!allowed) return fail(res, 403, 'You are not invited to this online mentorship session.');
  }

  const liveSession = await ensureLinkedLiveSession(session, session.createdById || req.user.id);
  if (!liveSession) {
    return fail(res, 500, 'Could not initialize the live classroom room.');
  }

  // Ensure scholar caller is registered as a participant if invited via cohort
  if (!staffCaller) {
    const existingParticipant = (liveSession.participants || []).find((p) => p.scholarId === req.user.id);
    if (!existingParticipant) {
      await LiveSessionParticipant.create({
        sessionId: liveSession.id,
        scholarId: req.user.id,
        status: 'INVITED'
      }).catch(() => null);
    }
  }

  // If staff launches an UPCOMING live room, transition it to LIVE immediately and alert scholars
  if (staffCaller && liveSession.status === 'UPCOMING') {
    await liveSession.update({ status: 'LIVE', startedAt: new Date() });
    await LiveSessionParticipant.update(
      { status: 'INVITED', leftAt: null },
      { where: { sessionId: liveSession.id, status: 'LEFT' } }
    );

    const io = getLiveIO();
    const participants = await LiveSessionParticipant.findAll({
      where: { sessionId: liveSession.id, status: { [Op.ne]: 'REMOVED' } }
    });

    if (io) {
      io.to(`room:live-session:${liveSession.id}`).emit('live:session-status-changed', {
        sessionId: liveSession.id,
        status: 'LIVE',
        startedAt: liveSession.startedAt
      });
    }

    await Promise.all(
      participants.map(async (p) => {
        const isMentorRoom = req.user.role === 'mentor';
        const notif = await Notification.create({
          userId: p.scholarId,
          title: `${isMentorRoom ? 'Live Mentorship Started' : 'Live Course Started'}: ${session.title}`,
          message: `${req.user.name || session.mentorName} started the online ${isMentorRoom ? 'mentorship' : 'course'} live room. Join now!`,
          link: `#/live/${liveSession.id}`,
          type: 'live_session'
        }).catch(() => null);

        if (io) {
          io.to(`user:${p.scholarId}`).emit('live:session-started', {
            sessionId: liveSession.id,
            mentorshipSessionId: session.id,
            title: session.title,
            topic: session.goal || '',
            hostName: req.user.name || session.mentorName,
            type: liveSession.type
          });
          if (notif) {
            io.to(`user:${p.scholarId}`).emit('notification:new', {
              id: notif.id,
              title: notif.title,
              message: notif.message,
              link: notif.link,
              type: 'live_session',
              sessionId: liveSession.id
            });
          }
        }
      })
    );

    // Send "Live Class Started — Join Now" email asynchronously so room launch stays instant
    dispatchLiveClassStartedEmail(session, liveSession.id, req.user.name || session.mentorName).catch((err) => {
      console.error('Live class started email dispatch failed:', err.message);
    });
  }

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.json({
    liveSessionId: liveSession.id,
    status: liveSession.status,
    session: serialized
  });
}));

// 4. Delete Mentorship Session
router.delete('/:sessionId', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId, {
    include: [
      { model: MentorshipMaterial, as: 'materials' },
      { model: MentorshipSubmission, as: 'submissions' }
    ]
  });
  if (!session) return fail(res, 404, 'Mentorship session not found.');
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only delete mentorship sessions they scheduled.');
  }

  const keysToDelete = [
    ...(session.materials || []).map((m) => m.storageKey),
    ...(session.submissions || []).map((s) => s.storageKey)
  ].filter(Boolean);

  const linkedLiveId = session.liveSessionId;
  await session.destroy();
  if (linkedLiveId) {
    clearLiveRoom(linkedLiveId);
    await LiveSession.destroy({ where: { id: linkedLiveId } }).catch(() => {});
  }
  await Promise.all(
    keysToDelete.map((key) => fs.unlink(path.join(uploadDir, path.basename(key))).catch(() => {}))
  );
  res.json({ success: true });
}));

// 5. Upload Reference Material or Assignment Prompt File
router.post('/:sessionId/materials', upload.single('file'), asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Session not found.');
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only upload materials to mentorship sessions they scheduled.');
  }
  if (!req.file) return fail(res, 400, 'Please select a file to upload.');

  const category = req.body?.category === 'assignment_brief' ? 'assignment_brief' : 'reference';
  const saved = await saveUploadedFile(req.file);

  const material = await MentorshipMaterial.create({
    sessionId: session.id,
    uploadedById: req.user.id,
    category,
    ...saved
  });

  if (category === 'assignment_brief' && !session.hasAssignment) {
    await session.update({
      hasAssignment: true,
      assignmentTitle: session.assignmentTitle || `${session.programName} Assignment`
    });
  }

  res.status(201).json({
    id: material.id,
    category: material.category,
    file_name: material.fileName,
    content_type: material.contentType,
    file_size: material.fileSize,
    created_at: material.createdAt
  });
}));

// 6. Delete Uploaded Material
router.delete('/:sessionId/materials/:materialId', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const material = await MentorshipMaterial.findOne({
    where: { id: req.params.materialId, sessionId: req.params.sessionId },
    include: [{ model: MentorshipSession, as: 'session', required: false }]
  });
  if (!material) return fail(res, 404, 'Material not found.');
  if (material.session && !canMentorManageSession(req.user, material.session)) {
    return fail(res, 403, 'Mentors can only delete materials from mentorship sessions they scheduled.');
  }
  const storageKey = material.storageKey;
  await material.destroy();
  await fs.unlink(path.join(uploadDir, path.basename(storageKey))).catch(() => {});
  res.json({ success: true });
}));

// 7. Download / View Material
router.get('/materials/:materialId/download', asyncRoute(async (req, res) => {
  const material = await MentorshipMaterial.findByPk(req.params.materialId, {
    include: [{ model: MentorshipSession, as: 'session' }]
  });
  if (!material || !material.session) return fail(res, 404, 'Material not found.');

  if (req.user.role === 'mentor' && !canMentorManageSession(req.user, material.session)) {
    return fail(res, 403, 'Access denied.');
  }
  if (!isStaff(req.user)) {
    const scholarIds = safeParseJsonArray(material.session.scholarIdsJson);
    const cohortIds = safeParseJsonArray(material.session.cohortIdsJson).map(Number);
    const account = await User.findByPk(req.user.id, { attributes: ['id', 'cohortId'] });
    const allowed = scholarIds.includes(req.user.id) || (account?.cohortId && cohortIds.includes(Number(account.cohortId)));
    if (!allowed) return fail(res, 403, 'Access denied.');
  }

  const location = path.join(uploadDir, path.basename(material.storageKey));
  try {
    await fs.access(location);
  } catch {
    return fail(res, 404, 'Uploaded file could not be found on the server.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.format === 'base64') {
    const buffer = await fs.readFile(location);
    return res.json({
      fileName: material.fileName,
      contentType: material.contentType || 'application/octet-stream',
      data: buffer.toString('base64')
    });
  }
  const isInline = req.query.inline === '1' || req.query.inline === 'true';
  if (isInline) {
    res.setHeader('Content-Type', material.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${String(material.fileName).replace(/"/g, '')}"`);
    return res.sendFile(location);
  }
  return res.download(location, material.fileName);
}));

// 8. Save Attendance Records for a Session (Bulk)
router.put('/:sessionId/attendance', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Session not found.');
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only save attendance for mentorship sessions they scheduled.');
  }

  const records = req.body?.records;
  if (!Array.isArray(records) || records.length === 0) {
    return fail(res, 422, 'Provide attendance records to save.');
  }

  const validStatuses = new Set(['present', 'late', 'absent', 'excused']);

  for (const item of records) {
    const scholarId = item?.scholar_id;
    const status = validStatuses.has(item?.status) ? item.status : 'present';
    const notes = item?.notes ? String(item.notes).slice(0, 300) : null;
    if (!scholarId) continue;

    const existing = await MentorshipAttendance.findOne({
      where: { sessionId: session.id, scholarId }
    });
    if (existing) {
      await existing.update({ status, notes, markedById: req.user.id });
    } else {
      await MentorshipAttendance.create({
        sessionId: session.id,
        scholarId,
        status,
        notes,
        markedById: req.user.id
      });
    }
  }

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.json(serialized);
}));

// 9. Scholar Assignment Submission (Upload file and/or notes)
router.post('/:sessionId/submissions', upload.single('file'), asyncRoute(async (req, res) => {
  if (req.user.role !== 'scholar') {
    return fail(res, 403, 'Only scholars can submit mentorship assignments.');
  }
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Mentorship session not found.');
  if (!session.hasAssignment) return fail(res, 400, 'This mentorship session does not have an assignment.');

  const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim() : '';
  if (!req.file && !notes) {
    return fail(res, 422, 'Please upload a file or write your assignment response.');
  }

  let fileMeta = {};
  if (req.file) {
    fileMeta = await saveUploadedFile(req.file);
  }

  let submission = await MentorshipSubmission.findOne({
    where: { sessionId: session.id, scholarId: req.user.id }
  });

  if (submission) {
    const oldKey = fileMeta.storageKey ? submission.storageKey : null;
    await submission.update({
      ...fileMeta,
      notes: notes || submission.notes,
      status: 'submitted',
      submittedAt: new Date()
    });
    if (oldKey) {
      await fs.unlink(path.join(uploadDir, path.basename(oldKey))).catch(() => {});
    }
  } else {
    submission = await MentorshipSubmission.create({
      sessionId: session.id,
      scholarId: req.user.id,
      ...fileMeta,
      notes: notes || null,
      status: 'submitted',
      submittedAt: new Date()
    });
  }

  // Notify session creator
  if (session.createdById) {
    const creator = await User.findByPk(session.createdById, { attributes: ['id', 'role'] });
    const isMentorSession = creator?.role === 'mentor';
    await Notification.create({
      userId: session.createdById,
      title: isMentorSession ? 'Mentorship Assignment Submitted' : 'Course Assignment Submitted',
      message: `${req.user.name} submitted work for "${session.assignmentTitle || session.title}".`,
      type: 'mentorship',
      link: isMentorSession ? '#/mentorship' : '#/courses'
    });
  }

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.status(201).json(serialized);
}));

// 10. Download Scholar Assignment Submission File
router.get('/submissions/:submissionId/download', asyncRoute(async (req, res) => {
  const submission = await MentorshipSubmission.findByPk(req.params.submissionId, {
    include: [{ model: MentorshipSession, as: 'session', required: false }]
  });
  if (!submission || !submission.storageKey) return fail(res, 404, 'Submission file not found.');
  if (req.user.role === 'mentor' && submission.session && !canMentorManageSession(req.user, submission.session)) {
    return fail(res, 403, 'Access denied.');
  }
  if (!isStaff(req.user) && submission.scholarId !== req.user.id) {
    return fail(res, 403, 'Access denied.');
  }
  const location = path.join(uploadDir, path.basename(submission.storageKey));
  try {
    await fs.access(location);
  } catch {
    return fail(res, 404, 'Submitted file could not be found on the server.');
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (req.query.format === 'base64') {
    const buffer = await fs.readFile(location);
    return res.json({
      fileName: submission.fileName,
      contentType: submission.contentType || 'application/octet-stream',
      data: buffer.toString('base64')
    });
  }
  const isInline = req.query.inline === '1' || req.query.inline === 'true';
  if (isInline) {
    res.setHeader('Content-Type', submission.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${String(submission.fileName).replace(/"/g, '')}"`);
    return res.sendFile(location);
  }
  return res.download(location, submission.fileName);
}));

// 11. Teacher Feedback & Optional Marking on a Scholar Submission
router.patch('/:sessionId/submissions/:submissionId/feedback', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Session not found.');
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only review submissions for mentorship sessions they scheduled.');
  }

  const submission = await MentorshipSubmission.findOne({
    where: { id: req.params.submissionId, sessionId: session.id }
  });
  if (!submission) return fail(res, 404, 'Submission not found.');

  const { feedback = '', score } = req.body || {};
  const hasScore = score !== undefined && score !== null && score !== '';
  const parsedScore = hasScore ? Number(score) : null;
  if (hasScore && (!Number.isFinite(parsedScore) || parsedScore < 0)) {
    return fail(res, 422, 'Score must be a valid non-negative number (or leave blank if marking is optional).');
  }
  if (!String(feedback || '').trim() && !hasScore) {
    return fail(res, 422, 'Please enter feedback or an optional mark.');
  }

  await submission.update({
    feedback: String(feedback || '').trim(),
    score: parsedScore,
    status: hasScore ? 'graded' : 'reviewed',
    reviewedAt: new Date(),
    reviewedById: req.user.id
  });

  const scoreSnippet = hasScore ? ` (Mark: ${parsedScore}/${session.assignmentMaxScore || 100})` : '';
  const isMentorReviewer = req.user.role === 'mentor';
  await Notification.create({
    userId: submission.scholarId,
    title: isMentorReviewer ? 'Mentorship Feedback Received' : 'Course Feedback Received',
    message: `${req.user.name} reviewed your assignment for "${session.assignmentTitle || session.title}"${scoreSnippet}.`,
    type: 'mentorship',
    link: '#/courses'
  });

  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.json(serialized);
}));

// 12. Manual Email Reminder Trigger for Online Sessions
router.post('/:sessionId/send-reminder', asyncRoute(async (req, res) => {
  if (!isStaff(req.user)) return fail(res, 403, 'Staff access is required.');
  const session = await MentorshipSession.findByPk(req.params.sessionId);
  if (!session) return fail(res, 404, 'Mentorship session not found.');
  if (session.deliveryMode !== 'online') {
    return fail(res, 400, 'Automatic email reminders are configured for online mentorship sessions.');
  }
  if (!canMentorManageSession(req.user, session)) {
    return fail(res, 403, 'Mentors can only send reminders for mentorship sessions they scheduled.');
  }
  const type = req.body?.type === 'day_before' || req.body?.type === 'exact_time' ? req.body.type : 'scheduled';
  const result = await dispatchOnlineSessionReminder(session, type);
  const reloaded = await MentorshipSession.findByPk(session.id, { include: sessionIncludes() });
  const [serialized] = await serializeSessions([reloaded], req.user);
  res.json({ session: serialized, dispatch: result });
}));

export default router;
