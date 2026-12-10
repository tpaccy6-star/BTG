import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server } from 'socket.io';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { Op } from 'sequelize';
import dotenv from 'dotenv';

const __serverFilename = fileURLToPath(import.meta.url);
const __serverDirname = path.dirname(__serverFilename);
dotenv.config({ path: path.resolve(__serverDirname, '.env') });

import sequelize from './database.js';
import models, {
  User,
  Lesson,
  Submission,
  Message,
  Attendance,
  Announcement,
  Notification,
  Cohort,
  ProgramAcademicResult,
  ProgramAssistance,
  MentorshipSession
} from './models.js';
import {
  attachCacheSocketIO,
  dbCacheMiddleware,
  registerModelCacheHooks
} from './services/dbCache.js';
import seedDatabase from './seed.js';
import { seedAcademicTemplatesAndSample } from './utils/academicSeed.js';
import { startMentorshipReminderScheduler } from './utils/mentorshipMailer.js';
import { attachLiveClassroomSocket } from './sockets/liveClassroom.js';
import { startLiveSessionScheduler } from './services/liveSessionScheduler.js';
import { startFriendlyWeekScheduler } from './services/friendlyWeekScheduler.js';

import { authenticateToken } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import lessonRoutes from './routes/lessons.js';
import submissionRoutes from './routes/submissions.js';
import cohortRoutes from './routes/cohorts.js';
import usersRoutes from './routes/users.js';
import announcementRoutes from './routes/announcements.js';
import notificationRoutes from './routes/notifications.js';
import adminRoutes from './routes/admin.js';
import rosterRoutes from './routes/roster.js';
import programSuiteRoutes from './routes/programSuite.js';
import liveSessionRoutes from './routes/liveSessions.js';
import collaboratorReportsRoutes from './routes/collaboratorReports.js';

const JWT_SECRET = process.env.JWT_SECRET || 'generation_rise_super_secret_key_2026';
const PORT = process.env.PORT || 5000;

// Setup directories
const uploadsDir = './uploads';
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}
const backupsDir = './backups';
if (!fs.existsSync(backupsDir)) {
  fs.mkdirSync(backupsDir);
}

// Express app setup
const app = express();
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(uploadsDir));

app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    message: 'Generation Rise REST API Server',
    timestamp: new Date()
  });
});

// HTTP server and WebSocket setup
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});
const communicationStaffRoles = ['admin', 'teacher'];
const leadershipAndStaffRoles = ['admin', 'teacher', 'mentor', 'collaborator'];
const onlineSocketCounts = new Map();

io.use(async (socket, next) => {
  const headerAuth = socket.handshake.headers?.authorization;
  const headerToken = typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')
    ? headerAuth.slice(7).trim()
    : null;
  const token = socket.handshake.auth?.token || headerToken;
  if (!token) return next(new Error('Authentication required.'));

  let verified;
  try {
    verified = jwt.verify(token, JWT_SECRET);
  } catch {
    return next(new Error('Authentication failed.'));
  }

  try {
    const user = await User.findByPk(verified.id);
    if (!user) return next(new Error('Authentication failed.'));
    socket.data.user = user;
    return next();
  } catch (error) {
    console.error('Socket authentication failed:', error);
    return next(new Error('Authentication failed.'));
  }
});

// Real-time DB cache: register automatic Sequelize invalidation hooks & bind Socket.IO
registerModelCacheHooks(models);
attachCacheSocketIO(io);

// --- REST API Endpoints ---
app.use('/api', dbCacheMiddleware);
app.use('/api/auth', authRoutes);

app.use('/api/lessons', lessonRoutes);
app.use('/api', submissionRoutes);
app.use('/api', cohortRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/announcements', announcementRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/roster', rosterRoutes);
app.use('/api/program', programSuiteRoutes);
app.use('/api/live-sessions', liveSessionRoutes);
app.use('/api/collaborator-reports', collaboratorReportsRoutes);

// Attach Live Classroom Socket.IO signaling & presence handlers
attachLiveClassroomSocket(io, JWT_SECRET);

