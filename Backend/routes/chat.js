import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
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
import { authenticateToken } from '../middleware/auth.js';
import {
  canDirectMessage,
  canUserAccessChannel,
  canUserBlockTarget,
  EDIT_WINDOW_MS,
  findChatContacts,
  getConversationIdForMessage,
  isGroupConversationId,
  parseChatPrivacy,
  READ_ONLY_ANNOUNCEMENTS_CHANNEL,
  recordChatAudit,
  safeJsonParse,
  serializeMessage
} from '../utils/chatHelpers.js';
import { getChatIO, emitMessageUpdateToConversation, emitNewMessageToConversation } from '../sockets/chatSocket.js';

const router = express.Router();
router.use(authenticateToken);

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB (Point 49)
const chatUploadsDir = path.resolve(process.cwd(), 'uploads', 'chat');

const allowedChatExts = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
  ['.gif', 'image/gif'],
  ['.pdf', 'application/pdf'],
  ['.doc', 'application/msword'],
  ['.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['.ppt', 'application/vnd.ms-powerpoint'],
  ['.pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  ['.xls', 'application/vnd.ms-excel'],
  ['.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['.txt', 'text/plain'],
  ['.csv', 'text/csv'],
  ['.zip', 'application/zip'],
  ['.webm', 'audio/webm'],
  ['.ogg', 'audio/ogg'],
  ['.mp3', 'audio/mpeg'],
  ['.m4a', 'audio/mp4'],
  ['.wav', 'audio/wav']
]);

const chatUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 }
});

function asyncRoute(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

// 1. Contacts (enriched with lastSeenAt respecting privacy, cohort, mentor, bio)
router.get('/contacts', asyncRoute(async (req, res) => {
  const contacts = await findChatContacts(req.user);
  res.json(contacts);
}));

// 2. Cohort Channels (with members list, roles, slow mode & read-only settings)
router.get('/cohorts', asyncRoute(async (req, res) => {
  const account = await User.findByPk(req.user.id, { attributes: ['id', 'role', 'cohortId'] });
  if (!account) return res.status(404).json({ error: 'User not found.' });

  if (['mentor', 'collaborator', 'ceo'].includes(account.role)) {
    return res.json([]);
  }

  const where = ['scholar', 'beneficiary'].includes(account.role)
    ? (account.cohortId ? { id: account.cohortId } : { id: -1 })
    : {};

  const [cohorts, settings] = await Promise.all([
    Cohort.findAll({
      where,
      include: [{
        model: User,
        as: 'scholarsList',
        where: { role: 'scholar' },
        attributes: ['id', 'name', 'role', 'initials', 'avatarUrl', 'university'],
        required: false
      }],
      order: [['id', 'ASC']]
    }),
    ChatChannelSetting.findAll()
  ]);

  const settingsMap = new Map(settings.map((s) => [s.channelId, s.get({ plain: true })]));

  res.json(cohorts.map((c) => {
    const item = c.get({ plain: true });
    const channelId = `cohort-${item.id}`;
    const cfg = settingsMap.get(channelId);
    const members = (item.scholarsList || []).map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      initials: m.initials,
      avatarUrl: m.avatarUrl || null,
      university: m.university || ''
    }));
    return {
      id: item.id,
      channelId,
      name: item.name,
      university: item.university || '',
      description: item.description || '',
      memberCount: members.length || item.scholars || 0,
      members,
      slowModeSeconds: cfg?.slowModeSeconds || 0,
      readOnly: Boolean(cfg?.readOnly)
    };
  }));
}));

// 3. Channel Settings (group-all, announcements-readonly, cohorts)
router.get('/channels', asyncRoute(async (req, res) => {
  const settings = await ChatChannelSetting.findAll();
  const map = {};
  settings.forEach((s) => {
    map[s.channelId] = {
      slowModeSeconds: s.slowModeSeconds || 0,
      readOnly: Boolean(s.readOnly)
    };
  });
  // Ensure announcements-readonly defaults to readOnly: true (Point 90)
  map[READ_ONLY_ANNOUNCEMENTS_CHANNEL] = {
    slowModeSeconds: map[READ_ONLY_ANNOUNCEMENTS_CHANNEL]?.slowModeSeconds || 0,
    readOnly: true
  };
  res.json(map);
}));

