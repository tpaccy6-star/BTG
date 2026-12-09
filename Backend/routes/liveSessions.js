import express from 'express';
import { Op } from 'sequelize';
import {
  Cohort,
  LiveSession,
  LiveSessionParticipant,
  MentorshipMaterial,
  MentorshipSession,
  Notification,
  User
} from '../models.js';
import { authenticateToken } from '../middleware/auth.js';
import { renderRiseHerEmail, sendEmailToRecipients } from '../utils/mentorshipMailer.js';
import {
  clearLiveRoom,
  getLiveIO,
  getLiveRoomParticipants,
  isHostRole,
  verifyLiveSessionAccess
} from '../sockets/liveClassroom.js';

const router = express.Router();
router.use(authenticateToken);

const STATUS_PRIORITY = { LIVE: 0, UPCOMING: 1, ENDED: 2 };

function serializeSession(session, currentUserId = null, { isHostView = true } = {}) {
  const plain = session?.get ? session.get({ plain: true }) : session;
  const allParticipants = (plain.participants || []).map((p) => ({
    id: p.id,
    scholarId: p.scholarId,
    status: p.status,
    joinedAt: p.joinedAt,
    leftAt: p.leftAt,
    name: p.scholar?.name || 'Scholar',
    email: p.scholar?.email || '',
    avatarUrl: p.scholar?.avatarUrl || null,
    initials: p.scholar?.initials || p.scholar?.name?.slice(0, 2).toUpperCase() || 'S',
    university: p.scholar?.university || null,
    cohortId: p.scholar?.cohortId || null
  }));

  const activePeers = getLiveRoomParticipants(plain.id);
  const myParticipation = currentUserId
    ? allParticipants.find((p) => p.scholarId === currentUserId) || null
    : null;

  const visibleParticipants = isHostView
    ? allParticipants
    : myParticipation
    ? [myParticipation]
    : [];

  const ms = plain.mentorshipSession || null;

  return {
    id: plain.id,
    hostId: plain.hostId,
    hostName: plain.host?.name || ms?.mentorName || 'Instructor',
    hostEmail: plain.host?.email || '',
    hostRole: plain.host?.role || 'teacher',
    hostAvatarUrl: plain.host?.avatarUrl || null,
    hostInitials: plain.host?.initials || plain.host?.name?.slice(0, 2).toUpperCase() || 'H',
    cohortId: plain.cohortId || null,
    cohortName: plain.cohort?.name || null,
    title: plain.title,
    topic: plain.topic || '',
    type: plain.type,
    status: plain.status,
    scheduledAt: plain.scheduledAt,
    startedAt: plain.startedAt,
    endedAt: plain.endedAt,
    createdAt: plain.createdAt,
    participantCount: allParticipants.filter((p) => p.status !== 'REMOVED').length,
    liveCount: activePeers.length,
    previewParticipants: isHostView ? allParticipants.filter((p) => p.status !== 'REMOVED').slice(0, 6) : [],
    participants: visibleParticipants,
    myParticipation,
    myStatus: myParticipation?.status || null,
    mentorship: ms
      ? {
          id: ms.id,
          programName: ms.programName || '',
          goal: ms.goal || '',
          notes: ms.notes || '',
          mentorName: ms.mentorName || plain.host?.name || 'Instructor',
          hasAssignment: Boolean(ms.hasAssignment),
          assignmentTitle: ms.assignmentTitle || '',
          assignmentInstructions: ms.assignmentInstructions || '',
          assignmentDueDate: ms.assignmentDueDate || null,
          materials: (ms.materials || []).map((m) => ({
            id: m.id,
            category: m.category,
            fileName: m.fileName,
            fileSize: m.fileSize
          }))
        }
      : null
  };
}

function sessionIncludes() {
  return [
    { model: User, as: 'host', attributes: ['id', 'name', 'email', 'role', 'avatarUrl', 'initials'] },
    { model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false },
    {
      model: LiveSessionParticipant,
      as: 'participants',
      include: [
        {
          model: User,
          as: 'scholar',
          attributes: ['id', 'name', 'email', 'role', 'avatarUrl', 'initials', 'university', 'cohortId']
        }
      ]
    },
    {
      model: MentorshipSession,
      as: 'mentorshipSession',
      required: false,
      include: [{ model: MentorshipMaterial, as: 'materials', required: false }]
    }
  ];
}