// 8. Attendance Checkpoint Route
app.post('/api/attendance/mark', authenticateToken, async (req, res) => {
  if (req.user.role === 'scholar' && req.body.scholarId !== req.user.id) {
    return res.status(403).json({ error: 'Access denied. Scholars can only log their own attendance.' });
  }

  const { scholarId, date, status } = req.body;

  if (!scholarId || !date || !status) {
    return res.status(400).json({ error: 'Scholar ID, date, and status are required.' });
  }

  try {
    let attendance = await Attendance.findOne({ where: { scholarId, date } });
    if (attendance) {
      attendance.status = status;
      attendance.verifiedBy = req.user.name;
      await attendance.save();
    } else {
      attendance = await Attendance.create({
        scholarId,
        date,
        status,
        verifiedBy: req.user.name
      });
    }

    res.json({ success: true, attendance });
  } catch (err) {
    res.status(500).json({ error: 'Error logging attendance.' });
  }
});

const findChatContacts = async (user) => {
  const account = await User.findByPk(user.id);
  if (!account) throw new Error('Authenticated user no longer exists.');

  const where = account.role === 'teacher'
    ? {
        id: { [Op.ne]: account.id },
        role: { [Op.in]: ['scholar', 'mentor', 'collaborator', 'admin', 'ceo'] }
      }
    : account.role === 'ceo'
    ? {
        id: { [Op.ne]: account.id },
        role: { [Op.in]: leadershipAndStaffRoles }
      }
    : account.role === 'collaborator'
    ? {
        id: { [Op.ne]: account.id },
        role: { [Op.in]: [...communicationStaffRoles, 'ceo'] }
      }
    : account.role === 'mentor'
    ? { [Op.and]: [
        { id: { [Op.ne]: account.id } },
        {
          [Op.or]: [
            { role: 'scholar', assignedMentorId: account.id },
            { role: { [Op.in]: [...communicationStaffRoles, 'ceo'] } }
          ]
        }
      ] }
    : ['scholar', 'beneficiary'].includes(account.role)
      ? {
          [Op.or]: [
            ...(account.assignedMentorId ? [{ id: account.assignedMentorId, role: 'mentor' }] : []),
            { role: { [Op.in]: communicationStaffRoles } }
          ]
        }
      : { id: { [Op.ne]: account.id } };

  return User.findAll({
    where,
    attributes: ['id', 'name', 'role', 'initials', 'avatarUrl', 'university', 'cohortId'],
    order: [['name', 'ASC']]
  });
};

const canDirectMessage = (sender, recipient) => (
  sender.id !== recipient.id && (
    (sender.role === 'teacher' && ['scholar', 'beneficiary', 'mentor', 'collaborator', 'admin', 'ceo'].includes(recipient.role)) ||
    (sender.role === 'ceo' && leadershipAndStaffRoles.includes(recipient.role)) ||
    (sender.role === 'collaborator' && [...communicationStaffRoles, 'ceo'].includes(recipient.role)) ||
    (sender.role === 'mentor' && (
      (['scholar', 'beneficiary'].includes(recipient.role) && recipient.assignedMentorId === sender.id) ||
      [...communicationStaffRoles, 'ceo'].includes(recipient.role)
    )) ||
    (['scholar', 'beneficiary'].includes(sender.role) && (
      (recipient.role === 'mentor' && sender.assignedMentorId === recipient.id) ||
      communicationStaffRoles.includes(recipient.role)
    )) ||
    (sender.role !== 'teacher' && communicationStaffRoles.includes(sender.role))
  )
);

app.get('/api/chat/contacts', authenticateToken, async (req, res) => {
  try {
    res.json(await findChatContacts(req.user));
  } catch (err) {
    console.error('Error fetching chat contacts:', err);
    res.status(500).json({ error: 'Failed to fetch chat contacts.' });
  }
});

