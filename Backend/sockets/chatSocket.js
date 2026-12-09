import { Op } from 'sequelize';
import {
  ChatChannelSetting,
  Cohort,
  Message,
  User
} from '../models.js';
import {
  canDirectMessage,
  canUserAccessChannel,
  findChatContacts,
  isBlockedBetween,
  isGroupConversationId,
  parseChatPrivacy,
  READ_ONLY_ANNOUNCEMENTS_CHANNEL,
  safeJsonParse,
  serializeMessage,
  triggerSafeguardingAlertIfNeeded
} from '../utils/chatHelpers.js';

let chatIO = null;

// userId -> active socket count
const onlineSocketCounts = new Map();
// userId -> array of timestamps for sliding-window rate limiting (Point 87)
const userRateLimitWindows = new Map();
// `${userId}:${channelId}` -> last message timestamp (ms) for slow mode (Point 87)
const channelSlowModeLastSent = new Map();
// conversationId -> Map<userId, { userId, userName, timeout }> for group typing (Point 58)
const groupTypers = new Map();

const RATE_LIMIT_MAX_MSGS = 20;
const RATE_LIMIT_WINDOW_MS = 10_000;

export function getChatIO() {
  return chatIO;
}

export function isUserOnline(userId) {
  return (onlineSocketCounts.get(userId) || 0) > 0;
}

export function emitNewMessageToConversation(msg) {
  if (!chatIO || !msg) return;
  const serialized = serializeMessage(msg);
  const recipientId = serialized.recipientId;

  if (isGroupConversationId(recipientId)) {
    chatIO.to(recipientId).emit('newMessage', serialized);
    chatIO.to(serialized.senderId).emit('newMessage', serialized);
  } else {
    chatIO.to(recipientId).emit('newMessage', serialized);
    chatIO.to(serialized.senderId).emit('newMessage', serialized);
  }
}

export function emitMessageUpdateToConversation(msg) {
  if (!chatIO || !msg) return;
  const serialized = serializeMessage(msg);
  const recipientId = serialized.recipientId;

  if (isGroupConversationId(recipientId)) {
    chatIO.to(recipientId).emit('messageUpdated', serialized);
    chatIO.to(serialized.senderId).emit('messageUpdated', serialized);
  } else {
    chatIO.to(recipientId).emit('messageUpdated', serialized);
    chatIO.to(serialized.senderId).emit('messageUpdated', serialized);
  }
}

function broadcastGroupTypers(conversationId) {
  if (!chatIO) return;
  const roomMap = groupTypers.get(conversationId);
  const typers = roomMap
    ? Array.from(roomMap.values()).map(({ userId, userName }) => ({ userId, userName }))
    : [];
  chatIO.to(conversationId).emit('groupTypingUpdate', { conversationId, typers });
}

function setGroupTyper(conversationId, user, isTyping) {
  let roomMap = groupTypers.get(conversationId);
  if (isTyping) {
    if (!roomMap) {
      roomMap = new Map();
      groupTypers.set(conversationId, roomMap);
    }
    const existing = roomMap.get(user.id);
    if (existing?.timeout) clearTimeout(existing.timeout);
    const timeout = setTimeout(() => {
      const current = groupTypers.get(conversationId);
      if (current && current.has(user.id)) {
        current.delete(user.id);
        if (current.size === 0) groupTypers.delete(conversationId);
        broadcastGroupTypers(conversationId);
      }
    }, 6000);
    roomMap.set(user.id, { userId: user.id, userName: user.name, timeout });
    broadcastGroupTypers(conversationId);
  } else if (roomMap && roomMap.has(user.id)) {
    const existing = roomMap.get(user.id);
    if (existing?.timeout) clearTimeout(existing.timeout);
    roomMap.delete(user.id);
    if (roomMap.size === 0) groupTypers.delete(conversationId);
    broadcastGroupTypers(conversationId);
  }
}

function clearUserFromAllGroupTypers(userId) {
  for (const [conversationId, roomMap] of groupTypers.entries()) {
    if (roomMap.has(userId)) {
      const existing = roomMap.get(userId);
      if (existing?.timeout) clearTimeout(existing.timeout);
      roomMap.delete(userId);
      if (roomMap.size === 0) groupTypers.delete(conversationId);
      broadcastGroupTypers(conversationId);
    }
  }
}