function sortSessions(list) {
  return [...list].sort((a, b) => {
    const pa = STATUS_PRIORITY[a.status] ?? 3;
    const pb = STATUS_PRIORITY[b.status] ?? 3;
    if (pa !== pb) return pa - pb;
    if (a.status === 'UPCOMING') {
      return new Date(a.scheduledAt || a.createdAt) - new Date(b.scheduledAt || b.createdAt);
    }
    return new Date(b.startedAt || b.createdAt) - new Date(a.startedAt || a.createdAt);
  });
}

// 1. Searchable scholars & cohorts list for inviting into a Live Classroom
router.get('/scholars', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Only teachers, mentors, and administrators can invite scholars.' });
  }

  try {
    const search = String(req.query.search || '').trim().toLowerCase();
    const cohortIdParam = req.query.cohortId ? Number(req.query.cohortId) : null;

    const where = { role: 'scholar' };
    if (req.user.role === 'mentor') {
      where.assignedMentorId = req.user.id;
    } else if (cohortIdParam && Number.isInteger(cohortIdParam)) {
      where.cohortId = cohortIdParam;
    }

    const [scholars, cohorts] = await Promise.all([
      User.findAll({
        where,
        attributes: ['id', 'name', 'email', 'university', 'yearLevel', 'avatarUrl', 'initials', 'cohortId', 'assignedMentorId'],
        include: [{ model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false }],
        order: [['name', 'ASC']]
      }),
      req.user.role === 'mentor'
        ? Promise.resolve([])
        : Cohort.findAll({ attributes: ['id', 'name'], order: [['name', 'ASC']] })
    ]);

    let list = scholars.map((s) => ({
      id: s.id,
      name: s.name,
      email: s.email,
      university: s.university || '',
      yearLevel: s.yearLevel || '',
      avatarUrl: s.avatarUrl || null,
      initials: s.initials || s.name?.slice(0, 2).toUpperCase() || 'S',
      cohortId: s.cohortId || null,
      cohortName: s.cohort?.name || null,
      isAssigned: s.assignedMentorId === req.user.id
    }));

    if (search) {
      list = list.filter(
        (s) =>
          s.name.toLowerCase().includes(search) ||
          s.email.toLowerCase().includes(search) ||
          (s.cohortName || '').toLowerCase().includes(search) ||
          (s.university || '').toLowerCase().includes(search)
      );
    }

    // Prioritize assigned scholars for mentors
    list.sort((a, b) => Number(b.isAssigned) - Number(a.isAssigned) || a.name.localeCompare(b.name));

    res.json({ scholars: list, cohorts });
  } catch (err) {
    console.error('Error listing scholars for live classroom:', err);
    res.status(500).json({ error: 'Failed to load scholars.' });
  }
});