app.get('/api/chat/cohorts', authenticateToken, async (req, res) => {
  try {
    const account = await User.findByPk(req.user.id, { attributes: ['id', 'role', 'cohortId'] });
    if (!account) return res.status(404).json({ error: 'User not found.' });

    if (account.role === 'mentor' || account.role === 'collaborator' || account.role === 'ceo') {
      return res.json([]);
    }

    const where = ['scholar', 'beneficiary'].includes(account.role)
      ? (account.cohortId ? { id: account.cohortId } : { id: -1 })
      : {};

    const cohorts = await Cohort.findAll({
      where,
      include: [{
        model: User,
        as: 'scholarsList',
        where: { role: 'scholar' },
        attributes: ['id'],
        required: false
      }],
      order: [['id', 'ASC']]
    });

    res.json(cohorts.map((c) => {
      const item = c.get({ plain: true });
      return {
        id: item.id,
        channelId: `cohort-${item.id}`,
        name: item.name,
        university: item.university || '',
        memberCount: (item.scholarsList || []).length || item.scholars || 0
      };
    }));
  } catch (err) {
    console.error('Error fetching chat cohorts:', err);
    res.status(500).json({ error: 'Failed to fetch cohort channels.' });
  }
});

// 9. Chat History Route
app.get('/api/chat/history', authenticateToken, async (req, res) => {
  try {
    const account = await User.findByPk(req.user.id, { attributes: ['id', 'role', 'cohortId'] });
    const contacts = await findChatContacts(req.user);
    const contactIds = contacts.map(contact => contact.id);
    const historyConditions = contactIds.length > 0
      ? [
          { senderId: req.user.id, recipientId: { [Op.in]: contactIds } },
          { senderId: { [Op.in]: contactIds }, recipientId: req.user.id }
        ]
      : [];
    if (req.user.role !== 'mentor' && req.user.role !== 'teacher' && req.user.role !== 'collaborator' && req.user.role !== 'ceo') {
      historyConditions.push({ recipientId: 'group-all' });
    }
    if (req.user.role === 'teacher' || req.user.role === 'admin') {
      historyConditions.push({ recipientId: { [Op.like]: 'cohort-%' } });
    } else if (['scholar', 'beneficiary'].includes(req.user.role) && account?.cohortId) {
      historyConditions.push({ recipientId: `cohort-${account.cohortId}` });
    }
    if (historyConditions.length === 0) {
      return res.json([]);
    }

    const messages = await Message.findAll({
      where: { [Op.or]: historyConditions },
      order: [['timestamp', 'ASC']]
    });
    res.json(messages);
  } catch (err) {
    console.error('Error fetching chat history:', err);
    res.status(500).json({ error: 'Error fetching chat logs.' });
  }
});

