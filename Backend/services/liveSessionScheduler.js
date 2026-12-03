import { Op } from 'sequelize';
import { LiveSession, LiveSessionParticipant, Notification, User } from '../models.js';
import { getLiveIO } from '../sockets/liveClassroom.js';

let schedulerTimer = null;
let isChecking = false;

async function checkAndActivateScheduledSessions() {
  if (isChecking) return;
  isChecking = true;

  try {
    const now = new Date();
    const dueSessions = await LiveSession.findAll({
      where: {
        status: 'UPCOMING',
        scheduledAt: {
          [Op.ne]: null,
          [Op.lte]: now
        }
      },
      include: [
        { model: User, as: 'host', attributes: ['id', 'name', 'email'] },
        { model: LiveSessionParticipant, as: 'participants' }
      ]
    });

    const io = getLiveIO();

    for (const session of dueSessions) {
      // Atomic guard: only transition if still UPCOMING
      const [updatedCount] = await LiveSession.update(
        { status: 'LIVE', startedAt: now },
        { where: { id: session.id, status: 'UPCOMING' } }
      );
      if (updatedCount === 0) continue;

      await LiveSessionParticipant.update(
        { status: 'INVITED', leftAt: null },
        { where: { sessionId: session.id, status: 'LEFT' } }
      );

      const activeParticipants = (session.participants || []).filter((p) => p.status !== 'REMOVED');
      const notifyIds = [...new Set([...activeParticipants.map((p) => p.scholarId), session.hostId])];

      await Promise.all(
        notifyIds.map(async (uid) => {
          const isHost = uid === session.hostId;
          const notif = await Notification.create({
            userId: uid,
            title: isHost ? `Your Live Class Is Ready: ${session.title}` : `Live Class Started: ${session.title}`,
            message: isHost
              ? `Your scheduled live classroom "${session.title}" is now LIVE. Enter the room to welcome scholars.`
              : `${session.host?.name || 'Your instructor'}'s scheduled live classroom is now LIVE. Join now!`,
            link: `#/live/${session.id}`,
            type: 'live_session'
          }).catch(() => null);

          if (io) {
            io.to(`user:${uid}`).emit('live:session-started', {
              sessionId: session.id,
              title: session.title,
              topic: session.topic || '',
              hostName: session.host?.name || 'Instructor',
              type: session.type
            });
            if (notif) {
              io.to(`user:${uid}`).emit('notification:new', {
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

      if (io) {
        io.to(`room:live-session:${session.id}`).emit('live:session-status-changed', {
          sessionId: session.id,
          status: 'LIVE',
          startedAt: now
        });
      }
    }
  } catch (err) {
    console.error('Live classroom scheduler check failed:', err.message || err);
  } finally {
    isChecking = false;
  }
}

export function startLiveSessionScheduler() {
  if (schedulerTimer) return;
  schedulerTimer = setInterval(checkAndActivateScheduledSessions, 10000);
  // Run once shortly after startup
  setTimeout(checkAndActivateScheduledSessions, 3000);
}
