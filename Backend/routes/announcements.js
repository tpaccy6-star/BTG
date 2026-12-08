import express from 'express';
import { Op } from 'sequelize';
import { Announcement, Cohort, User, Notification } from '../models.js';
import { authenticateToken } from '../middleware/auth.js';
import { sendClassAnnouncementEmail } from '../utils/mentorshipMailer.js';

const router = express.Router();

// 12. Announcements Route
router.get('/', authenticateToken, async (req, res) => {
  try {
    const whereClause = {};
    if (!['admin', 'teacher', 'ceo'].includes(req.user.role)) {
      whereClause[Op.and] = [
        {
          [Op.or]: [
            { targetRole: 'all' },
            { targetRole: null },
            { targetRole: req.user.role }
          ]
        },
        {
          [Op.or]: [
            { targetCohortId: null },
            ...(req.user.cohortId ? [{ targetCohortId: req.user.cohortId }] : [])
          ]
        }
      ];
    }

    const announcements = await Announcement.findAll({
      where: whereClause,
      order: [['date', 'DESC'], ['createdAt', 'DESC']]
    });
    res.json(announcements);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load announcements.' });
  }
});

// 13. Create Announcement Route (Teacher / Admin / CEO)
router.post('/', authenticateToken, async (req, res) => {
  if (!['teacher', 'admin', 'ceo'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied.' });
  }

  const { title, content, targetRole, targetCohortId } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required.' });
  }

  try {
    // Teachers can publish announcements only to scholars
    const effectiveTargetRole = req.user.role === 'teacher' ? 'scholar' : (targetRole || 'all');

    const announcement = await Announcement.create({
      title,
      content,
      author: req.user.name,
      date: new Date().toISOString().split('T')[0],
      targetRole: effectiveTargetRole,
      targetCohortId: targetCohortId ? parseInt(targetCohortId, 10) : null
    });
    
    // Create notifications for targeted users
    const userWhereClause = {};
    if (effectiveTargetRole && effectiveTargetRole !== 'all') {
      userWhereClause.role = effectiveTargetRole;
    }
    if (targetCohortId) {
      userWhereClause.cohortId = targetCohortId;
    }
    
    const targetUsers = await User.findAll({
      where: userWhereClause,
      attributes: ['id', 'name', 'email']
    });
    const notifications = targetUsers.map(u => ({
      userId: u.id,
      title: `New Announcement: ${title}`,
      message: content,
      type: 'announcement',
      link: '#/announcements'
    }));
    await Notification.bulkCreate(notifications);

    // Send class announcement email to targeted recipients
    let cohortName = null;
    if (targetCohortId) {
      const cohort = await Cohort.findByPk(parseInt(targetCohortId, 10), { attributes: ['name'] });
      cohortName = cohort?.name || null;
    }
    const emailDispatch = await sendClassAnnouncementEmail({
      recipients: targetUsers,
      title,
      content,
      author: req.user.name,
      cohortName,
      targetRole: effectiveTargetRole
    }).catch((err) => {
      console.error('Announcement email dispatch failed:', err.message);
      return { sentCount: 0, mode: 'error', failed: targetUsers.length };
    });

    res.json({ success: true, announcement, emailDispatch });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to create announcement.' });
  }
});

// 13a. Update/Delete Announcements (Teacher / Admin / CEO for own broadcasts)
router.put('/:id', authenticateToken, async (req, res) => {
  if (!['teacher', 'admin', 'ceo'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  const { title, content, targetRole, targetCohortId } = req.body;
  try {
    const announcement = await Announcement.findByPk(req.params.id);
    if (!announcement) return res.status(404).json({ error: 'Announcement not found.' });
    if (req.user.role === 'ceo' && announcement.author !== req.user.name) {
      return res.status(403).json({ error: 'CEO can only edit executive announcements they authored.' });
    }
    
    const effectiveTargetRole = req.user.role === 'teacher' ? 'scholar' : (targetRole || 'all');

    await announcement.update({
      title,
      content,
      targetRole: effectiveTargetRole,
      targetCohortId: targetCohortId ? parseInt(targetCohortId, 10) : null
    });
    res.json({ success: true, announcement });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update announcement.' });
  }
});

router.delete('/:id', authenticateToken, async (req, res) => {
  if (!['teacher', 'admin', 'ceo'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Access denied.' });
  }
  try {
    const announcement = await Announcement.findByPk(req.params.id);
    if (!announcement) return res.status(404).json({ error: 'Announcement not found.' });
    if (req.user.role === 'ceo' && announcement.author !== req.user.name) {
      return res.status(403).json({ error: 'CEO can only delete executive announcements they authored.' });
    }
    
    // Remove associated notifications so the unread badge updates
    await Notification.destroy({
      where: {
        title: `New Announcement: ${announcement.title}`,
        type: 'announcement'
      }
    });

    await announcement.destroy();
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete announcement.' });
  }
});

export default router;