// --- WebSockets Event Handlers ---
io.on('connection', (socket) => {
  console.log('Socket client connected:', socket.id);
  const user = socket.data.user;

  socket.on('joinRoom', () => {
    if (socket.data.joinedChat) return;
    socket.data.joinedChat = true;
    socket.join(user.id);
    console.log(`User ${user.id} joined room.`);

    // Join cohort group channels automatically
    if (user.role === 'teacher' || user.role === 'admin') {
      Cohort.findAll({ attributes: ['id'] }).then((cohorts) => {
        if (!socket.connected) return;
        cohorts.forEach((c) => socket.join(`cohort-${c.id}`));
      }).catch((err) => console.error('Failed joining cohort rooms:', err));
    } else if (['scholar', 'beneficiary'].includes(user.role) && user.cohortId) {
      socket.join(`cohort-${user.cohortId}`);
    }

    const connectionCount = (onlineSocketCounts.get(user.id) || 0) + 1;
    onlineSocketCounts.set(user.id, connectionCount);

    findChatContacts(user).then(contacts => {
      if (!socket.connected) return;
      socket.data.chatContactIds = contacts.map(contact => contact.id);
      socket.emit('presenceSnapshot', socket.data.chatContactIds.filter(
        contactId => onlineSocketCounts.has(contactId)
      ));
      for (const contactId of socket.data.chatContactIds) {
        io.to(contactId).emit('presenceUpdate', { userId: user.id, online: true });
      }
    }).catch(error => {
      console.error('Failed to initialize chat presence:', error);
      socket.emit('communicationError', 'Unable to load online contact status.');
    });
  });

  socket.on('typing', async (data = {}) => {
    const { recipientId, isTyping } = data || {};
    if (typeof recipientId !== 'string' || typeof isTyping !== 'boolean') return;
    if (recipientId === 'group-all' || recipientId.startsWith('cohort-')) return;
    try {
      const [sender, recipient] = await Promise.all([
        User.findByPk(user.id),
        User.findByPk(recipientId)
      ]);
      if (!sender || !recipient || !canDirectMessage(sender, recipient)) return;
      io.to(recipientId).emit('userTyping', {
        userId: sender.id,
        userName: sender.name,
        isTyping
      });
    } catch (error) {
      console.error('Failed to update typing status:', error);
    }
  });

  socket.on('sendMessage', async (data, acknowledge) => {
    const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
    const recipientId = data?.recipientId;
    const content = typeof data?.content === 'string' ? data.content.trim() : '';

    try {
      if (!content || content.length > 5000) {
        return respond({ error: 'Messages must be between 1 and 5000 characters.' });
      }
      if (typeof recipientId !== 'string' || !recipientId.trim()) {
        return respond({ error: 'Choose a valid contact.' });
      }

      const isCohortChannel = recipientId.startsWith('cohort-');

      if (recipientId === 'group-all') {
        if (user.role === 'mentor') {
          return respond({ error: 'Mentors can communicate with their assigned mentee(s) and staff only.' });
        }
        if (user.role === 'collaborator') {
          return respond({ error: 'Collaborators can communicate with program staff only.' });
        }
        if (user.role === 'ceo') {
          return respond({ error: 'CEO messaging is scoped to leadership and staff only.' });
        }
        if (user.role === 'teacher') {
          return respond({ error: 'Teachers can message cohorts, individual scholars, mentors, collaborators, or administrators only.' });
        }
      } else if (isCohortChannel) {
        if (user.role === 'mentor') {
          return respond({ error: 'Mentors can communicate with their assigned mentee(s) and staff only.' });
        }
        if (user.role === 'collaborator') {
          return respond({ error: 'Collaborators can communicate with program staff only.' });
        }
        if (user.role === 'ceo') {
          return respond({ error: 'CEO messaging is scoped to leadership and staff only.' });
        }
        const cohortId = Number(recipientId.replace('cohort-', ''));
        if (!Number.isInteger(cohortId) || cohortId < 1) {
          return respond({ error: 'Choose a valid cohort.' });
        }
        const cohort = await Cohort.findByPk(cohortId);
        if (!cohort) {
          return respond({ error: 'Cohort not found.' });
        }
        const sender = await User.findByPk(user.id, { attributes: ['id', 'role', 'cohortId'] });
        const allowed =
          sender &&
          (['teacher', 'admin'].includes(sender.role) ||
            (['scholar', 'beneficiary'].includes(sender.role) && Number(sender.cohortId) === cohortId));
        if (!allowed) {
          return respond({ error: 'You cannot message this cohort.' });
        }
        socket.join(recipientId);
      } else {
        const recipient = await User.findByPk(recipientId);
        const sender = await User.findByPk(user.id);
        const canMessage = sender && recipient && canDirectMessage(sender, recipient);
        if (!canMessage) {
          return respond({
            error: sender?.role === 'mentor'
              ? 'Mentors can communicate with their assigned mentee(s) and staff only.'
              : 'You cannot message this contact.'
          });
        }
      }

      const msg = await Message.create({
        senderId: user.id,
        senderName: user.name,
        recipientId,
        content
      });

      // Broadcast to specific recipient room (or cohort room) and sender room
      io.to(recipientId).emit('newMessage', msg);
      io.to(user.id).emit('newMessage', msg);

      // If it's a global group message
      if (recipientId === 'group-all') {
        for (const connectedSocket of io.sockets.sockets.values()) {
          if (
            connectedSocket.id !== socket.id &&
            connectedSocket.data.user.role !== 'mentor' &&
            connectedSocket.data.user.role !== 'teacher' &&
            connectedSocket.data.user.role !== 'collaborator' &&
            connectedSocket.data.user.role !== 'ceo'
          ) {
            connectedSocket.emit('newMessage', msg);
          }
        }
      }
      return respond({ success: true });
    } catch (err) {
      console.error('Error saving socket message:', err);
      return respond({ error: 'Failed to send message.' });
    }
  });

  socket.on('disconnect', () => {
    console.log('Socket client disconnected:', socket.id);
    if (!socket.data.joinedChat) return;

    const connectionCount = (onlineSocketCounts.get(user.id) || 1) - 1;
    if (connectionCount > 0) {
      onlineSocketCounts.set(user.id, connectionCount);
      return;
    }

    onlineSocketCounts.delete(user.id);
    for (const contactId of socket.data.chatContactIds || []) {
      io.to(contactId).emit('presenceUpdate', { userId: user.id, online: false });
    }
  });
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ detail: 'Each attachment must be 20 MB or smaller.' });
  }
  if (err?.status) {
    return res.status(err.status).json({ detail: err.message });
  }
  console.error('API request failed:', err);
  return res.status(500).json({ detail: 'The server could not complete the request.' });
});