// 2. Create / Schedule a Live Classroom session
router.post('/', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Only teachers, mentors, and administrators can create live classes.' });
  }

  try {
    const {
      title,
      topic = '',
      type = 'GROUP',
      scheduledAt = null,
      cohortId = null,
      scholarIds = []
    } = req.body || {};

    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || cleanTitle.length < 2 || cleanTitle.length > 255) {
      return res.status(422).json({ error: 'Enter a valid class title (2–255 characters).' });
    }
    const cleanType = type === 'ONE_ON_ONE' ? 'ONE_ON_ONE' : 'GROUP';

    let finalScholarIds = Array.isArray(scholarIds)
      ? [...new Set(scholarIds.filter((id) => typeof id === 'string' && id.trim()))]
      : [];

    if (!finalScholarIds.length && cohortId && req.user.role !== 'mentor') {
      const cohortMembers = await User.findAll({
        where: { cohortId: Number(cohortId), role: 'scholar' },
        attributes: ['id']
      });
      finalScholarIds = cohortMembers.map((m) => m.id);
    }

    if (!finalScholarIds.length) {
      return res.status(422).json({
        error: req.user.role === 'mentor'
          ? 'Select at least one of your assigned mentees to invite.'
          : 'Select at least one scholar (or cohort) to invite.'
      });
    }
    if (cleanType === 'ONE_ON_ONE' && finalScholarIds.length > 1) {
      return res.status(422).json({ error: 'A 1-on-1 live class can only have one invited scholar.' });
    }

    let parsedScheduledAt = null;
    if (scheduledAt) {
      const d = new Date(scheduledAt);
      if (Number.isNaN(d.valueOf())) {
        return res.status(422).json({ error: 'Enter a valid scheduled date and time.' });
      }
      if (d.getTime() < Date.now() - 60_000) {
        return res.status(422).json({ error: 'Cannot schedule a live session in the past. Please choose a future date and time.' });
      }
      parsedScheduledAt = d;
    }

    const scholarQueryWhere = {
      id: { [Op.in]: finalScholarIds },
      role: 'scholar'
    };
    if (req.user.role === 'mentor') {
      scholarQueryWhere.assignedMentorId = req.user.id;
    }

    const validScholars = await User.findAll({
      where: scholarQueryWhere,
      attributes: ['id', 'name', 'email']
    });

    if (req.user.role === 'mentor' && validScholars.length !== finalScholarIds.length) {
      return res.status(403).json({ error: 'Mentors can only invite their assigned mentee(s).' });
    }

    if (!validScholars.length) {
      return res.status(404).json({ error: 'No valid scholar accounts found for invitation.' });
    }

    const session = await LiveSession.create({
      hostId: req.user.id,
      cohortId: cohortId ? Number(cohortId) : null,
      title: cleanTitle,
      topic: String(topic || '').trim() || null,
      type: cleanType,
      status: 'UPCOMING',
      scheduledAt: parsedScheduledAt
    });

    await LiveSessionParticipant.bulkCreate(
      validScholars.map((s) => ({
        sessionId: session.id,
        scholarId: s.id,
        status: 'INVITED'
      })),
      { ignoreDuplicates: true }
    );

    const fullSession = await LiveSession.findByPk(session.id, { include: sessionIncludes() });
    const serialized = serializeSession(fullSession, req.user.id);

    // Emit live:session-created to each invited scholar's personal room & create in-app notification
    const io = getLiveIO();
    const whenText = parsedScheduledAt
      ? parsedScheduledAt.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
      : 'Starting soon';

    await Promise.all(
      validScholars.map(async (scholar) => {
        await Notification.create({
          userId: scholar.id,
          title: `Live Class Scheduled: ${cleanTitle}`,
          message: `${req.user.name} invited you to "${cleanTitle}" (${whenText}).`,
          link: `#/live/${session.id}`,
          type: 'live_session'
        }).catch(() => null);

        if (io) {
          io.to(`user:${scholar.id}`).emit('live:session-created', {
            sessionId: session.id,
            title: cleanTitle,
            topic: serialized.topic,
            hostName: req.user.name,
            scheduledAt: serialized.scheduledAt,
            type: cleanType
          });
        }
      })
    );

    // Send invite emails asynchronously (using branded Rise Her email template)
    const appOrigin = process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173';
    const roomLink = `${appOrigin.replace(/\/$/, '')}/#/live/${session.id}`;
    const isMentorInvite = req.user.role === 'mentor';
    const formatLabel = cleanType === 'ONE_ON_ONE' ? '1-on-1 Live Session' : 'Group Live Classroom';
    sendEmailToRecipients({
      recipients: validScholars,
      subject: `Rise Her Live Classroom Invitation: ${cleanTitle}`,
      text:
        `{{RECIPIENT_GREETING}}\n\n` +
        `${req.user.name} has invited you to a Rise Her Live Classroom session.\n\n` +
        `Session: ${cleanTitle}\n` +
        (serialized.topic ? `Topic: ${serialized.topic}\n` : '') +
        `Format: ${formatLabel}\n` +
        `When: ${whenText}\n` +
        `Join Link: ${roomLink}\n\n` +
        `— Rise Her · Generation Rise Foundation`,
      html: renderRiseHerEmail({
        tone: isMentorInvite ? 'mentorship' : 'course',
        preheader: `${req.user.name} invited you to "${cleanTitle}" (${whenText}).`,
        badge: isMentorInvite ? 'Online Mentorship' : 'Live Classroom',
        heading: cleanTitle,
        intro: `${req.user.name} has invited you to join a Rise Her Live Classroom session.`,
        details: [
          { label: isMentorInvite ? 'Mentor' : 'Host', value: req.user.name },
          { label: 'Format', value: formatLabel },
          { label: 'When', value: whenText }
        ],
        bodyTitle: 'Session Topic',
        body: serialized.topic || '',
        ctaLabel: 'Open Live Classroom',
        ctaUrl: roomLink,
        note: 'Click the button above when the session begins to enter the live room.'
      })
    }).catch((err) => console.error('Live classroom invite email failed:', err));

    res.status(201).json({ session: serialized });
  } catch (err) {
    console.error('Error creating live session:', err);
    res.status(500).json({ error: 'Failed to create live classroom session.' });
  }
});

