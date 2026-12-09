import jwt from 'jsonwebtoken';
import { Op } from 'sequelize';
import {
  LiveSession,
  LiveSessionParticipant,
  MentorshipAttendance,
  MentorshipSession,
  Notification,
  User
} from '../models.js';
import { invalidateCacheTags } from '../services/dbCache.js';
import {
  normalizeBroadcastMode,
  parseStageSpeakerIds
} from '../services/liveMediaService.js';

// In-memory active room presence: Map<sessionId, Map<socketId, ParticipantInfo>>
const activeRooms = new Map();
let ioRef = null;

export function getLiveIO() {
  return ioRef;
}

export function getLiveRoomParticipants(sessionId) {
  const room = activeRooms.get(sessionId);
  return room ? Array.from(room.values()) : [];
}

export function clearLiveRoom(sessionId) {
  activeRooms.delete(sessionId);
  invalidateCacheTags(['live-sessions', 'mentorship-sessions', 'program:dashboard'], {
    model: 'LiveSession',
    action: 'roomClear'
  });
}

export function updateRoomStageSpeaker(sessionId, userId, onStage) {
  const room = activeRooms.get(sessionId);
  if (!room) return;
  for (const info of room.values()) {
    if (info.userId === userId) {
      info.onStage = Boolean(onStage);
      if (onStage) info.isHandRaised = false;
    }
  }
}

export function isHostRole(role) {
  return ['teacher', 'mentor', 'admin'].includes(role);
}

export async function verifyLiveSessionAccess(sessionId, user) {
  if (!sessionId || !user) return { allowed: false, reason: 'Unauthorized.' };

  const session = await LiveSession.findByPk(sessionId, {
    include: [
      { model: User, as: 'host', attributes: ['id', 'name', 'email', 'role', 'avatarUrl', 'initials'] },
      {
        model: LiveSessionParticipant,
        as: 'participants',
        include: [
          { model: User, as: 'scholar', attributes: ['id', 'name', 'email', 'role', 'avatarUrl', 'initials', 'university', 'cohortId'] }
        ]
      }
    ]
  });

  if (!session) {
    return { allowed: false, status: 404, reason: 'Live classroom session not found.' };
  }

  const isHost = user.role === 'admin' || user.role === 'teacher' || session.hostId === user.id;
  if (isHost) {
    return { allowed: true, session, isHost: true, participant: null };
  }

  let participant = (session.participants || []).find((p) => p.scholarId === user.id);
  if (!participant) {
    // Check if invited via a linked MentorshipSession cohort
    const linkedMs = await MentorshipSession.findOne({ where: { liveSessionId: session.id } });
    if (linkedMs) {
      let scholarIds = [];
      let cohortIds = [];
      try { scholarIds = JSON.parse(linkedMs.scholarIdsJson || '[]'); } catch { scholarIds = []; }
      try { cohortIds = JSON.parse(linkedMs.cohortIdsJson || '[]').map(Number); } catch { cohortIds = []; }
      const allowedViaMs =
        scholarIds.includes(user.id) ||
        (user.cohortId && cohortIds.includes(Number(user.cohortId)));
      if (allowedViaMs) {
        participant = await LiveSessionParticipant.create({
          sessionId: session.id,
          scholarId: user.id,
          status: 'INVITED'
        }).catch(() => null);
      }
    }
  }
  if (!participant) {
    return { allowed: false, status: 403, reason: 'You are not invited to this live classroom.' };
  }
  if (participant.status === 'REMOVED') {
    return { allowed: false, status: 403, kicked: true, reason: 'You were removed from this live classroom.' };
  }

  return { allowed: true, session, isHost: false, participant };
}

function splitName(fullName = '') {
  const parts = String(fullName || 'Member').trim().split(/\s+/);
  return {
    firstName: parts[0] || 'Member',
    lastName: parts.slice(1).join(' ') || ''
  };
}