// --- Serve Static Frontend Assets in Production ---
const serverDir = path.dirname(fileURLToPath(import.meta.url));
const frontendDistDir = path.resolve(serverDir, '../Frontend/dist');

function setStaticCacheHeaders(res, servedPath) {
  const normalized = servedPath.replace(/\\/g, '/');
  if (
    normalized.endsWith('/index.html') ||
    normalized.endsWith('/sw.js') ||
    normalized.endsWith('/registerSW.js') ||
    normalized.endsWith('/manifest.webmanifest')
  ) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    return;
  }
  if (normalized.includes('/assets/')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
}

app.use(express.static(frontendDistDir, { index: false, setHeaders: setStaticCacheHeaders }));

app.get('*', (req, res, next) => {
  if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
    return next();
  }
  const relativeReqPath = String(req.path || '/').replace(/^\/+/, '');
  const filePath = path.resolve(frontendDistDir, relativeReqPath);
  if (filePath.startsWith(frontendDistDir + path.sep) && fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    setStaticCacheHeaders(res, filePath);
    return res.sendFile(filePath);
  }
  const indexPath = path.join(frontendDistDir, 'index.html');
  setStaticCacheHeaders(res, indexPath);
  return res.sendFile(indexPath);
});

// Ensure unknown /api/* routes always return clean JSON instead of HTML
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'The requested service could not be found.' });
});

// Global Express JSON error handler so API requests never return raw HTML or empty error bodies
app.use((err, req, res, _next) => {
  console.error(`[API Error] ${req.method} ${req.originalUrl}:`, err?.message || err);
  if (res.headersSent) return;
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid request data. Please check your input and try again.' });
  }
  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({ error: 'The uploaded file is too large. Please choose a smaller file.' });
  }
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  return res.status(status).json({
    error: status >= 500
      ? 'Something went wrong on our end. Please try again in a moment.'
      : (err?.message || 'Unable to complete your request. Please try again.')
  });
});