// 3. List sessions for Host (Teacher / Mentor / Admin)
router.get('/host', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Host access required.' });
  }

  try {
    const where = req.user.role === 'admin' ? {} : { hostId: req.user.id };
    const sessions = await LiveSession.findAll({
      where,
      include: sessionIncludes(),
      order: [['createdAt', 'DESC']]
    });

    res.json(sortSessions(sessions.map((s) => serializeSession(s, req.user.id, { isHostView: false }))));
  } catch (err) {
    console.error('Error fetching host live sessions:', err);
    res.status(500).json({ error: 'Failed to fetch live classroom sessions.' });
  }
});

// 4. List sessions for Scholar
router.get('/scholar', async (req, res) => {
  try {
    const participations = await LiveSessionParticipant.findAll({
      where: {
        scholarId: req.user.id,
        status: { [Op.ne]: 'REMOVED' }
      },
      attributes: ['sessionId']
    });
    const sessionIds = participations.map((p) => p.sessionId);
    if (!sessionIds.length) {
      return res.json([]);
    }

    const sessions = await LiveSession.findAll({
      where: { id: { [Op.in]: sessionIds } },
      include: sessionIncludes(),
      order: [['createdAt', 'DESC']]
    });

    res.json(sortSessions(sessions.map((s) => serializeSession(s, req.user.id, { isHostView: false }))));
  } catch (err) {
    console.error('Error fetching scholar live sessions:', err);
    res.status(500).json({ error: 'Failed to fetch your live classes.' });
  }
});

// 5. Get Single Live Session (with access check)
router.get('/:id', async (req, res) => {
  try {
    const access = await verifyLiveSessionAccess(req.params.id, req.user);
    if (!access.allowed) {
      return res.status(access.status || 403).json({
        error: access.reason,
        kicked: Boolean(access.kicked)
      });
    }

    const fullSession = await LiveSession.findByPk(req.params.id, { include: sessionIncludes() });
    res.json({
      session: serializeSession(fullSession, req.user.id, { isHostView: access.isHost }),
      isHost: access.isHost
    });
  } catch (err) {
    console.error('Error fetching live session details:', err);
    res.status(500).json({ error: 'Failed to load live classroom session.' });
  }
});

