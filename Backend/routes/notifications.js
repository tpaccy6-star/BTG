import express from 'express';
import { Notification, LiveSession } from '../models.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Tracks users who already received initial welcome notices or dismissed notifications
// so polling doesn't resurrect welcome items after the user clears their inbox.
const seededOrClearedUsers = new Set();

// 1. Get user notifications (auto-seeds personalized notifications once if brand new)
router.get('/', authenticateToken, async (req, res) => {
  try {
    let notifications = await Notification.findAll({
      where: { userId: req.user.id },
      order: [['createdAt', 'DESC']]
    });

    const skipSeed = req.query.seed === '0' || seededOrClearedUsers.has(req.user.id);

    if (notifications.length === 0 && !skipSeed) {
      seededOrClearedUsers.add(req.user.id);
      const initialItems = [
        {
          userId: req.user.id,
          title: 'Welcome to Rise Her',
          message: 'Your workspace has been successfully activated under Generation Rise Foundation.',
          type: 'system',
          isRead: false
        },
        {
          userId: req.user.id,
          title: 'Account Security Notice',
          message: 'If you are using the initial temporary password (password123), please change it in My Profile.',
          type: 'system',
          link: '#/profile',
          isRead: false
        }
      ];

      if (req.user.role === 'mentor') {
        initialItems.unshift({
          userId: req.user.id,
          title: 'Mentorship Workspace Ready',
          message: 'You can now coordinate with your assigned scholars and staff via Messages.',
          type: 'message',
          link: '#/chat',
          isRead: false
        });
      } else if (req.user.role === 'teacher') {
        initialItems.unshift({
          userId: req.user.id,
          title: 'Teacher Global Hub Ready',
          message: 'Your cohort assignments, mentorship sessions, and partner school reports are live in the Global Hub.',
          type: 'announcement',
          link: '#/dashboard',
          isRead: false
        });
      }

      await Notification.bulkCreate(initialItems);
      notifications = await Notification.findAll({
        where: { userId: req.user.id },
        order: [['createdAt', 'DESC']]
      });
    } else if (notifications.length > 0) {
      seededOrClearedUsers.add(req.user.id);
    }

    if (req.user.role !== 'admin') {
      notifications = notifications.filter((n) => {
        // Teachers are allowed to see their own personal allowance notifications
        if (req.user.role === 'teacher' && n.type === 'allowance') return true;
        return (
          n.type !== 'support' &&
          !n.title?.toLowerCase().includes('support') &&
          !n.title?.toLowerCase().includes('assistance') &&
          !n.link?.includes('assistance')
        );
      });
    }

    // Enrich live_session notifications with real-time LiveSession status (LIVE / UPCOMING / ENDED)
    const liveSessionIdPattern = /#\/live\/([^/?#]+)/i;
    const sessionIds = new Set();
    const serialized = notifications.map((n) => (typeof n.toJSON === 'function' ? n.toJSON() : { ...n }));

    serialized.forEach((n) => {
      const match = String(n.link || '').match(liveSessionIdPattern);
      if (match?.[1]) {
        sessionIds.add(match[1]);
      }
    });

    if (sessionIds.size > 0) {
      const liveRows = await LiveSession.findAll({
        where: { id: Array.from(sessionIds) },
        attributes: ['id', 'status', 'scheduledAt', 'startedAt', 'endedAt']
      });
      const liveMap = new Map(liveRows.map((row) => [String(row.id), row]));

      serialized.forEach((n) => {
        const match = String(n.link || '').match(liveSessionIdPattern);
        if (!match?.[1]) return;
        const sid = match[1];
        const live = liveMap.get(sid);
        n.liveSessionId = sid;
        if (live) {
          n.liveSessionStatus = live.status; // 'LIVE' | 'UPCOMING' | 'ENDED'
          n.liveScheduledAt = live.scheduledAt || null;
          n.liveStartedAt = live.startedAt || null;
          n.liveEndedAt = live.endedAt || null;
        } else {
          // Session no longer exists -> treat as ended so it never shows as live
          n.liveSessionStatus = 'ENDED';
        }
      });
    }

    res.json(serialized);
  } catch (err) {
    console.error('Failed to load notifications:', err);
    res.status(500).json({ error: 'Failed to load notifications.' });
  }
});

// 2. Mark all notifications as read
router.put('/read-all', authenticateToken, async (req, res) => {
  try {
    await Notification.update({ isRead: true }, { where: { userId: req.user.id, isRead: false } });
    res.json({ success: true, message: 'All notifications marked as read.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark all notifications as read.' });
  }
});

// 3. Mark single notification as read
router.put('/:id/read', authenticateToken, async (req, res) => {
  try {
    const notification = await Notification.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });
    if (!notification) return res.status(404).json({ error: 'Notification not found.' });
    
    notification.isRead = true;
    await notification.save();
    res.json({ success: true, notification });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification as read.' });
  }
});

// 3b. Mark single notification as unread
router.put('/:id/unread', authenticateToken, async (req, res) => {
  try {
    const notification = await Notification.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });
    if (!notification) return res.status(404).json({ error: 'Notification not found.' });

    notification.isRead = false;
    await notification.save();
    res.json({ success: true, notification });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification as unread.' });
  }
});

// 4a. Clear all read notifications
router.delete('/clear-read', authenticateToken, async (req, res) => {
  try {
    seededOrClearedUsers.add(req.user.id);
    const deletedCount = await Notification.destroy({
      where: { userId: req.user.id, isRead: true }
    });
    res.json({ success: true, deletedCount, message: 'Read notifications cleared.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to clear read notifications.' });
  }
});

// 4. Delete/Dismiss single notification
router.delete('/:id', authenticateToken, async (req, res) => {
  try {
    seededOrClearedUsers.add(req.user.id);
    const notification = await Notification.findOne({
      where: { id: req.params.id, userId: req.user.id }
    });
    if (!notification) return res.status(404).json({ error: 'Notification not found.' });

    await notification.destroy();
    res.json({ success: true, message: 'Notification dismissed.' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to dismiss notification.' });
  }
});

// 5. Create notification
router.post('/', authenticateToken, async (req, res) => {
  const { title, message, type, link, targetUserId } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'Title and message are required.' });
  }
  try {
    const notification = await Notification.create({
      userId: targetUserId || req.user.id,
      title,
      message,
      type: type || 'system',
      link: link || null,
      isRead: false
    });
    res.json({ success: true, notification });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create notification.' });
  }
});

export default router;