router.put('/channels/:channelId/settings', asyncRoute(async (req, res) => {
  if (!['admin', 'teacher'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Only admins and teachers can update channel settings.' });
  }
  const { channelId } = req.params;
  if (!isGroupConversationId(channelId)) {
    return res.status(400).json({ error: 'Invalid channel ID.' });
  }
  const slowModeSeconds = Math.max(0, Math.min(300, Number(req.body?.slowModeSeconds) || 0));
  const readOnly = channelId === READ_ONLY_ANNOUNCEMENTS_CHANNEL
    ? true
    : req.user.role === 'admin'
      ? Boolean(req.body?.readOnly)
      : false;

  const [setting] = await ChatChannelSetting.upsert({
    channelId,
    slowModeSeconds,
    readOnly,
    updatedById: req.user.id
  });

  await recordChatAudit({
    actor: req.user,
    action: 'slow_mode',
    conversationId: channelId,
    details: { slowModeSeconds, readOnly }
  });

  const io = getChatIO();
  if (io) {
    io.emit('channelSettingsUpdated', { channelId, slowModeSeconds, readOnly });
  }

  res.json({ channelId, slowModeSeconds: setting.slowModeSeconds, readOnly: setting.readOnly });
}));

// 4. Chat History (supports full bootstrap, paginated infinite scroll up, global search, & starred filter)
router.get('/history', asyncRoute(async (req, res) => {
  const account = await User.findByPk(req.user.id, { attributes: ['id', 'role', 'cohortId'] });
  if (!account) return res.status(404).json({ error: 'User not found.' });

  const contacts = await findChatContacts(req.user);
  const contactIds = contacts.map((c) => c.id);
  const prefs = await ChatPreference.findAll({ where: { userId: req.user.id } });
  const clearedMap = new Map();
  prefs.forEach((p) => {
    if (p.clearedAt) clearedMap.set(p.conversationId, new Date(p.clearedAt).getTime());
  });

  const { conversationId, before, limit: rawLimit, q, starred } = req.query;
  const limit = rawLimit ? Math.max(10, Math.min(200, Number(rawLimit) || 50)) : null;

  let where = {};
  if (conversationId) {
    if (isGroupConversationId(conversationId)) {
      const access = await canUserAccessChannel(account, conversationId);
      if (!access.allowed) return res.status(403).json({ error: access.error });
      where = { recipientId: conversationId };
    } else {
      where = {
        [Op.or]: [
          { senderId: req.user.id, recipientId: conversationId },
          { senderId: conversationId, recipientId: req.user.id }
        ]
      };
    }
  } else {
    const conditions = contactIds.length > 0
      ? [
          { senderId: req.user.id, recipientId: { [Op.in]: contactIds } },
          { senderId: { [Op.in]: contactIds }, recipientId: req.user.id }
        ]
      : [];

    conditions.push({ recipientId: READ_ONLY_ANNOUNCEMENTS_CHANNEL });
    if (!['mentor', 'teacher', 'collaborator', 'ceo'].includes(account.role)) {
      conditions.push({ recipientId: 'group-all' });
    }
    if (account.role === 'teacher' || account.role === 'admin') {
      conditions.push({ recipientId: { [Op.like]: 'cohort-%' } });
    } else if (['scholar', 'beneficiary'].includes(account.role) && account.cohortId) {
      conditions.push({ recipientId: `cohort-${account.cohortId}` });
    }
    if (conditions.length === 0) return res.json([]);
    where = { [Op.or]: conditions };
  }

  if (before) {
    const beforeDate = new Date(before);
    if (!Number.isNaN(beforeDate.valueOf())) {
      where = { [Op.and]: [where, { timestamp: { [Op.lt]: beforeDate } }] };
    }
  }

  const rawMessages = await Message.findAll({
    where,
    order: [['timestamp', limit ? 'DESC' : 'ASC']],
    ...(limit ? { limit } : {})
  });

  const ordered = limit ? rawMessages.reverse() : rawMessages;
  const searchNeedle = typeof q === 'string' ? q.trim().toLowerCase() : '';
  const onlyStarred = starred === '1' || starred === 'true';

  const serialized = ordered
    .map((m) => serializeMessage(m, req.user.id))
    .filter((m) => {
      if (m.hiddenForViewer) return false;
      const convId = getConversationIdForMessage(m, req.user.id);
      const clearedTs = clearedMap.get(convId);
      if (clearedTs && new Date(m.timestamp).getTime() <= clearedTs) return false;
      if (onlyStarred && !m.starred) return false;
      if (searchNeedle) {
        const hay = `${m.content} ${m.senderName} ${(m.attachments || []).map((a) => a.fileName).join(' ')}`.toLowerCase();
        if (!hay.includes(searchNeedle)) return false;
      }
      return true;
    });

  if (limit) {
    return res.json({
      messages: serialized,
      hasMore: rawMessages.length === limit
    });
  }

  res.json(serialized);
}));

// 5. Upload Chat Attachment (Image / Document / Voice Note, max 15 MB)
router.post('/upload', (req, res, next) => {
  chatUpload.single('file')(req, res, (err) => {
    if (err) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ error: 'That file is over 15 MB. Please choose a smaller file.' });
      }
      return res.status(400).json({ error: err.message || 'Upload failed.' });
    }
    return next();
  });
}, asyncRoute(async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Please choose a file to upload.' });
  }
  const safeName = path
    .basename(req.file.originalname || 'attachment')
    .replace(/[^A-Za-z0-9._ -]/g, '_')
    .slice(0, 200);
  const ext = path.extname(safeName).toLowerCase() || (
    req.file.mimetype?.startsWith('audio/') ? '.webm' :
    req.file.mimetype === 'image/png' ? '.png' :
    req.file.mimetype === 'image/jpeg' ? '.jpg' : ''
  );
  const mimeType = allowedChatExts.get(ext) || (req.file.mimetype?.startsWith('audio/') ? req.file.mimetype : null);
  if (!ext || !mimeType) {
    return res.status(415).json({
      error: 'Unsupported file type. Allowed: Images (JPG, PNG, WEBP, GIF), Documents (PDF, Word, Excel, PowerPoint, TXT, CSV, ZIP), and Voice Notes.'
    });
  }

  await fs.mkdir(chatUploadsDir, { recursive: true });
  const storedName = `chat_${Date.now()}_${randomUUID().slice(0, 8)}${ext}`;
  const fullPath = path.join(chatUploadsDir, storedName);
  await fs.writeFile(fullPath, req.file.buffer);

  const isImage = mimeType.startsWith('image/');
  const isVoice = mimeType.startsWith('audio/') || req.body?.kind === 'voice';
  const messageType = isVoice ? 'voice' : isImage ? 'image' : 'document';

  res.status(201).json({
    attachment: {
      url: `/uploads/chat/${storedName}`,
      fileName: safeName,
      mimeType,
      size: req.file.size || req.file.buffer.length,
      durationSec: req.body?.durationSec ? Number(req.body.durationSec) : null,
      waveform: safeJsonParse(req.body?.waveform, null)
    },
    messageType
  });
}));