// --- Server Initialization ---
const initApp = async () => {
  try {
    await sequelize.authenticate();

    // Check if database contains data, if not seed it
    const usersCount = await User.count().catch(() => 0);
    if (usersCount === 0) {
      console.log('Database empty. Seeding initial data...');
      await seedDatabase();
    } else {
      const qi = sequelize.getQueryInterface();
      const rawTables = await qi.showAllTables();
      const existingTables = new Set(
        rawTables.map((t) => String(typeof t === 'string' ? t : t.tableName || t.name || '').toLowerCase())
      );

      const userTableName = User.getTableName();
      const userTable = await qi.describeTable(userTableName);
      if (!userTable.assignedMentorId) {
        await qi.addColumn(userTableName, 'assignedMentorId', { type: User.rawAttributes.assignedMentorId.type, allowNull: true });
      }
      if (!userTable.phone) {
        await qi.addColumn(userTableName, 'phone', { type: User.rawAttributes.phone.type, allowNull: true });
      }
      if (!userTable.bio) {
        await qi.addColumn(userTableName, 'bio', { type: User.rawAttributes.bio.type, allowNull: true });
      }

      if (existingTables.has('program_academic_results')) {
        const academicTableName = ProgramAcademicResult.getTableName();
        const academicTable = await qi.describeTable(academicTableName);
        const academicAdditions = [
          { column: 'campus', attr: 'campus' },
          { column: 'combination', attr: 'combination' },
          { column: 'year_level', attr: 'yearLevel' },
          { column: 'total_credits', attr: 'totalCredits' },
          { column: 'average_score', attr: 'averageScore' },
          { column: 'overall_aggregate', attr: 'overallAggregate' },
          { column: 'verdict', attr: 'verdict' }
        ];
        for (const { column, attr } of academicAdditions) {
          if (!academicTable[column]) {
            const spec = ProgramAcademicResult.rawAttributes[attr];
            await qi.addColumn(academicTableName, column, {
              type: spec.type,
              allowNull: spec.allowNull !== false,
              ...(spec.defaultValue !== undefined ? { defaultValue: spec.defaultValue } : {})
            });
          }
        }
      }

      if (existingTables.has('mentorship_sessions')) {
        const msTableName = MentorshipSession.getTableName();
        const msTable = await qi.describeTable(msTableName);
        if (!msTable.live_session_id) {
          await qi.addColumn(msTableName, 'live_session_id', {
            type: MentorshipSession.rawAttributes.liveSessionId.type,
            allowNull: true
          });
        }
      }

      if (existingTables.has('program_assistance')) {
        const paTableName = ProgramAssistance.getTableName();
        const paTable = await qi.describeTable(paTableName);
        const paAdditions = [
          { column: 'recipient_group', attr: 'recipientGroup' },
          { column: 'created_by_id', attr: 'createdById' },
          { column: 'approved_by_id', attr: 'approvedById' },
          { column: 'approved_at', attr: 'approvedAt' },
          { column: 'approval_notes', attr: 'approvalNotes' }
        ];
        for (const { column, attr } of paAdditions) {
          if (!paTable[column]) {
            const spec = ProgramAssistance.rawAttributes[attr];
            await qi.addColumn(paTableName, column, {
              type: spec.type,
              allowNull: spec.allowNull !== false,
              ...(spec.defaultValue !== undefined ? { defaultValue: spec.defaultValue } : {})
            });
          }
        }
      }

      if (sequelize.getDialect() === 'postgres') {
        await sequelize
          .query(`ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'collaborator';`)
          .catch(() => {});
        await sequelize
          .query(`ALTER TYPE "enum_Users_role" ADD VALUE IF NOT EXISTS 'ceo';`)
          .catch(() => {});
      }

      await sequelize.sync();
      await seedAcademicTemplatesAndSample();
      // Ensure a demo school collaborator account exists for volunteering school meeting reports
      const existingCollab = await User.findOne({ where: { email: 'collaborator@generationrise.org' } });
      if (!existingCollab) {
        await User.create({
          email: 'collaborator@generationrise.org',
          passwordHash: bcrypt.hashSync('password123', 10),
          role: 'collaborator',
          name: 'Aline Mukamana',
          initials: 'AM',
          university: 'Lycee de Kigali',
          yearLevel: 'School Program Collaborator',
          phone: '+250 788 412 900'
        }).catch(() => {});
      }
      // Ensure a demo CEO executive oversight account exists
      const existingCeo = await User.findOne({ where: { email: 'ceo@generationrise.org' } });
      if (!existingCeo) {
        await User.create({
          email: 'ceo@generationrise.org',
          passwordHash: bcrypt.hashSync('password123', 10),
          role: 'ceo',
          name: 'Claudine Uwimana',
          initials: 'CU',
          university: 'Generation Rise Foundation',
          yearLevel: 'Chief Executive Officer',
          phone: '+250 788 100 001'
        }).catch(() => {});
      }
      console.log('Database schemas verified.');
    }

    const cohortTable = await sequelize.getQueryInterface().describeTable(Cohort.getTableName());
    if (!cohortTable.description) {
      await sequelize.getQueryInterface().addColumn(Cohort.getTableName(), 'description', {
        type: Cohort.rawAttributes.description.type,
        allowNull: true
      });
    }

    startMentorshipReminderScheduler();
    startLiveSessionScheduler();
    startFriendlyWeekScheduler();

    server.listen(PORT, () => {
      console.log(`Generation Rise Backend running on http://localhost:${PORT}`);
    });
  } catch (err) {
    const dnsHost = err?.parent?.hostname || err?.original?.hostname;
    if ((err?.parent?.code === 'ENOTFOUND' || err?.original?.code === 'ENOTFOUND') && dnsHost) {
      console.error(
        `Database host "${dnsHost}" could not be resolved (ENOTFOUND). Update DATABASE_URL in your deployment Environment to an active PostgreSQL instance (or remove DATABASE_URL to use SQLite).`
      );
    }
    console.error('Unable to start application server:', err);
    process.exit(1);
  }
};

initApp();
