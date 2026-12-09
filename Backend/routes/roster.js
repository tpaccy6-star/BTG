import express from 'express';
import { Op } from 'sequelize';
import {
  User,
  Cohort,
  Submission,
  Attendance,
  ProgramAcademicResult,
  MentorshipAttendance,
  MentorshipSubmission
} from '../models.js';
import { authenticateToken } from '../middleware/auth.js';

const router = express.Router();

// Get Scholar Roster (used by Mentors, Teachers, Admin, and Chat)
router.get('/', authenticateToken, async (req, res) => {
  try {
    const filter = { role: 'scholar' };
    if (req.user.role === 'mentor') {
      filter.assignedMentorId = req.user.id;
    }

    const scholars = await User.findAll({
      where: filter,
      include: [
        { model: Cohort, as: 'cohort', attributes: ['id', 'name', 'university'], required: false },
        { model: Submission, as: 'submissions', required: false },
        { model: Attendance, as: 'attendanceRecords', required: false },
        {
          model: ProgramAcademicResult,
          as: 'programAcademicResults',
          attributes: [
            'id',
            'campus',
            'combination',
            'yearLevel',
            'academicYear',
            'term',
            'averageScore',
            'overallAggregate',
            'verdict',
            'status',
            'createdAt'
          ],
          required: false
        }
      ],
      attributes: [
        'id',
        'name',
        'email',
        'phone',
        'bio',
        'initials',
        'university',
        'yearLevel',
        'streakDays',
        'lastLoginDate',
        'avatarUrl',
        'cohortId',
        'assignedMentorId',
        'createdAt'
      ],
      order: [['name', 'ASC']]
    });

    const scholarIds = scholars.map((s) => s.id);
    const [mentorshipAttendanceRows, mentorshipSubmissionRows] = scholarIds.length
      ? await Promise.all([
          MentorshipAttendance.findAll({
            where: { scholarId: { [Op.in]: scholarIds } },
            attributes: ['id', 'sessionId', 'scholarId', 'status', 'updatedAt']
          }).catch(() => []),
          MentorshipSubmission.findAll({
            where: { scholarId: { [Op.in]: scholarIds } },
            attributes: ['id', 'sessionId', 'scholarId', 'status', 'score', 'submittedAt']
          }).catch(() => [])
        ])
      : [[], []];

    const attendanceByScholar = new Map();
    for (const row of mentorshipAttendanceRows) {
      const list = attendanceByScholar.get(row.scholarId) || [];
      list.push(row);
      attendanceByScholar.set(row.scholarId, list);
    }

    const submissionsByScholar = new Map();
    for (const row of mentorshipSubmissionRows) {
      const list = submissionsByScholar.get(row.scholarId) || [];
      list.push(row);
      submissionsByScholar.set(row.scholarId, list);
    }

    const enriched = scholars.map((scholar) => {
      const plain = scholar.get({ plain: true });
      const latestAcademic = (plain.programAcademicResults || [])
        .slice()
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0] || null;

      let derivedProgram = latestAcademic?.combination || '';
      if (!derivedProgram && plain.yearLevel) {
        const parenMatch = plain.yearLevel.match(/\(([^)]+)\)/);
        derivedProgram = parenMatch ? parenMatch[1].trim() : plain.yearLevel;
      }

      const mAtt = attendanceByScholar.get(plain.id) || [];
      const legacyAtt = plain.attendanceRecords || [];
      const combinedAtt = mAtt.length ? mAtt : legacyAtt;
      const presentCount = combinedAtt.filter((a) => a.status === 'present').length;
      const lateCount = combinedAtt.filter((a) => a.status === 'late').length;
      const absentCount = combinedAtt.filter((a) => a.status === 'absent').length;
      const excusedCount = combinedAtt.filter((a) => a.status === 'excused').length;
      const totalAtt = combinedAtt.length;
      const attendanceRate = totalAtt > 0
        ? Math.round(((presentCount + lateCount) / totalAtt) * 100)
        : null;

      const mSubs = submissionsByScholar.get(plain.id) || [];
      const legacyCompleted = (plain.submissions || []).filter(
        (sub) => sub.status === 'completed' || sub.status === 'graded'
      ).length;

      return {
        ...plain,
        cohortName: plain.cohort?.name || 'Unassigned',
        campus: latestAcademic?.campus || plain.university || 'Not specified',
        program: derivedProgram || 'Rise Her Scholar',
        phone: plain.phone || '',
        latestAcademic: latestAcademic
          ? {
              term: latestAcademic.term,
              academicYear: latestAcademic.academicYear,
              averageScore: latestAcademic.averageScore,
              overallAggregate: latestAcademic.overallAggregate,
              verdict: latestAcademic.verdict,
              status: latestAcademic.status
            }
          : null,
        mentorshipStats: {
          sessionsAttended: presentCount,
          sessionsLate: lateCount,
          sessionsAbsent: absentCount,
          sessionsExcused: excusedCount,
          totalAttendanceMarked: totalAtt,
          attendanceRate,
          assignmentsSubmitted: mSubs.length,
          assignmentsReviewed: mSubs.filter((sub) => sub.status === 'reviewed' || sub.status === 'graded').length,
          legacyTasksCompleted: legacyCompleted
        }
      };
    });

    res.json(enriched);
  } catch (err) {
    console.error('Error fetching roster:', err);
    res.status(500).json({ error: 'Failed to fetch scholar roster.' });
  }
});

export default router;