// 6. Lightweight Link Preview Metadata (Point 45, with SSRF protection)
router.get('/link-preview', asyncRoute(async (req, res) => {
  const rawUrl = String(req.query.url || '').trim();
  if (!rawUrl) return res.status(400).json({ error: 'URL required.' });

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL.' });
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    return res.status(400).json({ error: 'Only HTTP/HTTPS links are supported.' });
  }
  const host = parsed.hostname.toLowerCase();
  // Block localhost / private LAN ranges to prevent SSRF
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|::1)/.test(host)
  ) {
    return res.json({
      url: parsed.href,
      domain: host,
      title: host,
      description: 'Internal link',
      image: null
    });
  }

  const fallback = {
    url: parsed.href,
    domain: host.replace(/^www\./, ''),
    title: host.replace(/^www\./, ''),
    description: parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : parsed.href,
    image: null
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const response = await fetch(parsed.href, {
      signal: controller.signal,
      headers: { 'User-Agent': 'RiseHerPortalBot/1.0' }
    });
    clearTimeout(timer);
    const ct = response.headers.get('content-type') || '';
    if (!response.ok || !ct.includes('text/html')) return res.json(fallback);

    const html = (await response.text()).slice(0, 40_000);
    const pickMeta = (attr, val) => {
      const re = new RegExp(`<meta[^>]+${attr}=["']${val}["'][^>]+content=["']([^"']+)["']`, 'i');
      const rev = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${val}["']`, 'i');
      return (html.match(re)?.[1] || html.match(rev)?.[1] || '').trim();
    };
    const titleTag = (html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1] || '').trim();
    const title = pickMeta('property', 'og:title') || pickMeta('name', 'twitter:title') || titleTag || fallback.title;
    const description = pickMeta('property', 'og:description') || pickMeta('name', 'description') || fallback.description;
    let image = pickMeta('property', 'og:image') || pickMeta('name', 'twitter:image') || null;
    if (image && !/^https?:\/\//i.test(image)) {
      try { image = new URL(image, parsed.origin).href; } catch { image = null; }
    }

    return res.json({
      url: parsed.href,
      domain: fallback.domain,
      title: title.slice(0, 140),
      description: description.slice(0, 220),
      image
    });
  } catch {
    return res.json(fallback);
  }
}));