function checkRateLimit(userId) {
  const now = Date.now();
  const recent = (userRateLimitWindows.get(userId) || []).filter(
    (ts) => now - ts < RATE_LIMIT_WINDOW_MS
  );
  if (recent.length >= RATE_LIMIT_MAX_MSGS) {
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - recent[0])) / 1000));
    userRateLimitWindows.set(userId, recent);
    return { allowed: false, retryAfterSec };
  }
  recent.push(now);
  userRateLimitWindows.set(userId, recent);
  return { allowed: true, retryAfterSec: 0 };
}

async function markPendingDirectMessagesDelivered(user) {
  try {
    const recentIncoming = await Message.findAll({
      where: {
        recipientId: user.id,
        senderId: { [Op.ne]: user.id },
        deletedForAll: false,
        deletedByModerator: false
      },
      order: [['timestamp', 'DESC']],
      limit: 60
    });

    const nowIso = new Date().toISOString();
    for (const msg of recentIncoming) {
      const deliveredTo = safeJsonParse(msg.deliveredToJson, []);
      if (deliveredTo.some((d) => d.userId === user.id)) continue;
      deliveredTo.push({ userId: user.id, userName: user.name, at: nowIso });
      await msg.update({ deliveredToJson: JSON.stringify(deliveredTo) });
      emitMessageUpdateToConversation(msg);
    }
  } catch (err) {
    console.error('Failed marking pending messages delivered:', err.message);
  }
}