export function attachLiveClassroomSocket(io, jwtSecret) {
  ioRef = io;

  io.on('connection', (socket) => {
    const authUser = socket.data?.user;
    if (authUser?.id) {
      // Join personal notification & live-alert room
      socket.join(`user:${authUser.id}`);
    }

    const leaveCurrentLiveRoom = async (sessionIdOverride = null) => {
      const sessionId = sessionIdOverride || socket.data.liveSessionId;
      if (!sessionId) return;

      const roomMap = activeRooms.get(sessionId);
      const participantInfo = roomMap?.get(socket.id);

      if (roomMap) {
        roomMap.delete(socket.id);
        if (roomMap.size === 0) {
          activeRooms.delete(sessionId);
        }
      }

      socket.leave(`room:live-session:${sessionId}`);
      if (socket.data.liveSessionId === sessionId) {
        socket.data.liveSessionId = null;
      }

      if (participantInfo) {
        socket.to(`room:live-session:${sessionId}`).emit('live:user-left', {
          socketId: socket.id,
          userId: participantInfo.userId
        });

        // Mark scholar LEFT in DB if they don't have another active socket in this room
        const stillInRoom = Array.from(activeRooms.get(sessionId)?.values() || []).some(
          (p) => p.userId === participantInfo.userId
        );
        if (!participantInfo.isHost && !stillInRoom) {
          await LiveSessionParticipant.update(
            { status: 'LEFT', leftAt: new Date() },
            {
              where: {
                sessionId,
                scholarId: participantInfo.userId,
                status: 'JOINED'
              }
            }
          ).catch((err) => console.error('Failed marking live participant LEFT:', err));
        }
        invalidateCacheTags(['live-sessions', 'mentorship-sessions'], {
          model: 'LiveSessionParticipant',
          action: 'leave'
        });
      }
    };

    socket.on('live:join-room', async (payload = {}, ack) => {
      const respond = typeof ack === 'function' ? ack : () => {};
      try {
        const { sessionId, token } = payload || {};
        if (!sessionId) {
          return respond({ error: 'Session ID is required.' });
        }

        let user = socket.data?.user;
        if (!user && token) {
          try {
            const decoded = jwt.verify(token, jwtSecret);
            user = await User.findByPk(decoded.id);
            if (user) {
              socket.data.user = user;
              socket.join(`user:${user.id}`);
            }
          } catch {
            return respond({ error: 'Authentication failed.' });
          }
        }
        if (!user) {
          return respond({ error: 'Authentication required.' });
        }

        const access = await verifyLiveSessionAccess(sessionId, user);
        if (!access.allowed) {
          socket.emit('live:join-error', { error: access.reason, kicked: Boolean(access.kicked) });
          return respond({ error: access.reason, kicked: Boolean(access.kicked) });
        }

        const { session, isHost } = access;
        if (session.status === 'ENDED') {
          socket.emit('live:session-ended', { sessionId });
          return respond({ error: 'This live classroom has already ended.', ended: true });
        }

        // If host joins an UPCOMING session, auto-start it immediately
        if (isHost && session.status === 'UPCOMING') {
          await session.update({ status: 'LIVE', startedAt: new Date() });
          await LiveSessionParticipant.update(
            { status: 'INVITED', leftAt: null },
            { where: { sessionId, status: 'LEFT' } }
          );

          io.to(`room:live-session:${sessionId}`).emit('live:session-status-changed', {
            sessionId,
            status: 'LIVE',
            startedAt: session.startedAt
          });

          const invited = (session.participants || []).filter((p) => p.status !== 'REMOVED');
          await Promise.all(
            invited.map(async (p) => {
              const notif = await Notification.create({
                userId: p.scholarId,
                title: `Live Class Started: ${session.title}`,
                message: `${session.host?.name || 'Your instructor'} started the live classroom. Join now!`,
                link: `#/live/${sessionId}`,
                type: 'live_session'
              }).catch(() => null);

              io.to(`user:${p.scholarId}`).emit('live:session-started', {
                sessionId,
                title: session.title,
                topic: session.topic || '',
                hostName: session.host?.name || 'Instructor',
                type: session.type
              });
              if (notif) {
                io.to(`user:${p.scholarId}`).emit('notification:new', {
                  id: notif.id,
                  title: notif.title,
                  message: notif.message,
                  link: notif.link,
                  type: 'live_session',
                  sessionId
                });
              }
            })
          );
        }

        // If scholar joins a LIVE session, mark JOINED and sync mentorship attendance
        if (!isHost && session.status === 'LIVE') {
          await LiveSessionParticipant.update(
            {
              status: 'JOINED',
              joinedAt: access.participant?.joinedAt || new Date(),
              leftAt: null
            },
            { where: { sessionId, scholarId: user.id } }
          );

          // Automatically mark present in linked MentorshipAttendance if not yet marked
          const linkedMs = await MentorshipSession.findOne({ where: { liveSessionId: sessionId } });
          if (linkedMs) {
            await MentorshipAttendance.findOrCreate({
              where: { sessionId: linkedMs.id, scholarId: user.id },
              defaults: {
                sessionId: linkedMs.id,
                scholarId: user.id,
                status: 'present',
                notes: 'Joined Online Live Classroom',
                markedById: linkedMs.createdById || session.hostId
              }
            }).catch(() => {});
          }
        }

        // Leave any previous live room this socket was in
        if (socket.data.liveSessionId && socket.data.liveSessionId !== sessionId) {
          await leaveCurrentLiveRoom(socket.data.liveSessionId);
        }

        if (!activeRooms.has(sessionId)) {
          activeRooms.set(sessionId, new Map());
        }
        const roomMap = activeRooms.get(sessionId);

        // Deduplicate stale sockets for the same userId (e.g., page refresh)
        for (const [existingSocketId, info] of roomMap.entries()) {
          if (info.userId === user.id && existingSocketId !== socket.id) {
            roomMap.delete(existingSocketId);
            socket.to(`room:live-session:${sessionId}`).emit('live:user-left', {
              socketId: existingSocketId,
              userId: user.id
            });
          }
        }

        const existingPeers = Array.from(roomMap.values()).filter((p) => p.socketId !== socket.id);
        const stageSpeakerIds = parseStageSpeakerIds(session.stageSpeakerIdsJson);
        const broadcastMode = normalizeBroadcastMode(session.broadcastMode);
        const onStage = isHost || broadcastMode === 'INTERACTIVE' || stageSpeakerIds.includes(user.id);
        const { firstName, lastName } = splitName(user.name);
        const participantInfo = {
          socketId: socket.id,
          userId: user.id,
          name: user.name,
          firstName,
          lastName,
          email: user.email,
          avatarUrl: user.avatarUrl || null,
          initials: user.initials || user.name?.slice(0, 2).toUpperCase() || 'U',
          role: user.role,
          isHost,
          onStage,
          isAudioMuted: Boolean(payload.isAudioMuted),
          isVideoOff: Boolean(payload.isVideoOff),
          isScreenSharing: false,
          isHandRaised: false
        };

        roomMap.set(socket.id, participantInfo);
        socket.data.liveSessionId = sessionId;
        socket.join(`room:live-session:${sessionId}`);

        // Notify existing peers
        socket.to(`room:live-session:${sessionId}`).emit('live:user-joined', {
          peer: participantInfo
        });
        invalidateCacheTags(['live-sessions', 'mentorship-sessions'], {
          model: 'LiveSessionParticipant',
          action: 'join'
        });

        const joinedPayload = {
          sessionId,
          status: session.status,
          broadcastMode,
          hlsPlaybackUrl: session.hlsPlaybackUrl || null,
          stageSpeakerIds,
          self: participantInfo,
          peers: existingPeers
        };
        socket.emit('live:joined-success', joinedPayload);
        return respond({ ok: true, ...joinedPayload });
      } catch (err) {
        console.error('Error in live:join-room:', err);
        return respond({ error: 'Unable to join live classroom.' });
      }
    });

    // Direct WebRTC P2P signaling relay
    socket.on('live:signal', ({ targetSocketId, signalData, type } = {}) => {
      if (!targetSocketId || !signalData || !['offer', 'answer', 'ice-candidate'].includes(type)) return;
      const sessionId = socket.data.liveSessionId;
      const fromUser = sessionId ? activeRooms.get(sessionId)?.get(socket.id) : null;
      io.to(targetSocketId).emit('live:signal', {
        fromSocketId: socket.id,
        fromUser,
        signalData,
        type
      });
    });

    // Media state sync
    socket.on('live:media-toggle', ({ sessionId, isAudioMuted, isVideoOff, isScreenSharing } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      if (!targetSessionId) return;
      const entry = activeRooms.get(targetSessionId)?.get(socket.id);
      if (!entry) return;

      if (typeof isAudioMuted === 'boolean') entry.isAudioMuted = isAudioMuted;
      if (typeof isVideoOff === 'boolean') entry.isVideoOff = isVideoOff;
      if (typeof isScreenSharing === 'boolean') entry.isScreenSharing = isScreenSharing;

      socket.to(`room:live-session:${targetSessionId}`).emit('live:peer-media-toggled', {
        socketId: socket.id,
        userId: entry.userId,
        isAudioMuted: entry.isAudioMuted,
        isVideoOff: entry.isVideoOff,
        isScreenSharing: entry.isScreenSharing
      });
    });

    // Ephemeral in-room chat
    socket.on('live:chat-message', ({ sessionId, message } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      const text = typeof message === 'string' ? message.trim() : '';
      if (!targetSessionId || !text || text.length > 2000) return;
      const entry = activeRooms.get(targetSessionId)?.get(socket.id);
      if (!entry) return;

      socket.to(`room:live-session:${targetSessionId}`).emit('live:chat-message-received', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        senderId: entry.userId,
        senderName: entry.name,
        isHost: entry.isHost,
        message: text,
        timestamp: new Date().toISOString()
      });
    });

    // Floating emoji reactions
    socket.on('live:reaction', ({ sessionId, reaction } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      if (!targetSessionId || typeof reaction !== 'string' || reaction.length > 16) return;
      const entry = activeRooms.get(targetSessionId)?.get(socket.id);
      if (!entry) return;

      socket.to(`room:live-session:${targetSessionId}`).emit('live:reaction-received', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        senderId: entry.userId,
        senderName: entry.name,
        reaction
      });
    });

    // Persistent hand-raise state (strictly enforces host role when lowering another user's hand)
    socket.on('live:hand-toggle', ({ sessionId, isHandRaised, targetUserId } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      if (!targetSessionId || typeof isHandRaised !== 'boolean') return;
      const roomMap = activeRooms.get(targetSessionId);
      const sender = roomMap?.get(socket.id);
      if (!sender) return;

      let targetEntry = sender;
      if (targetUserId && targetUserId !== sender.userId) {
        if (!sender.isHost) return; // Security fix: only hosts may lower another user's hand
        targetEntry = Array.from(roomMap.values()).find((p) => p.userId === targetUserId);
        if (!targetEntry) return;
      }

      targetEntry.isHandRaised = isHandRaised;
      io.to(`room:live-session:${targetSessionId}`).emit('live:hand-toggled', {
        socketId: targetEntry.socketId,
        userId: targetEntry.userId,
        isHandRaised: targetEntry.isHandRaised
      });
    });

    // Socket fallback for ending session
    socket.on('live:end-session', async ({ sessionId } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      if (!targetSessionId) return;
      const user = socket.data?.user;
      if (!user) return;
      const session = await LiveSession.findByPk(targetSessionId, {
        include: [{ model: LiveSessionParticipant, as: 'participants' }]
      });
      if (!session || (user.role !== 'admin' && session.hostId !== user.id)) return;

      const now = new Date();
      await session.update({ status: 'ENDED', endedAt: now });
      await LiveSessionParticipant.update(
        { status: 'LEFT', leftAt: now },
        { where: { sessionId: targetSessionId, status: 'JOINED' } }
      );
      clearLiveRoom(targetSessionId);

      io.to(`room:live-session:${targetSessionId}`).emit('live:session-ended', { sessionId: targetSessionId });
      (session.participants || []).forEach((p) => {
        io.to(`user:${p.scholarId}`).emit('live:session-ended', { sessionId: targetSessionId });
      });
    });

    // Socket fallback for kicking a participant
    socket.on('live:kick-participant', async ({ sessionId, scholarId } = {}) => {
      const targetSessionId = sessionId || socket.data.liveSessionId;
      if (!targetSessionId || !scholarId) return;
      const user = socket.data?.user;
      if (!user) return;
      const session = await LiveSession.findByPk(targetSessionId);
      if (!session || (user.role !== 'admin' && session.hostId !== user.id)) return;

      await LiveSessionParticipant.update(
        { status: 'REMOVED', leftAt: new Date() },
        { where: { sessionId: targetSessionId, scholarId } }
      );

      const roomMap = activeRooms.get(targetSessionId);
      if (roomMap) {
        for (const [sid, info] of roomMap.entries()) {
          if (info.userId === scholarId) {
            roomMap.delete(sid);
          }
        }
      }

      io.to(`user:${scholarId}`).emit('live:kicked', { sessionId: targetSessionId });
      io.to(`room:live-session:${targetSessionId}`).emit('live:participant-removed', {
        sessionId: targetSessionId,
        userId: scholarId
      });
    });

    socket.on('live:leave-room', async ({ sessionId } = {}) => {
      await leaveCurrentLiveRoom(sessionId);
    });

    socket.on('disconnect', async () => {
      await leaveCurrentLiveRoom();
    });
  });
}