// 7. Edit Message (own message within 15-minute window — Point 26)
router.patch('/messages/:id', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.senderId !== req.user.id) {
    return res.status(403).json({ error: 'You can only edit your own messages.' });
  }
  if (msg.deletedForAll || msg.deletedByModerator) {
    return res.status(400).json({ error: 'Deleted messages cannot be edited.' });
  }
  const ageMs = Date.now() - new Date(msg.timestamp || msg.createdAt).getTime();
  if (ageMs > EDIT_WINDOW_MS) {
    return res.status(400).json({ error: 'Messages can only be edited within 15 minutes of sending.' });
  }

  const nextContent = String(req.body?.content || '').trim();
  if (!nextContent || nextContent.length > 5000) {
    return res.status(422).json({ error: 'Message content must be between 1 and 5000 characters.' });
  }

  const previousContent = msg.content;
  await msg.update({ content: nextContent, editedAt: new Date() });

  await recordChatAudit({
    actor: req.user,
    action: 'edit',
    messageId: msg.id,
    conversationId: msg.recipientId,
    details: { before: previousContent.slice(0, 200), after: nextContent.slice(0, 200) }
  });

  emitMessageUpdateToConversation(msg);
  res.json(serializeMessage(msg, req.user.id));
}));

// 8. Delete Message (scope: 'me' | 'everyone' | 'moderator' — Points 27, 28, 89)
router.delete('/messages/:id', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });

  const scope = String(req.query.scope || req.body?.scope || 'me');
  const reason = String(req.body?.reason || '').trim().slice(0, 250);

  if (scope === 'moderator') {
    if (!['admin', 'teacher'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Moderator privileges required.' });
    }
    await msg.update({
      deletedForAll: true,
      deletedByModerator: true,
      moderatorReason: reason || 'Removed for policy violation',
      pinnedAt: null,
      pinnedById: null
    });
    await recordChatAudit({
      actor: req.user,
      action: 'moderator_delete',
      messageId: msg.id,
      conversationId: msg.recipientId,
      details: { reason: reason || 'Removed for policy violation', originalSenderId: msg.senderId }
    });
    emitMessageUpdateToConversation(msg);
    return res.json(serializeMessage(msg, req.user.id));
  }

  if (scope === 'everyone') {
    if (msg.senderId !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'You can only delete your own messages for everyone.' });
    }
    await msg.update({
      deletedForAll: true,
      pinnedAt: null,
      pinnedById: null
    });
    await recordChatAudit({
      actor: req.user,
      action: 'delete_all',
      messageId: msg.id,
      conversationId: msg.recipientId,
      details: { originalSenderId: msg.senderId }
    });
    emitMessageUpdateToConversation(msg);
    return res.json(serializeMessage(msg, req.user.id));
  }

  // Default: Delete for me only (reversible within undo window!)
  const list = safeJsonParse(msg.deletedForUserIdsJson, []);
  if (!list.includes(req.user.id)) {
    list.push(req.user.id);
    await msg.update({ deletedForUserIdsJson: JSON.stringify(list) });
  }
  const io = getChatIO();
  if (io) {
    io.to(req.user.id).emit('messageDeletedForMe', { messageId: msg.id });
  }
  res.json({ success: true, messageId: msg.id, scope: 'me' });
}));

// 8b. Restore "Delete for me" (5-second Undo snackbar — Point 29)
router.post('/messages/:id/restore-for-me', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  const list = safeJsonParse(msg.deletedForUserIdsJson, []).filter((uid) => uid !== req.user.id);
  await msg.update({ deletedForUserIdsJson: JSON.stringify(list) });
  res.json(serializeMessage(msg, req.user.id));
}));