export function attachChatSocket(io) {
  chatIO = io;

  io.on('connection', (socket) => {
    const user = socket.data.user;
    if (!user) return;

    socket.on('joinRoom', async () => {
      if (socket.data.joinedChat) return;
      socket.data.joinedChat = true;

      // Refresh user row so role/cohort/privacy are current
      const freshUser = await User.findByPk(user.id).catch(() => null);
      const activeUser = freshUser || user;
      socket.data.user = activeUser;

      socket.join(activeUser.id);
      socket.join(READ_ONLY_ANNOUNCEMENTS_CHANNEL);

      if (!['mentor', 'teacher', 'collaborator', 'ceo'].includes(activeUser.role)) {
        socket.join('group-all');
      }

      if (activeUser.role === 'teacher' || activeUser.role === 'admin') {
        try {
          const cohorts = await Cohort.findAll({ attributes: ['id'] });
          if (socket.connected) {
            cohorts.forEach((c) => socket.join(`cohort-${c.id}`));
          }
        } catch (err) {
          console.error('Failed joining cohort rooms:', err.message);
        }
      } else if (['scholar', 'beneficiary'].includes(activeUser.role) && activeUser.cohortId) {
        socket.join(`cohort-${activeUser.cohortId}`);
      }

      const connectionCount = (onlineSocketCounts.get(activeUser.id) || 0) + 1;
      onlineSocketCounts.set(activeUser.id, connectionCount);

      try {
        const contacts = await findChatContacts(activeUser);
        if (!socket.connected) return;
        socket.data.chatContactIds = contacts.map((contact) => contact.id);

        socket.emit(
          'presenceSnapshot',
          socket.data.chatContactIds.filter((contactId) => onlineSocketCounts.has(contactId))
        );

        for (const contactId of socket.data.chatContactIds) {
          io.to(contactId).emit('presenceUpdate', {
            userId: activeUser.id,
            online: true
          });
        }
      } catch (error) {
        console.error('Failed to initialize chat presence:', error.message);
        socket.emit('communicationError', 'Unable to load online contact status.');
      }

      // Mark queued DMs addressed to this user as delivered (Point 52)
      markPendingDirectMessagesDelivered(activeUser);
    });

    socket.on('typing', async (data = {}) => {
      const { recipientId, isTyping } = data || {};
      if (typeof recipientId !== 'string' || typeof isTyping !== 'boolean') return;

      const currentUser = socket.data.user || user;
      try {
        if (isGroupConversationId(recipientId)) {
          const check = await canUserAccessChannel(currentUser, recipientId, { forSending: true });
          if (!check.allowed) return;
          setGroupTyper(recipientId, currentUser, isTyping);
          return;
        }

        const [sender, recipient] = await Promise.all([
          User.findByPk(currentUser.id),
          User.findByPk(recipientId)
        ]);
        if (!sender || !recipient || !canDirectMessage(sender, recipient)) return;

        io.to(recipientId).emit('userTyping', {
          userId: sender.id,
          userName: sender.name,
          isTyping
        });
      } catch (error) {
        console.error('Failed to update typing status:', error.message);
      }
    });

    socket.on('sendMessage', async (data = {}, acknowledge) => {
      const respond = typeof acknowledge === 'function' ? acknowledge : () => {};
      const currentUser = socket.data.user || user;
      const recipientId = typeof data?.recipientId === 'string' ? data.recipientId.trim() : '';
      const content = typeof data?.content === 'string' ? data.content.trim() : '';
      const clientMessageId = typeof data?.clientMessageId === 'string' && data.clientMessageId.trim()
        ? data.clientMessageId.trim().slice(0, 120)
        : null;
      const attachments = Array.isArray(data?.attachments) ? data.attachments.slice(0, 8) : [];
      const replyToId = data?.replyToId ? Number(data.replyToId) : null;
      const linkPreview = data?.linkPreview && typeof data.linkPreview === 'object' ? data.linkPreview : null;

      try {
        if (!recipientId) {
          return respond({ error: 'Choose a valid contact or channel.' });
        }
        if (!content && attachments.length === 0) {
          return respond({ error: 'Write a message or attach a file before sending.' });
        }
        if (content.length > 5000) {
          return respond({ error: 'Messages must be 5000 characters or fewer.' });
        }

        // Deduplication on retry / reconnect (Point 61)
        if (clientMessageId) {
          const existing = await Message.findOne({
            where: { senderId: currentUser.id, clientMessageId }
          });
          if (existing) {
            return respond({ success: true, message: serializeMessage(existing, currentUser.id), deduplicated: true });
          }
        }

        // Global spam rate limit (Point 87)
        const rate = checkRateLimit(currentUser.id);
        if (!rate.allowed) {
          return respond({
            error: `You are sending messages too quickly. Please wait ${rate.retryAfterSec}s.`,
            retryAfterSec: rate.retryAfterSec
          });
        }

        const sender = await User.findByPk(currentUser.id);
        if (!sender) {
          return respond({ error: 'Authenticated account not found.' });
        }

        let recipientUser = null;
        if (isGroupConversationId(recipientId)) {
          const access = await canUserAccessChannel(sender, recipientId, { forSending: true });
          if (!access.allowed) {
            return respond({ error: access.error || 'You cannot message this channel.' });
          }

          // Slow mode enforcement on group channels (Point 87)
          if (sender.role !== 'admin') {
            const setting = await ChatChannelSetting.findByPk(recipientId).catch(() => null);
            const slowSec = Number(setting?.slowModeSeconds || 0);
            if (slowSec > 0) {
              const slowKey = `${sender.id}:${recipientId}`;
              const lastSent = channelSlowModeLastSent.get(slowKey) || 0;
              const elapsedSec = (Date.now() - lastSent) / 1000;
              if (elapsedSec < slowSec) {
                const retryAfterSec = Math.ceil(slowSec - elapsedSec);
                return respond({
                  error: `Slow mode is active in this channel. Please wait ${retryAfterSec}s.`,
                  retryAfterSec
                });
              }
              channelSlowModeLastSent.set(slowKey, Date.now());
            }
          }

          socket.join(recipientId);
        } else {
          recipientUser = await User.findByPk(recipientId);
          if (!recipientUser || !canDirectMessage(sender, recipientUser)) {
            return respond({
              error: sender.role === 'mentor'
                ? 'Mentors can communicate with their assigned mentee(s) and staff only.'
                : 'You cannot message this contact.'
            });
          }

          // Block enforcement (Point 78)
          const blockState = await isBlockedBetween(sender.id, recipientUser.id);
          if (blockState.blockedBySender) {
            return respond({ error: 'You blocked this contact. Unblock them to send messages.' });
          }
          if (blockState.blockedByRecipient) {
            return respond({ error: 'This contact is currently unavailable for messaging.' });
          }
        }

        // Determine message type
        let messageType = typeof data?.messageType === 'string' ? data.messageType : 'text';
        if (attachments.length > 0 && messageType === 'text') {
          const first = attachments[0];
          if (first?.kind === 'voice' || String(first?.mimeType || '').startsWith('audio/')) {
            messageType = 'voice';
          } else if (first?.kind === 'image' || String(first?.mimeType || '').startsWith('image/')) {
            messageType = 'image';
          } else {
            messageType = 'document';
          }
        }

        // Build quoted reply snapshot (Point 22)
        let replySnapshotJson = null;
        if (replyToId && Number.isInteger(replyToId)) {
          const orig = await Message.findByPk(replyToId);
          if (orig) {
            const origAtt = safeJsonParse(orig.attachmentsJson, []);
            const fallbackPreview = origAtt[0]
              ? (origAtt[0].kind === 'image' ? '📷 Photo' : origAtt[0].kind === 'voice' ? '🎤 Voice note' : `📄 ${origAtt[0].name || 'Document'}`)
              : '';
            replySnapshotJson = JSON.stringify({
              id: orig.id,
              senderId: orig.senderId,
              senderName: orig.senderName,
              content: orig.deletedForAll
                ? 'This message was deleted'
                : orig.deletedByModerator
                  ? 'Removed by moderator'
                  : (orig.content || fallbackPreview).slice(0, 180),
              messageType: orig.messageType || 'text'
            });
          }
        }

        // Auto-mark delivered if DM recipient is currently online (Point 52)
        const deliveredTo = [];
        if (recipientUser && isUserOnline(recipientUser.id)) {
          deliveredTo.push({
            userId: recipientUser.id,
            userName: recipientUser.name,
            at: new Date().toISOString()
          });
        }

        const msg = await Message.create({
          clientMessageId,
          senderId: sender.id,
          senderName: sender.name,
          recipientId,
          content: content || '',
          messageType,
          replyToId: replySnapshotJson ? replyToId : null,
          replySnapshotJson,
          attachmentsJson: attachments.length ? JSON.stringify(attachments) : null,
          linkPreviewJson: linkPreview ? JSON.stringify(linkPreview) : null,
          deliveredToJson: deliveredTo.length ? JSON.stringify(deliveredTo) : null,
          timestamp: new Date()
        });

        // Clear group typing state once message is sent
        if (isGroupConversationId(recipientId)) {
          setGroupTyper(recipientId, sender, false);
        }

        // Silent safeguarding check in mentor <-> scholar chats (Point 84)
        if (recipientUser) {
          triggerSafeguardingAlertIfNeeded({ sender, recipient: recipientUser, message: msg }).catch(() => {});
        }

        emitNewMessageToConversation(msg);
        return respond({ success: true, message: serializeMessage(msg, sender.id) });
      } catch (err) {
        console.error('Error saving socket message:', err);
        return respond({ error: 'Failed to send message.' });
      }
    });

    socket.on('disconnect', async () => {
      if (!socket.data.joinedChat) return;
      const currentUser = socket.data.user || user;
      clearUserFromAllGroupTypers(currentUser.id);

      const connectionCount = (onlineSocketCounts.get(currentUser.id) || 1) - 1;
      if (connectionCount > 0) {
        onlineSocketCounts.set(currentUser.id, connectionCount);
        return;
      }

      onlineSocketCounts.delete(currentUser.id);
      const lastSeenAt = new Date();

      let showLastSeen = true;
      try {
        const account = await User.findByPk(currentUser.id);
        if (account) {
          await account.update({ lastSeenAt });
          showLastSeen = parseChatPrivacy(account).lastSeen;
        }
      } catch (err) {
        console.error('Failed persisting lastSeenAt:', err.message);
      }

      for (const contactId of socket.data.chatContactIds || []) {
        io.to(contactId).emit('presenceUpdate', {
          userId: currentUser.id,
          online: false,
          lastSeenAt: showLastSeen ? lastSeenAt.toISOString() : null
        });
      }
    });
  });
}
