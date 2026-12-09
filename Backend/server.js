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

dotenv.config();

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
  MentorshipSession,
  LiveSession,
  ChatChannelSetting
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
import { attachChatSocket } from './sockets/chatSocket.js';
import { READ_ONLY_ANNOUNCEMENTS_CHANNEL } from './utils/chatHelpers.js';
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
import chatRoutes from './routes/chat.js';

const JWT_SECRET = process.env.JWT_SECRET || 'generation_rise_super_secret_key_2026';
const PORT = process.env.PORT || 5000;

// Setup directories
const uploadsDir = './uploads';
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}
const chatUploadsDir = path.join(uploadsDir, 'chat');
if (!fs.existsSync(chatUploadsDir)) {
  fs.mkdirSync(chatUploadsDir, { recursive: true });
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
app.use('/api/chat', chatRoutes);

// Attach Socket.IO realtime handlers (Live Classroom + Upgraded Chat)
attachLiveClassroomSocket(io, JWT_SECRET);
attachChatSocket(io);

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
      if (!userTable.lastSeenAt) {
        await qi.addColumn(userTableName, 'lastSeenAt', { type: User.rawAttributes.lastSeenAt.type, allowNull: true });
      }
      if (!userTable.chatPrivacyJson) {
        await qi.addColumn(userTableName, 'chatPrivacyJson', { type: User.rawAttributes.chatPrivacyJson.type, allowNull: true });
      }

      if (existingTables.has('messages')) {
        const msgTableName = Message.getTableName();
        const msgTable = await qi.describeTable(msgTableName);
        const messageAdditions = [
          'clientMessageId',
          'messageType',
          'replyToId',
          'replySnapshotJson',
          'attachmentsJson',
          'linkPreviewJson',
          'reactionsJson',
          'editedAt',
          'deletedForAll',
          'deletedByModerator',
          'moderatorReason',
          'deletedForUserIdsJson',
          'forwarded',
          'starredByUserIdsJson',
          'pinnedAt',
          'pinnedById',
          'deliveredToJson',
          'readByJson'
        ];
        for (const attr of messageAdditions) {
          if (!msgTable[attr] && Message.rawAttributes[attr]) {
            const spec = Message.rawAttributes[attr];
            await qi.addColumn(msgTableName, attr, {
              type: spec.type,
              allowNull: spec.allowNull !== false,
              ...(spec.defaultValue !== undefined ? { defaultValue: spec.defaultValue } : {})
            });
          }
        }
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

      if (existingTables.has('live_sessions')) {
        const lsTableName = LiveSession.getTableName();
        const lsTable = await qi.describeTable(lsTableName);
        const liveSessionAdditions = [
          { column: 'broadcast_mode', attr: 'broadcastMode' },
          { column: 'hls_playback_url', attr: 'hlsPlaybackUrl' },
          { column: 'hls_egress_id', attr: 'hlsEgressId' },
          { column: 'stage_speaker_ids_json', attr: 'stageSpeakerIdsJson' }
        ];
        for (const { column, attr } of liveSessionAdditions) {
          if (!lsTable[column] && LiveSession.rawAttributes[attr]) {
            const spec = LiveSession.rawAttributes[attr];
            await qi.addColumn(lsTableName, column, {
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
      await ChatChannelSetting.findOrCreate({
        where: { channelId: READ_ONLY_ANNOUNCEMENTS_CHANNEL },
        defaults: {
          channelId: READ_ONLY_ANNOUNCEMENTS_CHANNEL,
          readOnly: true,
          slowModeSeconds: 0,
          description: 'Official Generation Rise Foundation announcements. Only administrators can post.'
        }
      }).catch(() => {});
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