// 9. Toggle Reaction on Message (Points 23-25)
router.post('/messages/:id/react', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deletedForAll || msg.deletedByModerator) {
    return res.status(400).json({ error: 'Cannot react to a deleted message.' });
  }
  const emoji = String(req.body?.emoji || '').trim();
  if (!emoji || emoji.length > 16) {
    return res.status(422).json({ error: 'Valid emoji required.' });
  }

  const reactions = safeJsonParse(msg.reactionsJson, {});
  const current = Array.isArray(reactions[emoji]) ? reactions[emoji] : [];
  const existsIdx = current.findIndex((r) => r.userId === req.user.id);
  if (existsIdx >= 0) {
    current.splice(existsIdx, 1);
    if (current.length === 0) delete reactions[emoji];
    else reactions[emoji] = current;
  } else {
    reactions[emoji] = [
      ...current,
      { userId: req.user.id, userName: req.user.name, at: new Date().toISOString() }
    ];
  }

  await msg.update({ reactionsJson: JSON.stringify(reactions) });
  emitMessageUpdateToConversation(msg);
  res.json(serializeMessage(msg, req.user.id));
}));

// 10. Toggle Star Message (Point 32)
router.post('/messages/:id/star', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  const starred = safeJsonParse(msg.starredByUserIdsJson, []);
  const next = starred.includes(req.user.id)
    ? starred.filter((id) => id !== req.user.id)
    : [...starred, req.user.id];
  await msg.update({ starredByUserIdsJson: JSON.stringify(next) });
  res.json(serializeMessage(msg, req.user.id));
}));

// 11. Toggle Pin Message in Conversation (Point 33)
router.post('/messages/:id/pin', asyncRoute(async (req, res) => {
  const msg = await Message.findByPk(req.params.id);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });
  if (msg.deletedForAll || msg.deletedByModerator) {
    return res.status(400).json({ error: 'Cannot pin a deleted message.' });
  }

  const isAlreadyPinned = Boolean(msg.pinnedAt);
  if (!isAlreadyPinned) {
    // Unpin previous pinned message in the same conversation
    const scopeWhere = isGroupConversationId(msg.recipientId)
      ? { recipientId: msg.recipientId, pinnedAt: { [Op.ne]: null } }
      : {
          pinnedAt: { [Op.ne]: null },
          [Op.or]: [
            { senderId: msg.senderId, recipientId: msg.recipientId },
            { senderId: msg.recipientId, recipientId: msg.senderId }
          ]
        };
    const prevPinned = await Message.findAll({ where: scopeWhere });
    for (const old of prevPinned) {
      await old.update({ pinnedAt: null, pinnedById: null });
      emitMessageUpdateToConversation(old);
    }
    await msg.update({ pinnedAt: new Date(), pinnedById: req.user.id });
  } else {
    await msg.update({ pinnedAt: null, pinnedById: null });
  }

  emitMessageUpdateToConversation(msg);
  res.json(serializeMessage(msg, req.user.id));
}));

// 12. Mark Messages Read (respecting Privacy setting + Cross-Device Sync — Points 35, 52, 57, 59, 60)
router.post('/messages/read', asyncRoute(async (req, res) => {
  const { conversationId, messageIds = [] } = req.body || {};
  if (!conversationId) return res.status(400).json({ error: 'conversationId required.' });

  const account = await User.findByPk(req.user.id, { attributes: ['id', 'name', 'chatPrivacyJson'] });
  const privacy = parseChatPrivacy(account);

  // Always clear markedUnread preference across devices
  await ChatPreference.upsert({
    userId: req.user.id,
    conversationId,
    markedUnread: false
  }).catch(() => {});

  const io = getChatIO();
  if (io) {
    io.to(req.user.id).emit('conversationReadSync', { conversationId, at: new Date().toISOString() });
  }

  if (!privacy.readReceipts) {
    return res.json({ success: true, readReceiptsEnabled: false, updated: 0 });
  }

  const where = Array.isArray(messageIds) && messageIds.length > 0
    ? { id: { [Op.in]: messageIds }, senderId: { [Op.ne]: req.user.id } }
    : isGroupConversationId(conversationId)
      ? { recipientId: conversationId, senderId: { [Op.ne]: req.user.id } }
      : { senderId: conversationId, recipientId: req.user.id };

  const candidates = await Message.findAll({ where, order: [['timestamp', 'DESC']], limit: 80 });
  const nowIso = new Date().toISOString();
  const updatedIds = [];

  for (const msg of candidates) {
    const readBy = safeJsonParse(msg.readByJson, []);
    if (readBy.some((r) => r.userId === req.user.id)) continue;
    const deliveredTo = safeJsonParse(msg.deliveredToJson, []);
    if (!deliveredTo.some((d) => d.userId === req.user.id)) {
      deliveredTo.push({ userId: req.user.id, userName: account.name, at: nowIso });
    }
    readBy.push({ userId: req.user.id, userName: account.name, at: nowIso });
    await msg.update({
      deliveredToJson: JSON.stringify(deliveredTo),
      readByJson: JSON.stringify(readBy)
    });
    updatedIds.push(msg.id);
    emitMessageUpdateToConversation(msg);
  }

  res.json({ success: true, readReceiptsEnabled: true, updated: updatedIds.length });
}));

