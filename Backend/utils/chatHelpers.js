import { Op } from 'sequelize';
import {
  ChatAuditLog,
  ChatChannelSetting,
  ChatPreference,
  ChatReport,
  Cohort,
  Message,
  Notification,
  User
} from '../models.js';

export const communicationStaffRoles = ['admin', 'teacher'];
export const leadershipAndStaffRoles = ['admin', 'teacher', 'mentor', 'collaborator'];
export const READ_ONLY_ANNOUNCEMENTS_CHANNEL = 'announcements-readonly';
export const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

// Safeguarding keywords quietly flagged in mentor <-> scholar chats (Point 84)
const SAFEGUARDING_PATTERNS = [
  /\b(suicide|kill myself|self[- ]?harm|end my life|want to die)\b/i,
  /\b(abuse|abused|harass(?:ed|ment)?|assault|threaten(?:ed|ing)?|unsafe at home)\b/i,
  /\b(meet me alone|don'?t tell anyone|keep this secret between us|send (?:me )?nude)\b/i
];

export function safeJsonParse(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function parseChatPrivacy(user) {
  const parsed = safeJsonParse(user?.chatPrivacyJson, {});
  return {
    readReceipts: parsed?.readReceipts !== false,
    lastSeen: parsed?.lastSeen !== false
  };
}

export function isGroupConversationId(id = '') {
  return (
    id === 'group-all' ||
    id === READ_ONLY_ANNOUNCEMENTS_CHANNEL ||
    String(id).startsWith('cohort-')
  );
}

export function getConversationIdForMessage(msg, viewerId) {
  if (isGroupConversationId(msg.recipientId)) return msg.recipientId;
  return msg.senderId === viewerId ? msg.recipientId : msg.senderId;
}

export const canDirectMessage = (sender, recipient) => (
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

export async function findChatContacts(user) {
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

  const contacts = await User.findAll({
    where,
    attributes: [
      'id',
      'name',
      'email',
      'phone',
      'role',
      'initials',
      'avatarUrl',
      'university',
      'yearLevel',
      'bio',
      'cohortId',
      'assignedMentorId',
      'lastSeenAt',
      'chatPrivacyJson'
    ],
    include: [
      { model: Cohort, as: 'cohort', attributes: ['id', 'name'], required: false },
      { model: User, as: 'mentor', attributes: ['id', 'name'], required: false }
    ],
    order: [['name', 'ASC']]
  });

  const viewerPrivacy = parseChatPrivacy(account);

  return contacts.map((u) => {
    const plain = u.get({ plain: true });
    const contactPrivacy = parseChatPrivacy(plain);
    const canShowLastSeen = viewerPrivacy.lastSeen && contactPrivacy.lastSeen;
    return {
      id: plain.id,
      name: plain.name,
      email: plain.email,
      phone: plain.phone || '',
      role: plain.role,
      initials: plain.initials,
      avatarUrl: plain.avatarUrl || null,
      university: plain.university || '',
      yearLevel: plain.yearLevel || '',
      bio: plain.bio || '',
      cohortId: plain.cohortId || null,
      cohortName: plain.cohort?.name || null,
      assignedMentorId: plain.assignedMentorId || null,
      assignedMentorName: plain.mentor?.name || null,
      lastSeenAt: canShowLastSeen ? (plain.lastSeenAt || null) : null
    };
  });
}

export async function canUserAccessChannel(user, channelId, { forSending = false } = {}) {
  const account = user.cohortId !== undefined && user.role
    ? user
    : await User.findByPk(user.id, { attributes: ['id', 'role', 'cohortId', 'assignedMentorId'] });
  if (!account) return { allowed: false, error: 'Account not found.' };

  if (channelId === READ_ONLY_ANNOUNCEMENTS_CHANNEL) {
    if (forSending && account.role !== 'admin') {
      return { allowed: false, error: 'Only admins can send messages in Announcements.' };
    }
    return { allowed: true };
  }

  if (channelId === 'group-all') {
    if (account.role === 'mentor') {
      return { allowed: false, error: 'Mentors can communicate with their assigned mentee(s) and staff only.' };
    }
    if (account.role === 'collaborator') {
      return { allowed: false, error: 'Collaborators can communicate with program staff only.' };
    }
    if (account.role === 'ceo') {
      return { allowed: false, error: 'CEO messaging is scoped to leadership and staff only.' };
    }
    if (account.role === 'teacher') {
      return { allowed: false, error: 'Teachers can message cohorts, individual scholars, mentors, collaborators, or administrators only.' };
    }
  } else if (String(channelId).startsWith('cohort-')) {
    if (['mentor', 'collaborator', 'ceo'].includes(account.role)) {
      return { allowed: false, error: 'You do not have access to cohort group channels.' };
    }
    const cohortId = Number(String(channelId).replace('cohort-', ''));
    if (!Number.isInteger(cohortId) || cohortId <= 0) {
      return { allowed: false, error: 'Invalid cohort channel.' };
    }
    if (['scholar', 'beneficiary'].includes(account.role) && Number(account.cohortId) !== cohortId) {
      return { allowed: false, error: 'You can only access your own cohort group.' };
    }
    const cohort = await Cohort.findByPk(cohortId, { attributes: ['id'] });
    if (!cohort) return { allowed: false, error: 'Selected cohort no longer exists.' };
  }

  if (forSending && isGroupConversationId(channelId)) {
    const setting = await ChatChannelSetting.findByPk(channelId).catch(() => null);
    if (setting?.readOnly && account.role !== 'admin') {
      return { allowed: false, error: 'Only admins can send messages in this channel.' };
    }
  }

  return { allowed: true };
}

export function serializeMessage(record, viewerId = null) {
  const plain = record?.get ? record.get({ plain: true }) : record;
  const deletedForUserIds = safeJsonParse(plain.deletedForUserIdsJson, []);
  const starredBy = safeJsonParse(plain.starredByUserIdsJson, []);
  const reactions = safeJsonParse(plain.reactionsJson, {});
  const attachments = safeJsonParse(plain.attachmentsJson, []);
  const linkPreview = safeJsonParse(plain.linkPreviewJson, null);
  const replySnapshot = safeJsonParse(plain.replySnapshotJson, null);
  const deliveredTo = safeJsonParse(plain.deliveredToJson, []);
  const readBy = safeJsonParse(plain.readByJson, []);

  const isDeletedForAll = Boolean(plain.deletedForAll);
  const isModDeleted = Boolean(plain.deletedByModerator);

  return {
    id: plain.id,
    clientMessageId: plain.clientMessageId || null,
    senderId: plain.senderId,
    senderName: plain.senderName,
    recipientId: plain.recipientId,
    content: isModDeleted
      ? 'Removed by moderator'
      : isDeletedForAll
        ? 'This message was deleted'
        : plain.content,
    messageType: isDeletedForAll || isModDeleted ? 'text' : (plain.messageType || 'text'),
    replyToId: isDeletedForAll || isModDeleted ? null : (plain.replyToId || null),
    replySnapshot: isDeletedForAll || isModDeleted ? null : replySnapshot,
    attachments: isDeletedForAll || isModDeleted ? [] : (Array.isArray(attachments) ? attachments : []),
    linkPreview: isDeletedForAll || isModDeleted ? null : linkPreview,
    reactions: isDeletedForAll || isModDeleted ? {} : (reactions && typeof reactions === 'object' ? reactions : {}),
    editedAt: plain.editedAt || null,
    deletedForAll: isDeletedForAll,
    deletedByModerator: isModDeleted,
    moderatorReason: isModDeleted ? (plain.moderatorReason || '') : null,
    forwarded: Boolean(plain.forwarded),
    starred: viewerId ? starredBy.includes(viewerId) : false,
    starredCount: starredBy.length,
    pinnedAt: plain.pinnedAt || null,
    pinnedById: plain.pinnedById || null,
    deliveredTo: Array.isArray(deliveredTo) ? deliveredTo : [],
    readBy: Array.isArray(readBy) ? readBy : [],
    hiddenForViewer: viewerId ? deletedForUserIds.includes(viewerId) : false,
    timestamp: plain.timestamp || plain.createdAt
  };
}

export async function recordChatAudit({ actor, action, messageId = null, conversationId = null, details = {} }) {
  try {
    await ChatAuditLog.create({
      actorId: actor?.id || null,
      actorName: actor?.name || 'System',
      actorRole: actor?.role || 'system',
      action,
      messageId,
      conversationId,
      detailsJson: JSON.stringify(details || {})
    });
  } catch (err) {
    console.error('Failed writing chat audit log:', err.message);
  }
}

export function detectSafeguardingTrigger(text = '') {
  if (!text || typeof text !== 'string') return null;
  for (const regex of SAFEGUARDING_PATTERNS) {
    const match = text.match(regex);
    if (match) return match[0];
  }
  return null;
}

export async function triggerSafeguardingAlertIfNeeded({ sender, recipient, message }) {
  if (!sender || !recipient || !message?.content) return;
  const pairRoles = new Set([sender.role, recipient.role]);
  const isMentorScholarChat =
    pairRoles.has('mentor') && (pairRoles.has('scholar') || pairRoles.has('beneficiary'));
  if (!isMentorScholarChat) return;

  const matched = detectSafeguardingTrigger(message.content);
  if (!matched) return;

  try {
    await ChatReport.create({
      messageId: message.id,
      conversationId: [sender.id, recipient.id].sort().join(':'),
      reporterId: null,
      reportedUserId: sender.id,
      reason: 'safeguarding',
      notes: `Automatic safeguarding alert triggered in mentor-scholar chat (keyword match).`,
      messageExcerpt: String(message.content).slice(0, 400),
      status: 'open'
    });

    await recordChatAudit({
      actor: { id: null, name: 'Safeguarding Monitor', role: 'system' },
      action: 'safeguarding_alert',
      messageId: message.id,
      conversationId: recipient.id,
      details: { senderId: sender.id, recipientId: recipient.id, senderRole: sender.role }
    });

    const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
    if (admins.length > 0) {
      await Notification.bulkCreate(
        admins.map((admin) => ({
          userId: admin.id,
          title: 'Safeguarding Review Needed',
          message: `A mentor-scholar chat message was quietly flagged for safeguarding review.`,
          type: 'system',
          link: '#/chat'
        }))
      ).catch(() => {});
    }
  } catch (err) {
    console.error('Safeguarding alert failed:', err.message);
  }
}

export async function isBlockedBetween(userAId, userBId) {
  const rows = await ChatPreference.findAll({
    where: {
      isBlocked: true,
      [Op.or]: [
        { userId: userAId, conversationId: userBId },
        { userId: userBId, conversationId: userAId }
      ]
    },
    attributes: ['userId', 'conversationId']
  });
  return {
    blockedBySender: rows.some((r) => r.userId === userAId),
    blockedByRecipient: rows.some((r) => r.userId === userBId),
    anyBlocked: rows.length > 0
  };
}

export function canUserBlockTarget(userRole, targetRole) {
  // Never allow blocking administrators or leadership oversight
  if (['admin', 'ceo'].includes(targetRole)) return false;
  if (['scholar', 'beneficiary'].includes(userRole) && targetRole === 'teacher') return false;
  return true;
}