// 6. Start a Live Session
router.post('/:id/start', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Host access required.' });
  }

  try {
    const session = await LiveSession.findByPk(req.params.id, { include: sessionIncludes() });
    if (!session) return res.status(404).json({ error: 'Live classroom not found.' });
    if (req.user.role !== 'admin' && req.user.role !== 'teacher' && session.hostId !== req.user.id) {
      return res.status(403).json({ error: 'Only the class host, teacher, or administrator can start this session.' });
    }
    if (session.status === 'ENDED') {
      return res.status(400).json({ error: 'This live classroom has already ended.' });
    }

    const now = new Date();
    await session.update({
      status: 'LIVE',
      startedAt: session.startedAt || now
    });
    await LiveSessionParticipant.update(
      { status: 'INVITED', leftAt: null },
      { where: { sessionId: session.id, status: 'LEFT' } }
    );

    const io = getLiveIO();
    if (io) {
      io.to(`room:live-session:${session.id}`).emit('live:session-status-changed', {
        sessionId: session.id,
        status: 'LIVE',
        startedAt: session.startedAt
      });
    }

    const invited = (session.participants || []).filter((p) => p.status !== 'REMOVED');
    await Promise.all(
      invited.map(async (p) => {
        const notif = await Notification.create({
          userId: p.scholarId,
          title: `Live Class Now On: ${session.title}`,
          message: `${session.host?.name || req.user.name} started the live classroom. Join now!`,
          link: `#/live/${session.id}`,
          type: 'live_session'
        }).catch(() => null);

        if (io) {
          io.to(`user:${p.scholarId}`).emit('live:session-started', {
            sessionId: session.id,
            title: session.title,
            topic: session.topic || '',
            hostName: session.host?.name || req.user.name,
            type: session.type
          });
          if (notif) {
            io.to(`user:${p.scholarId}`).emit('notification:new', {
              id: notif.id,
              title: notif.title,
              message: notif.message,
              link: notif.link,
              type: 'live_session',
              sessionId: session.id
            });
          }
        }
      })
    );

    const reloaded = await LiveSession.findByPk(session.id, { include: sessionIncludes() });
    res.json({ session: serializeSession(reloaded, req.user.id) });
  } catch (err) {
    console.error('Error starting live session:', err);
    res.status(500).json({ error: 'Failed to start live classroom.' });
  }
});

// 7. End a Live Session
router.post('/:id/end', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Host access required.' });
  }

  try {
    const session = await LiveSession.findByPk(req.params.id, { include: sessionIncludes() });
    if (!session) return res.status(404).json({ error: 'Live classroom not found.' });
    if (req.user.role !== 'admin' && req.user.role !== 'teacher' && session.hostId !== req.user.id) {
      return res.status(403).json({ error: 'Only the class host, teacher, or administrator can end this session.' });
    }

    const now = new Date();
    await session.update({
      status: 'ENDED',
      endedAt: session.endedAt || now
    });
    await LiveSessionParticipant.update(
      { status: 'LEFT', leftAt: now },
      { where: { sessionId: session.id, status: 'JOINED' } }
    );
    clearLiveRoom(session.id);

    const io = getLiveIO();
    if (io) {
      io.to(`room:live-session:${session.id}`).emit('live:session-ended', { sessionId: session.id });
      (session.participants || []).forEach((p) => {
        io.to(`user:${p.scholarId}`).emit('live:session-ended', { sessionId: session.id });
      });
    }

    const reloaded = await LiveSession.findByPk(session.id, { include: sessionIncludes() });
    res.json({ session: serializeSession(reloaded, req.user.id) });
  } catch (err) {
    console.error('Error ending live session:', err);
    res.status(500).json({ error: 'Failed to end live classroom.' });
  }
});

// 8. Remove / Kick a Participant
router.post('/:id/remove-participant', async (req, res) => {
  if (!isHostRole(req.user.role)) {
    return res.status(403).json({ error: 'Host access required.' });
  }

  try {
    const { scholarId } = req.body || {};
    if (!scholarId) return res.status(422).json({ error: 'scholarId is required.' });

    const session = await LiveSession.findByPk(req.params.id);
    if (!session) return res.status(404).json({ error: 'Live classroom not found.' });
    if (req.user.role !== 'admin' && req.user.role !== 'teacher' && session.hostId !== req.user.id) {
      return res.status(403).json({ error: 'Only the class host, teacher, or administrator can remove participants.' });
    }

    await LiveSessionParticipant.update(
      { status: 'REMOVED', leftAt: new Date() },
      { where: { sessionId: session.id, scholarId } }
    );

    const io = getLiveIO();
    if (io) {
      io.to(`user:${scholarId}`).emit('live:kicked', { sessionId: session.id });
      io.to(`room:live-session:${session.id}`).emit('live:participant-removed', {
        sessionId: session.id,
        userId: scholarId
      });
    }

    res.json({ success: true });
  } catch (err) {
    console.error('Error removing participant from live session:', err);
    res.status(500).json({ error: 'Failed to remove participant.' });
  }
});

export default router;