// 13. Forward Messages to One or More Targets (Points 31, 34)
router.post('/messages/forward', asyncRoute(async (req, res) => {
  const { messageIds = [], targetConversationIds = [] } = req.body || {};
  if (!Array.isArray(messageIds) || !messageIds.length || !Array.isArray(targetConversationIds) || !targetConversationIds.length) {
    return res.status(422).json({ error: 'Choose at least one message and one recipient.' });
  }

  const sender = await User.findByPk(req.user.id);
  const sources = await Message.findAll({
    where: { id: { [Op.in]: messageIds } },
    order: [['timestamp', 'ASC']]
  });
  const created = [];

  for (const targetId of targetConversationIds.slice(0, 10)) {
    let allowed = false;
    if (isGroupConversationId(targetId)) {
      const check = await canUserAccessChannel(sender, targetId, { forSending: true });
      allowed = check.allowed;
    } else {
      const recipient = await User.findByPk(targetId);
      allowed = Boolean(recipient && canDirectMessage(sender, recipient));
    }
    if (!allowed) continue;

    for (const src of sources) {
      if (src.deletedForAll || src.deletedByModerator) continue;
      const copy = await Message.create({
        senderId: sender.id,
        senderName: sender.name,
        recipientId: targetId,
        content: src.content,
        messageType: src.messageType || 'text',
        attachmentsJson: src.attachmentsJson || null,
        linkPreviewJson: src.linkPreviewJson || null,
        forwarded: true,
        timestamp: new Date()
      });
      created.push(serializeMessage(copy, sender.id));
      emitNewMessageToConversation(copy);
    }
  }

  res.status(201).json({ success: true, count: created.length, messages: created });
}));

// 14. Conversation Preferences (Pin max 3, Mute, Archive, Mark Unread, Clear, Block, Drafts, Sound)
router.get('/preferences', asyncRoute(async (req, res) => {
  const [prefs, account] = await Promise.all([
    ChatPreference.findAll({ where: { userId: req.user.id } }),
    User.findByPk(req.user.id, { attributes: ['id', 'chatPrivacyJson'] })
  ]);
  const map = {};
  prefs.forEach((p) => {
    const plain = p.get({ plain: true });
    map[plain.conversationId] = plain;
  });
  res.json({
    preferences: map,
    privacy: parseChatPrivacy(account)
  });
}));

router.put('/preferences/:conversationId', asyncRoute(async (req, res) => {
  const { conversationId } = req.params;
  const body = req.body || {};

  let pref = await ChatPreference.findOne({
    where: { userId: req.user.id, conversationId }
  });

  // Enforce max 3 pinned conversations (Point 73)
  if (body.isPinned === true && !pref?.isPinned) {
    const pinnedCount = await ChatPreference.count({
      where: { userId: req.user.id, isPinned: true }
    });
    if (pinnedCount >= 3) {
      return res.status(422).json({ error: 'You can pin up to 3 conversations. Unpin one first.' });
    }
  }

  // Enforce role rules for blocking (Point 78)
  if (body.isBlocked === true && !isGroupConversationId(conversationId)) {
    const target = await User.findByPk(conversationId, { attributes: ['id', 'role'] });
    if (target && !canUserBlockTarget(req.user.role, target.role)) {
      return res.status(403).json({ error: `You cannot block a ${target.role} account.` });
    }
  }

  const updates = {};
  if (body.isPinned !== undefined) {
    updates.isPinned = Boolean(body.isPinned);
    updates.pinnedAt = body.isPinned ? new Date() : null;
  }
  if (body.mutedUntil !== undefined) {
    updates.mutedUntil = body.mutedUntil ? new Date(body.mutedUntil) : null;
  }
  if (body.isArchived !== undefined) updates.isArchived = Boolean(body.isArchived);
  if (body.markedUnread !== undefined) updates.markedUnread = Boolean(body.markedUnread);
  if (body.clearChat === true) updates.clearedAt = new Date();
  if (body.isBlocked !== undefined) updates.isBlocked = Boolean(body.isBlocked);
  if (['default', 'on', 'off'].includes(body.soundOverride)) updates.soundOverride = body.soundOverride;
  if (body.draftText !== undefined) updates.draftText = body.draftText ? String(body.draftText).slice(0, 5000) : null;

  if (pref) {
    await pref.update(updates);
  } else {
    pref = await ChatPreference.create({
      userId: req.user.id,
      conversationId,
      ...updates
    });
  }

  const plain = pref.get({ plain: true });
  const io = getChatIO();
  if (io) {
    io.to(req.user.id).emit('chatPrefsUpdated', { conversationId, preference: plain });
  }
  res.json(plain);
}));

// 15. User Chat Privacy Settings (Read Receipts & Last Seen — Point 59)
router.put('/privacy', asyncRoute(async (req, res) => {
  const account = await User.findByPk(req.user.id);
  if (!account) return res.status(404).json({ error: 'User not found.' });
  const current = parseChatPrivacy(account);
  const next = {
    readReceipts: req.body?.readReceipts !== undefined ? Boolean(req.body.readReceipts) : current.readReceipts,
    lastSeen: req.body?.lastSeen !== undefined ? Boolean(req.body.lastSeen) : current.lastSeen
  };
  await account.update({ chatPrivacyJson: JSON.stringify(next) });
  res.json({ success: true, privacy: next });
}));

// 16. Report Message (Point 83)
router.post('/report', asyncRoute(async (req, res) => {
  const { messageId, reason = 'other', notes = '' } = req.body || {};
  const msg = await Message.findByPk(messageId);
  if (!msg) return res.status(404).json({ error: 'Message not found.' });

  const validReasons = new Set(['harassment', 'inappropriate', 'spam', 'other']);
  const cleanReason = validReasons.has(reason) ? reason : 'other';

  const report = await ChatReport.create({
    messageId: msg.id,
    conversationId: msg.recipientId,
    reporterId: req.user.id,
    reportedUserId: msg.senderId,
    reason: cleanReason,
    notes: String(notes || '').trim().slice(0, 1000) || null,
    messageExcerpt: String(msg.content || '').slice(0, 400),
    status: 'open'
  });

  await recordChatAudit({
    actor: req.user,
    action: 'report',
    messageId: msg.id,
    conversationId: msg.recipientId,
    details: { reason: cleanReason, reportedUserId: msg.senderId }
  });

  const admins = await User.findAll({ where: { role: 'admin' }, attributes: ['id'] });
  if (admins.length > 0) {
    await Notification.bulkCreate(
      admins.map((admin) => ({
        userId: admin.id,
        title: `Chat Message Reported (${cleanReason})`,
        message: `${req.user.name} reported a message from ${msg.senderName}.`,
        type: 'system',
        link: '#/chat'
      }))
    ).catch(() => {});
  }

  res.status(201).json({ success: true, report });
}));

// 17. Admin Audit Log & Reports (Points 83, 84, 88)
router.get('/admin/audit', asyncRoute(async (req, res) => {
  if (!['admin', 'ceo'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  const [logs, reports] = await Promise.all([
    ChatAuditLog.findAll({ order: [['createdAt', 'DESC']], limit: 100 }),
    ChatReport.findAll({ order: [['createdAt', 'DESC']], limit: 100 })
  ]);
  res.json({
    logs: logs.map((l) => {
      const p = l.get({ plain: true });
      return { ...p, details: safeJsonParse(p.detailsJson, {}) };
    }),
    reports: reports.map((r) => r.get({ plain: true }))
  });
}));

router.patch('/admin/reports/:id', asyncRoute(async (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  const report = await ChatReport.findByPk(req.params.id);
  if (!report) return res.status(404).json({ error: 'Report not found.' });
  const status = ['open', 'reviewed', 'dismissed'].includes(req.body?.status) ? req.body.status : 'reviewed';
  await report.update({ status, reviewedById: req.user.id });
  res.json(report.get({ plain: true }));
}));

export default router;
