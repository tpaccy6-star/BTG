import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Bell,
  BellOff,
  Check,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Forward,
  Info,
  Link2,
  Lock,
  Palette,
  Pin,
  Reply,
  RotateCw,
  Share2,
  Shield,
  ShieldAlert,
  SlidersHorizontal,
  Star,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { FullEmojiPicker, QuickReactionBar } from './EmojiPickerPopover';
import {
  EDIT_WINDOW_MS,
  canUserBlock,
  formatFileSize,
  formatLastSeen,
  formatMessageTime,
  isImageAttachment,
  isMuteActive,
  isPdfAttachment
} from './chatUtils';

// 1. Message Context Menu + Quick Reaction Bar (Points 21, 23, 26-35, 83, 89)
export function MessageContextMenu({
  message,
  position,
  currentUser,
  userRole,
  onClose,
  onReact,
  onReply,
  onCopy,
  onForward,
  onStar,
  onPin,
  onEdit,
  onDelete,
  onInfo,
  onReport,
  onEnterMultiSelect
}) {
  const [showFullEmoji, setShowFullEmoji] = useState(false);
  if (!message) return null;

  const isMine = message.senderId === currentUser.id;
  const isDeleted = Boolean(message.deletedForAll || message.deletedByModerator);
  const canEdit =
    isMine &&
    !isDeleted &&
    message.messageType === 'text' &&
    Date.now() - new Date(message.timestamp).getTime() <= EDIT_WINDOW_MS;
  const isModerator = ['admin', 'teacher'].includes(userRole);

  const myActiveEmojis = Object.entries(message.reactions || {})
    .filter(([, list]) => Array.isArray(list) && list.some((u) => u.userId === currentUser.id))
    .map(([e]) => e);

  const isCompactMobile = typeof window !== 'undefined' && window.innerWidth < 640;
  const safeLeft = Math.max(12, Math.min((position?.x || 120) - 90, window.innerWidth - 260));
  const safeTop = Math.max(12, Math.min(position?.y || 120, window.innerHeight - 380));

  const actionBtn =
    'w-full px-4 sm:px-3.5 py-3 sm:py-2.5 min-h-[44px] sm:min-h-0 text-left text-sm flex items-center gap-3 hover:bg-slate-100 dark:hover:bg-[#2a3942] transition-colors text-slate-800 dark:text-slate-100';

  return (
    <div
      className={`fixed inset-0 z-[75] ${isCompactMobile ? 'bg-black/45 flex flex-col justify-end p-3 pb-safe' : ''}`}
      onClick={onClose}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        className={isCompactMobile ? 'w-full flex flex-col items-center gap-2 max-h-[85dvh]' : 'fixed flex flex-col gap-2'}
        style={isCompactMobile ? undefined : { left: safeLeft, top: safeTop }}
        onClick={(e) => e.stopPropagation()}
      >
        {!isDeleted && (
          <QuickReactionBar
            activeEmojis={myActiveEmojis}
            onSelect={(emoji) => {
              onReact(message.id, emoji);
              onClose();
            }}
            onOpenFullPicker={() => setShowFullEmoji((prev) => !prev)}
          />
        )}

        {showFullEmoji ? (
          <FullEmojiPicker
            onSelect={(emoji) => {
              onReact(message.id, emoji);
              onClose();
            }}
          />
        ) : (
          <div
            className={`${
              isCompactMobile ? 'w-full max-h-[60dvh] overflow-y-auto' : 'w-56'
            } rounded-2xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] shadow-2xl py-1.5 overflow-hidden`}
            role="menu"
            aria-label="Message actions"
          >
            {!isDeleted && (
              <>
                <button type="button" className={actionBtn} onClick={() => { onReply(message); onClose(); }}>
                  <Reply className="w-4 h-4 text-slate-500" /> Reply
                </button>
                {message.content && (
                  <button type="button" className={actionBtn} onClick={() => { onCopy(message); onClose(); }}>
                    <Copy className="w-4 h-4 text-slate-500" /> Copy text
                  </button>
                )}
                <button type="button" className={actionBtn} onClick={() => { onForward([message]); onClose(); }}>
                  <Forward className="w-4 h-4 text-slate-500" /> Forward
                </button>
                <button type="button" className={actionBtn} onClick={() => { onStar(message); onClose(); }}>
                  <Star className={`w-4 h-4 ${message.starred ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`} />
                  {message.starred ? 'Unstar message' : 'Star message'}
                </button>
                <button type="button" className={actionBtn} onClick={() => { onPin(message); onClose(); }}>
                  <Pin className="w-4 h-4 text-slate-500" />
                  {message.pinnedAt ? 'Unpin message' : 'Pin message'}
                </button>
                {canEdit && (
                  <button type="button" className={actionBtn} onClick={() => { onEdit(message); onClose(); }}>
                    <Edit3 className="w-4 h-4 text-slate-500" /> Edit message
                  </button>
                )}
                <button type="button" className={actionBtn} onClick={() => { onEnterMultiSelect(message.id); onClose(); }}>
                  <CheckSquare className="w-4 h-4 text-slate-500" /> Select messages
                </button>
                <button type="button" className={actionBtn} onClick={() => { onInfo(message); onClose(); }}>
                  <Info className="w-4 h-4 text-slate-500" /> Message info
                </button>
              </>
            )}

            {!isMine && !isDeleted && (
              <button
                type="button"
                className="w-full px-3.5 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-amber-50 dark:hover:bg-amber-950/30 text-amber-700 dark:text-amber-300"
                onClick={() => { onReport(message); onClose(); }}
              >
                <Flag className="w-4 h-4" /> Report message
              </button>
            )}

            <button
              type="button"
              className="w-full px-3.5 py-2.5 text-left text-sm flex items-center gap-3 hover:bg-rose-50 dark:hover:bg-rose-950/30 text-rose-600 dark:text-rose-400"
              onClick={() => { onDelete(message, isModerator && !isMine ? 'moderator' : 'ask'); onClose(); }}
            >
              <Trash2 className="w-4 h-4" /> Delete
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// 2. Reaction Details Modal (Point 25)
export function ReactionDetailsModal({ message, currentUserId, onToggleReaction, onClose }) {
  if (!message) return null;
  const entries = Object.entries(message.reactions || {}).filter(([, u]) => Array.isArray(u) && u.length > 0);
  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 dark:border-[#2a3942]">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Message Reactions</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2a3942]">
          {entries.map(([emoji, users]) => (
            <div key={emoji} className="p-3 space-y-2">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {emoji} · {users.length}
              </div>
              {users.map((u) => (
                <div key={`${emoji}-${u.userId}`} className="flex items-center justify-between text-sm">
                  <span className="text-slate-800 dark:text-slate-100 font-medium">
                    {u.userId === currentUserId ? 'You' : u.userName}
                  </span>
                  {u.userId === currentUserId && (
                    <button
                      type="button"
                      onClick={() => onToggleReaction(message.id, emoji)}
                      className="text-xs text-rose-600 dark:text-rose-400 font-semibold hover:underline"
                    >
                      Remove
                    </button>
                  )}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// 3. Delete Message Modal (Points 27, 28, 89)
export function DeleteMessageModal({ message, currentUserId, userRole, onDeleteScope, onClose }) {
  const [modReason, setModReason] = useState('Violates community guidelines');
  if (!message) return null;
  const isMine = message.senderId === currentUserId;
  const isModerator = ['admin', 'teacher'].includes(userRole);
  const canDeleteForEveryone = isMine && !message.deletedForAll && !message.deletedByModerator;

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Delete message?</h3>
        <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
          {message.content || 'Attachment'}
        </p>

        <div className="space-y-2">
          <button
            type="button"
            onClick={() => { onDeleteScope(message, 'me'); onClose(); }}
            className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-[#2a3942] hover:bg-slate-200 dark:hover:bg-[#374248] text-sm font-bold text-slate-800 dark:text-slate-100 text-left"
          >
            Delete for me
            <span className="block text-[11px] font-normal opacity-75">Removes it only from your view</span>
          </button>

          {canDeleteForEveryone && (
            <button
              type="button"
              onClick={() => { onDeleteScope(message, 'everyone'); onClose(); }}
              className="w-full py-2.5 px-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-sm font-bold text-rose-700 dark:text-rose-300 text-left"
            >
              Delete for everyone
              <span className="block text-[11px] font-normal opacity-80">Replaces with "This message was deleted"</span>
            </button>
          )}

          {isModerator && !message.deletedByModerator && (
            <div className="p-3 rounded-xl border border-amber-300/60 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-950/25 space-y-2">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" /> Moderator removal (logged to Audit)
              </p>
              <input
                type="text"
                value={modReason}
                onChange={(e) => setModReason(e.target.value)}
                placeholder="Reason for removal"
                className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-[#111b21] border border-amber-300 dark:border-amber-500/40 text-xs text-slate-800 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => { onDeleteScope(message, 'moderator', modReason); onClose(); }}
                className="w-full py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold"
              >
                Remove as Moderator
              </button>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2 rounded-xl border border-slate-200 dark:border-[#374248] text-xs font-bold text-slate-600 dark:text-slate-300"
        >
          Cancel
        </button>
      </div>
    </div>
  );
}

// 4. Forward Modal (Points 31, 34)
export function ForwardModal({ messagesToForward, targets, onConfirmForward, onClose }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [search, setSearch] = useState('');
  const [sending, setSending] = useState(false);

  if (!messagesToForward || messagesToForward.length === 0) return null;

  const filtered = targets.filter((t) =>
    t.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  const toggle = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSend = async () => {
    if (!selectedIds.length || sending) return;
    setSending(true);
    try {
      await onConfirmForward(messagesToForward.map((m) => m.id), selectedIds);
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
              Forward {messagesToForward.length} message{messagesToForward.length > 1 ? 's' : ''}
            </h3>
            <p className="text-[11px] text-slate-500">Select one or more chats</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 border-b border-slate-100 dark:border-[#2a3942]">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search contacts or cohorts..."
            className="w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-[#111b21] text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2a3942]">
          {filtered.map((t) => {
            const checked = selectedIds.includes(t.id);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => toggle(t.id)}
                className="w-full px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 dark:hover:bg-[#2a3942] text-left"
              >
                <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${
                  checked ? 'bg-[#00a884] border-[#00a884] text-white' : 'border-slate-300 dark:border-slate-600'
                }`}>
                  {checked && <Check className="w-3.5 h-3.5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">{t.name}</p>
                  <p className="text-[11px] text-slate-500 capitalize">{t.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <span className="text-xs text-slate-500">{selectedIds.length} selected</span>
          <button
            type="button"
            disabled={!selectedIds.length || sending}
            onClick={handleSend}
            className="px-4 py-2 rounded-xl bg-[#00a884] hover:bg-[#008f72] text-white text-xs font-bold disabled:opacity-40"
          >
            {sending ? 'Forwarding...' : 'Forward'}
          </button>
        </div>
      </div>
    </div>
  );
}

// 5. Message Info Drawer (Points 35, 57)
export function MessageInfoDrawer({ message, onClose }) {
  if (!message) return null;
  const readBy = Array.isArray(message.readBy) ? message.readBy : [];
  const deliveredTo = Array.isArray(message.deliveredTo) ? message.deliveredTo : [];

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-sm bg-white dark:bg-[#111b21] h-full shadow-2xl border-l border-slate-200 dark:border-[#2a3942] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">Message Info</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-5 overflow-y-auto flex-1">
          <div className="p-3 rounded-xl bg-slate-100 dark:bg-[#202c33] text-sm text-slate-800 dark:text-slate-100">
            <p className="whitespace-pre-wrap break-words">{message.content || 'Attachment'}</p>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Sent {new Date(message.timestamp).toLocaleString()}
              {message.editedAt ? ` · Edited ${formatMessageTime(message.editedAt)}` : ''}
            </p>
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-sky-600 dark:text-sky-400 flex items-center gap-1.5 mb-2">
              <CheckCheck className="w-4 h-4" /> Read by ({readBy.length})
            </h4>
            {readBy.length === 0 ? (
              <p className="text-xs text-slate-500">Not read yet (or read receipts are off).</p>
            ) : (
              <div className="space-y-2">
                {readBy.map((r) => (
                  <div key={r.userId} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-[#202c33]">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{r.userName || r.userId}</span>
                    <span className="text-slate-500 tabular-nums">{new Date(r.at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2">
              <Check className="w-4 h-4" /> Delivered to ({deliveredTo.length})
            </h4>
            {deliveredTo.length === 0 ? (
              <p className="text-xs text-slate-500">Awaiting delivery.</p>
            ) : (
              <div className="space-y-2">
                {deliveredTo.map((d) => (
                  <div key={d.userId} className="flex items-center justify-between text-xs py-1.5 border-b border-slate-100 dark:border-[#202c33]">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{d.userName || d.userId}</span>
                    <span className="text-slate-500 tabular-nums">{new Date(d.at).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// 6. Contact / Group Info Drawer + Shared Media/Docs/Links Tabs + Actions (Points 73-81, 84, 87, 99)
export function ConversationInfoDrawer({
  open,
  onClose,
  conversationId,
  contact,
  cohortChannel,
  channelSetting,
  isOnline,
  messages,
  preference,
  currentUser,
  userRole,
  onUpdatePreference,
  onClearChat,
  onUpdateChannelSettings,
  onOpenImageLightbox,
  onOpenExternalLink
}) {
  const [activeTab, setActiveTab] = useState('overview');
  const [confirmAction, setConfirmAction] = useState(null); // 'clear' | 'block'
  const [showMuteMenu, setShowMuteMenu] = useState(false);

  const sharedMedia = useMemo(() => {
    const media = [];
    const docs = [];
    const links = [];
    (messages || []).forEach((m) => {
      if (m.deletedForAll || m.deletedByModerator) return;
      (m.attachments || []).forEach((att) => {
        if (att.kind === 'image' || String(att.mimeType || '').startsWith('image/')) {
          media.push({ ...att, message: m });
        } else if (att.kind !== 'voice') {
          docs.push({ ...att, message: m });
        }
      });
      const urlMatches = String(m.content || '').match(/https?:\/\/[^\s<>"']+/gi) || [];
      urlMatches.forEach((url) => links.push({ url, title: m.linkPreview?.title || url, timestamp: m.timestamp }));
    });
    return { media, docs, links };
  }, [messages]);

  if (!open || !conversationId) return null;

  const isGroup = !contact;
  const isMentorScholarChat = Boolean(
    contact &&
    ((userRole === 'mentor' && ['scholar', 'beneficiary'].includes(contact.role)) ||
      (['scholar', 'beneficiary'].includes(userRole) && contact.role === 'mentor'))
  );
  const canBlock = contact ? canUserBlock(userRole, contact.role) : false;
  const muted = isMuteActive(preference);

  const applyMute = (hours) => {
    const until = hours === null
      ? null
      : hours === 'forever'
        ? new Date('2099-01-01T00:00:00Z').toISOString()
        : new Date(Date.now() + hours * 3600 * 1000).toISOString();
    onUpdatePreference(conversationId, { mutedUntil: until });
    setShowMuteMenu(false);
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/40 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white dark:bg-[#111b21] h-full shadow-2xl border-l border-slate-200 dark:border-[#2a3942] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100">
            {isGroup ? 'Group & Channel Info' : 'Contact Info'}
          </h3>
          <button type="button" onClick={onClose} aria-label="Close drawer" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Profile Banner */}
        <div className="p-5 text-center border-b border-slate-100 dark:border-[#2a3942]">
          <div className="w-16 h-16 mx-auto rounded-full bg-gradient-to-br from-[#1a365f] to-[#00a884] text-white font-bold text-xl flex items-center justify-center overflow-hidden shadow-md">
            {contact?.avatarUrl ? (
              <img src={contact.avatarUrl} alt={contact.name} className="w-full h-full object-cover" />
            ) : (
              contact?.initials || (cohortChannel ? cohortChannel.name.slice(0, 2).toUpperCase() : 'GR')
            )}
          </div>
          <h4 className="mt-2.5 text-base font-bold text-slate-900 dark:text-slate-100">
            {contact?.name || cohortChannel?.name || (conversationId === 'group-all' ? 'Community Group' : 'Official Announcements')}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize">
            {contact
              ? `${contact.role}${contact.university ? ` · ${contact.university}` : ''}`
              : cohortChannel
                ? `${cohortChannel.memberCount || 0} members${cohortChannel.university ? ` · ${cohortChannel.university}` : ''}`
                : conversationId === 'announcements-readonly'
                  ? 'Read-only Announcements · Only admins post'
                  : 'Rise Her Community Channel'}
          </p>
          {contact && (
            <p className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
              {isOnline ? 'Online now' : formatLastSeen(contact.lastSeenAt)}
            </p>
          )}
        </div>

        {/* Tabs: Overview / Media / Docs / Links (Point 80) */}
        <div className="flex border-b border-slate-100 dark:border-[#2a3942] text-[11px] sm:text-xs font-bold overflow-x-auto">
          {[
            { id: 'overview', label: 'Overview' },
            { id: 'media', label: `Media (${sharedMedia.media.length})` },
            { id: 'docs', label: `Docs (${sharedMedia.docs.length})` },
            { id: 'links', label: `Links (${sharedMedia.links.length})` }
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 py-2.5 border-b-2 transition-colors ${
                activeTab === tab.id
                  ? 'border-[#00a884] text-[#008069] dark:text-[#25d366]'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {activeTab === 'overview' && (
            <>
              {/* Safeguarding transparent notice for mentor <-> scholar chats (Point 84) */}
              {isMentorScholarChat && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/50 text-xs text-sky-900 dark:text-sky-100 flex gap-2.5">
                  <Shield className="w-4 h-4 shrink-0 text-sky-600 dark:text-sky-400 mt-0.5" />
                  <div>
                    <p className="font-bold">Rise Her Safeguarding Protection</p>
                    <p className="opacity-85 mt-0.5 leading-relaxed">
                      To keep scholars and mentors safe, messages containing concerning safety keywords may automatically notify designated Generation Rise staff.
                    </p>
                  </div>
                </div>
              )}

              {/* Contact Metadata (Point 79) */}
              {contact && (
                <div className="rounded-xl bg-slate-50 dark:bg-[#202c33] p-3.5 space-y-2 text-xs">
                  {contact.cohortName && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Cohort</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{contact.cohortName}</span>
                    </div>
                  )}
                  {contact.assignedMentorName && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Assigned Mentor</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{contact.assignedMentorName}</span>
                    </div>
                  )}
                  {contact.yearLevel && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Level / Title</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-100">{contact.yearLevel}</span>
                    </div>
                  )}
                  {contact.bio && (
                    <p className="pt-1 border-t border-slate-200/70 dark:border-[#2a3942] text-slate-600 dark:text-slate-300">
                      {contact.bio}
                    </p>
                  )}
                </div>
              )}

              {/* Group Members (Point 81) */}
              {cohortChannel?.members?.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" /> Members ({cohortChannel.members.length})
                  </h5>
                  <div className="rounded-xl border border-slate-200 dark:border-[#2a3942] divide-y divide-slate-100 dark:divide-[#202c33] max-h-48 overflow-y-auto">
                    {cohortChannel.members.map((m) => (
                      <div key={m.id} className="px-3 py-2 flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">{m.name}</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-[#2a3942] text-[10px] font-bold capitalize text-slate-600 dark:text-slate-300">
                          {m.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Admin Slow Mode / Read-only Controls (Points 87, 90) */}
              {isGroup && userRole === 'admin' && (
                <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/40 space-y-2.5 text-xs">
                  <p className="font-bold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5" /> Admin Channel Moderation
                  </p>
                  <div className="flex items-center justify-between">
                    <span>Slow mode cooldown</span>
                    <select
                      value={channelSetting?.slowModeSeconds || 0}
                      onChange={(e) => onUpdateChannelSettings(conversationId, { slowModeSeconds: Number(e.target.value) })}
                      className="px-2 py-1 rounded-lg bg-white dark:bg-[#111b21] border border-slate-300 dark:border-[#374248] text-xs font-semibold"
                    >
                      <option value={0}>Off</option>
                      <option value={5}>5 seconds</option>
                      <option value={15}>15 seconds</option>
                      <option value={30}>30 seconds</option>
                      <option value={60}>1 minute</option>
                    </select>
                  </div>
                  <label className="flex items-center justify-between cursor-pointer">
                    <span>Only admins can send messages</span>
                    <input
                      type="checkbox"
                      checked={Boolean(channelSetting?.readOnly || conversationId === 'announcements-readonly')}
                      disabled={conversationId === 'announcements-readonly'}
                      onChange={(e) => onUpdateChannelSettings(conversationId, { readOnly: e.target.checked })}
                      className="rounded"
                    />
                  </label>
                </div>
              )}

              {/* Quick Conversation Actions (Points 73-78, 99) */}
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => onUpdatePreference(conversationId, { isPinned: !preference?.isPinned })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center justify-between text-xs font-semibold"
                >
                  <span className="flex items-center gap-2.5"><Pin className="w-4 h-4 text-slate-500" /> {preference?.isPinned ? 'Unpin chat' : 'Pin chat to top (max 3)'}</span>
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => muted ? applyMute(null) : setShowMuteMenu((p) => !p)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center justify-between text-xs font-semibold"
                  >
                    <span className="flex items-center gap-2.5">
                      {muted ? <BellOff className="w-4 h-4 text-amber-500" /> : <Bell className="w-4 h-4 text-slate-500" />}
                      {muted ? 'Unmute notifications' : 'Mute notifications'}
                    </span>
                  </button>
                  {showMuteMenu && (
                    <div className="mt-1.5 p-2 rounded-xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] flex gap-1.5">
                      <button type="button" onClick={() => applyMute(8)} className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2a3942] text-xs font-bold">8 hours</button>
                      <button type="button" onClick={() => applyMute(168)} className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2a3942] text-xs font-bold">1 week</button>
                      <button type="button" onClick={() => applyMute('forever')} className="flex-1 py-1.5 rounded-lg bg-slate-100 dark:bg-[#2a3942] text-xs font-bold">Always</button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onUpdatePreference(conversationId, { soundOverride: preference?.soundOverride === 'off' ? 'on' : 'off' })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center justify-between text-xs font-semibold"
                >
                  <span className="flex items-center gap-2.5">
                    {preference?.soundOverride === 'off' ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
                    Per-chat message sound: {preference?.soundOverride === 'off' ? 'Off' : 'On'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdatePreference(conversationId, { isArchived: !preference?.isArchived })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center justify-between text-xs font-semibold"
                >
                  <span className="flex items-center gap-2.5"><Archive className="w-4 h-4 text-slate-500" /> {preference?.isArchived ? 'Unarchive chat' : 'Archive chat'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('clear')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center gap-2.5 text-xs font-semibold"
                >
                  <Trash2 className="w-4 h-4" /> Clear chat history (for me)
                </button>

                {canBlock && (
                  <button
                    type="button"
                    onClick={() => {
                      if (preference?.isBlocked) {
                        onUpdatePreference(conversationId, { isBlocked: false });
                      } else {
                        setConfirmAction('block');
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100 dark:hover:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center gap-2.5 text-xs font-semibold"
                  >
                    {preference?.isBlocked ? <UserCheck className="w-4 h-4" /> : <UserX className="w-4 h-4" />}
                    {preference?.isBlocked ? `Unblock ${contact.name}` : `Block ${contact.name}`}
                  </button>
                )}

                {confirmAction && (
                  <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 space-y-2 text-xs">
                    <p className="font-bold text-rose-800 dark:text-rose-200">
                      {confirmAction === 'clear'
                        ? 'Clear all messages in this chat for your view?'
                        : `Block ${contact?.name}? They will not be able to message you until unblocked.`}
                    </p>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (confirmAction === 'clear') onClearChat(conversationId);
                          else onUpdatePreference(conversationId, { isBlocked: true });
                          setConfirmAction(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmAction(null)}
                        className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#202c33] text-slate-700 dark:text-slate-200 font-bold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}

          {activeTab === 'media' && (
            sharedMedia.media.length === 0 ? (
              <p className="text-xs text-center text-slate-500 py-8">No shared photos in this chat yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {sharedMedia.media.map((item, idx) => (
                  <button
                    key={`${item.url}-${idx}`}
                    type="button"
                    onClick={() => onOpenImageLightbox(item.url, item.message)}
                    className="aspect-square rounded-xl overflow-hidden bg-slate-100 dark:bg-[#202c33]"
                  >
                    <img src={item.url} alt={item.name || 'Media'} className="w-full h-full object-cover hover:scale-105 transition-transform" />
                  </button>
                ))}
              </div>
            )
          )}

          {activeTab === 'docs' && (
            sharedMedia.docs.length === 0 ? (
              <p className="text-xs text-center text-slate-500 py-8">No shared documents yet.</p>
            ) : (
              <div className="space-y-2">
                {sharedMedia.docs.map((doc, idx) => {
                  const isPdf = isPdfAttachment(doc);
                  const docName = doc.fileName || doc.name || 'Document';
                  return (
                    <div
                      key={`${doc.url}-${idx}`}
                      onClick={() => {
                        if (isPdf) onOpenImageLightbox?.(doc.url, doc.message);
                      }}
                      className={`flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942] ${
                        isPdf ? 'cursor-pointer' : ''
                      }`}
                    >
                      <div className={`w-9 h-9 rounded-lg flex flex-col items-center justify-center shrink-0 ${
                        isPdf
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                          : 'bg-[#00a884]/15 text-[#00a884]'
                      }`}>
                        <FileText className="w-4 h-4" />
                        {isPdf && <span className="text-[8px] font-black leading-none mt-0.5">PDF</span>}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{docName}</p>
                        <p className="text-[11px] text-slate-500">
                          {isPdf ? 'PDF · Tap to view' : 'Document'}
                          {doc.size ? ` · ${formatFileSize(doc.size)}` : ''}
                        </p>
                      </div>
                      {isPdf && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenImageLightbox?.(doc.url, doc.message);
                          }}
                          aria-label={`Preview ${docName}`}
                          title="Open PDF viewer"
                          className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      )}
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download={docName}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`Download ${docName}`}
                        title="Download"
                        className="p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-500"
                      >
                        <Download className="w-4 h-4" />
                      </a>
                    </div>
                  );
                })}
              </div>
            )
          )}

          {activeTab === 'links' && (
            sharedMedia.links.length === 0 ? (
              <p className="text-xs text-center text-slate-500 py-8">No shared links yet.</p>
            ) : (
              <div className="space-y-2">
                {sharedMedia.links.map((link, idx) => (
                  <button
                    key={`${link.url}-${idx}`}
                    type="button"
                    onClick={() => onOpenExternalLink(link.url)}
                    className="w-full text-left flex items-center gap-3 p-2.5 rounded-xl bg-slate-50 dark:bg-[#202c33] hover:bg-slate-100 dark:hover:bg-[#2a3942]"
                  >
                    <Link2 className="w-4 h-4 text-sky-500 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold truncate">{link.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{link.url}</p>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

// 7. Full-Screen Photo & PDF Media Viewer (Point 47: zoom, rotate, embedded PDF, swipe/prev-next, filmstrip, download, share)
export function MediaViewerLightbox({ images = [], currentIndex = 0, onChangeIndex, onClose }) {
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const touchStartXRef = useRef(null);

  const isOpen = images.length > 0 && currentIndex >= 0;
  const active = isOpen ? (images[currentIndex] || images[0]) : null;
  const isPdf = active ? (active.kind === 'pdf' || isPdfAttachment(active)) : false;

  const goPrev = () => {
    if (images.length <= 1) return;
    setZoom(1);
    setRotation(0);
    onChangeIndex((currentIndex - 1 + images.length) % images.length);
  };

  const goNext = () => {
    if (images.length <= 1) return;
    setZoom(1);
    setRotation(0);
    onChangeIndex((currentIndex + 1) % images.length);
  };

  useEffect(() => {
    setZoom(1);
    setRotation(0);
  }, [currentIndex]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => {
      if (e.key === 'ArrowLeft') goPrev();
      else if (e.key === 'ArrowRight') goNext();
      else if (e.key === 'Escape') onClose?.();
      else if (!isPdf && (e.key === '+' || e.key === '=')) setZoom((z) => Math.min(3.5, Number((z + 0.35).toFixed(2))));
      else if (!isPdf && e.key === '-') setZoom((z) => Math.max(0.5, Number((z - 0.35).toFixed(2))));
      else if (!isPdf && e.key === '0') { setZoom(1); setRotation(0); }
      else if (!isPdf && e.key.toLowerCase() === 'r') setRotation((deg) => (deg + 90) % 360);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, currentIndex, images.length, isPdf]);

  if (!isOpen || !active) return null;

  const fileLabel = active.fileName || active.name || (isPdf ? 'document.pdf' : 'photo');
  const shareUrl = active.url?.startsWith('http') || active.url?.startsWith('blob:')
    ? active.url
    : `${window.location.origin}${active.url}`;

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: fileLabel, url: shareUrl });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
    } catch {
      // ignore cancel
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/95 backdrop-blur-sm flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label={isPdf ? `PDF viewer: ${fileLabel}` : `Photo viewer: ${fileLabel}`}
      onClick={onClose}
    >
      {/* Top Toolbar */}
      <div
        className="px-3 sm:px-5 py-3 flex items-center justify-between gap-3 text-white bg-black/50 border-b border-white/10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isPdf ? 'bg-rose-500/25 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
          }`}>
            {isPdf ? <FileText className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold truncate">{fileLabel}</p>
              <span className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold uppercase shrink-0 ${
                isPdf ? 'bg-rose-500/30 text-rose-200' : 'bg-emerald-500/25 text-emerald-200'
              }`}>
                {isPdf ? 'PDF' : 'Photo'}
              </span>
            </div>
            <p className="text-[11px] text-white/70 truncate">
              {active.senderName || 'Attachment'}
              {' · '}
              {currentIndex + 1} of {images.length}
              {active.size ? ` · ${formatFileSize(active.size)}` : ''}
              {active.caption ? ` · ${active.caption}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {!isPdf && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.35).toFixed(2))))}
                aria-label="Zoom out"
                title="Zoom out (-)"
                className="p-2 rounded-full hover:bg-white/15"
              >
                <ZoomOut className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => { setZoom(1); setRotation(0); }}
                aria-label="Reset zoom"
                title="Reset zoom (0)"
                className="px-2 py-1 rounded-lg hover:bg-white/15 text-xs font-bold tabular-nums hidden sm:inline-flex"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3.5, Number((z + 0.35).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom in (+)"
                className="p-2 rounded-full hover:bg-white/15"
              >
                <ZoomIn className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((deg) => (deg + 90) % 360)}
                aria-label="Rotate photo"
                title="Rotate 90° (R)"
                className="p-2 rounded-full hover:bg-white/15"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </>
          )}

          {isPdf && (
            <a
              href={active.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open PDF in new tab"
              title="Open in new tab"
              className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-4 h-4" />
              <span className="hidden sm:inline">Open tab</span>
            </a>
          )}

          {!active.url?.startsWith('blob:') && (
            <button
              type="button"
              onClick={handleShare}
              aria-label="Share file"
              title="Share"
              className="p-2 rounded-full hover:bg-white/15"
            >
              <Share2 className="w-5 h-5" />
            </button>
          )}
          <a
            href={active.url}
            download={fileLabel}
            aria-label="Download file"
            title="Download"
            className="p-2 rounded-full hover:bg-white/15"
          >
            <Download className="w-5 h-5" />
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media viewer"
            title="Close (Esc)"
            className="p-2 rounded-full hover:bg-white/15"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Media Stage */}
      <div
        className="flex-1 relative flex items-center justify-center overflow-hidden p-3 sm:p-5"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => {
          if (!isPdf && zoom <= 1) {
            touchStartXRef.current = e.touches?.[0]?.clientX ?? null;
          }
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current == null) return;
          const endX = e.changedTouches?.[0]?.clientX;
          const dx = endX - touchStartXRef.current;
          touchStartXRef.current = null;
          if (dx > 55) goPrev();
          else if (dx < -55) goNext();
        }}
        onWheel={(e) => {
          if (isPdf) return;
          if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
            setZoom((z) => {
              const delta = e.deltaY < 0 ? 0.15 : -0.15;
              return Math.max(0.5, Math.min(3.5, Number((z + delta).toFixed(2))));
            });
          }
        }}
      >
        {images.length > 1 && (
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous item"
            className="absolute left-3 sm:left-5 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center shadow-lg"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {isPdf ? (
          <div className="w-full max-w-5xl h-full flex flex-col rounded-2xl overflow-hidden bg-white shadow-2xl border border-white/15">
            <iframe
              key={active.url}
              src={`${active.url}#toolbar=1&navpanes=0&view=FitH`}
              title={fileLabel}
              className="w-full flex-1 border-0 bg-slate-100"
            />
            <div className="px-4 py-2 bg-slate-900 text-slate-300 text-[11px] flex items-center justify-between gap-2">
              <span className="truncate">Viewing PDF inline · Trouble seeing pages on mobile?</span>
              <div className="flex items-center gap-3 shrink-0">
                <a
                  href={active.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#fdc306] font-bold hover:underline"
                >
                  Open full PDF
                </a>
                <a
                  href={active.url}
                  download={fileLabel}
                  className="text-emerald-400 font-bold hover:underline"
                >
                  Download
                </a>
              </div>
            </div>
          </div>
        ) : (
          <img
            src={active.url}
            alt={active.caption || fileLabel}
            onDoubleClick={() => setZoom((z) => (z > 1 ? 1 : 2))}
            style={{ transform: `scale(${zoom}) rotate(${rotation}deg)` }}
            className="max-h-full max-w-full object-contain rounded-xl transition-transform duration-150 select-none cursor-zoom-in"
          />
        )}

        {images.length > 1 && (
          <button
            type="button"
            onClick={goNext}
            aria-label="Next item"
            className="absolute right-3 sm:right-5 z-20 w-11 h-11 rounded-full bg-black/55 hover:bg-black/80 border border-white/15 text-white flex items-center justify-center shadow-lg"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Bottom Thumbnail Filmstrip when multiple photos/PDFs exist */}
      {images.length > 1 && (
        <div
          className="px-4 py-2.5 bg-black/60 border-t border-white/10 flex items-center justify-center gap-2 overflow-x-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {images.map((item, idx) => {
            const itemIsPdf = item.kind === 'pdf' || isPdfAttachment(item);
            const selected = idx === currentIndex;
            return (
              <button
                key={`${item.url}-${idx}`}
                type="button"
                onClick={() => onChangeIndex(idx)}
                title={item.fileName || item.name || (itemIsPdf ? 'PDF' : 'Photo')}
                className={`w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all flex flex-col items-center justify-center ${
                  selected
                    ? 'border-[#fdc306] scale-105 shadow-md'
                    : 'border-white/20 opacity-65 hover:opacity-100'
                } ${itemIsPdf ? 'bg-rose-950/80 text-rose-200' : 'bg-slate-800'}`}
              >
                {itemIsPdf ? (
                  <>
                    <FileText className="w-4 h-4" />
                    <span className="text-[9px] font-black mt-0.5">PDF</span>
                  </>
                ) : (
                  <img src={item.url} alt="" className="w-full h-full object-cover" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export const ImageLightbox = MediaViewerLightbox;

// 8. Report Message Modal (Point 83)
export function ReportMessageModal({ message, onSubmitReport, onClose }) {
  const [reason, setReason] = useState('inappropriate');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!message) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmitReport(message, reason, notes);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Flag className="w-4 h-4 text-amber-500" /> Report Message
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-300">
          Select why you are reporting this message from <strong>{message.senderName}</strong>. Administrators will review it privately.
        </p>

        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'harassment', label: 'Harassment' },
            { id: 'inappropriate', label: 'Inappropriate' },
            { id: 'spam', label: 'Spam' },
            { id: 'other', label: 'Other' }
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setReason(opt.id)}
              className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition-colors ${
                reason === opt.id
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                  : 'border-slate-200 dark:border-[#374248] text-slate-700 dark:text-slate-300'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <textarea
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional note for staff..."
          className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#111b21] border border-slate-200 dark:border-[#374248] text-xs text-slate-800 dark:text-slate-100"
        />

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold disabled:opacity-50"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}

// 9. Admin Audit Log & Safeguarding Reports Drawer (Points 84, 88)
export function AdminAuditDrawer({ open, data, loading, onResolveReport, onClose }) {
  const [tab, setTab] = useState('reports');
  if (!open) return null;

  const logs = data?.logs || [];
  const reports = data?.reports || [];

  return (
    <div className="fixed inset-0 z-[70] bg-black/45 flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-lg bg-white dark:bg-[#111b21] h-full shadow-2xl border-l border-slate-200 dark:border-[#2a3942] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#1a365f] dark:text-[#fdc306]" /> Chat Moderation & Audit Log
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-100 dark:border-[#2a3942] text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`flex-1 py-2.5 border-b-2 ${tab === 'reports' ? 'border-[#00a884] text-[#008069] dark:text-[#25d366]' : 'border-transparent text-slate-500'}`}
          >
            Reports & Safeguarding ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`flex-1 py-2.5 border-b-2 ${tab === 'logs' ? 'border-[#00a884] text-[#008069] dark:text-[#25d366]' : 'border-transparent text-slate-500'}`}
          >
            Audit Events ({logs.length})
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {loading ? (
            <p className="text-xs text-slate-500 text-center py-8">Loading audit trail...</p>
          ) : tab === 'reports' ? (
            reports.length === 0 ? (
              <p className="text-xs text-slate-500 text-center py-8">No reports or safeguarding alerts.</p>
            ) : (
              reports.map((rep) => (
                <div key={rep.id} className="p-3.5 rounded-xl border border-slate-200 dark:border-[#2a3942] bg-slate-50 dark:bg-[#202c33] space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                      rep.reason === 'safeguarding'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/50 dark:text-rose-200'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                    }`}>
                      {rep.reason}
                    </span>
                    <span className="text-[11px] text-slate-500">{new Date(rep.createdAt).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-800 dark:text-slate-100 font-medium">"{rep.messageExcerpt || '—'}"</p>
                  {rep.notes && <p className="text-slate-600 dark:text-slate-300">{rep.notes}</p>}
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] font-bold capitalize text-slate-500">Status: {rep.status}</span>
                    {rep.status === 'open' && (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onResolveReport(rep.id, 'reviewed')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                        >
                          Mark Reviewed
                        </button>
                        <button
                          type="button"
                          onClick={() => onResolveReport(rep.id, 'dismissed')}
                          className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#2a3942] text-slate-700 dark:text-slate-200 font-bold text-[11px]"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))
            )
          ) : logs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">No audit events recorded yet.</p>
          ) : (
            logs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl border border-slate-200 dark:border-[#2a3942] text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-slate-100">{log.actorName} ({log.actorRole})</span>
                  <span className="text-[10.5px] text-slate-500">{new Date(log.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-emerald-700 dark:text-emerald-400 font-semibold">{log.action.replace(/_/g, ' ')}</p>
                {log.details && Object.keys(log.details).length > 0 && (
                  <p className="text-[11px] text-slate-500 break-words">{JSON.stringify(log.details)}</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 10. Starred Messages Modal (Point 32)
export function StarredMessagesModal({ open, messages, onJumpTo, onUnstar, onClose }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" /> Starred Messages ({messages.length})
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-[#2a3942]">
          {messages.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-10">You have not starred any messages yet.</p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="p-3.5 hover:bg-slate-50 dark:hover:bg-[#2a3942] flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => { onJumpTo(m); onClose(); }}
                  className="flex-1 text-left min-w-0"
                >
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-100">{m.senderName}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5">
                    {m.content || 'Attachment'}
                  </p>
                  <p className="text-[10.5px] text-slate-400 mt-1">{new Date(m.timestamp).toLocaleString()}</p>
                </button>
                <button
                  type="button"
                  onClick={() => onUnstar(m)}
                  aria-label="Unstar message"
                  className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

// 11. Chat Settings, Privacy & Personalization Modal (Points 59, 97, 99, 100)
export function ChatSettingsModal({
  open,
  settings,
  privacy,
  notifPermission,
  onUpdateSettings,
  onUpdatePrivacy,
  onRequestNotifPermission,
  onClose
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#2a3942] flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#00a884]" /> Chat Settings & Personalization
          </h3>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {/* Privacy (Point 59) */}
          <section className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Privacy
            </h4>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] cursor-pointer">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">Read receipts</p>
                <p className="text-[11px] text-slate-500">Show blue ticks when you read messages</p>
              </div>
              <input
                type="checkbox"
                checked={privacy.readReceipts}
                onChange={(e) => onUpdatePrivacy({ ...privacy, readReceipts: e.target.checked })}
                className="w-4 h-4 accent-[#00a884]"
              />
            </label>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] cursor-pointer">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">Last seen</p>
                <p className="text-[11px] text-slate-500">Share when you were last active</p>
              </div>
              <input
                type="checkbox"
                checked={privacy.lastSeen}
                onChange={(e) => onUpdatePrivacy({ ...privacy, lastSeen: e.target.checked })}
                className="w-4 h-4 accent-[#00a884]"
              />
            </label>
          </section>

          {/* Notifications & Sounds (Points 97, 99) */}
          <section className="space-y-2.5">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-500 flex items-center gap-1.5">
              <Bell className="w-3.5 h-3.5" /> Notifications & Alerts
            </h4>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] flex items-center justify-between gap-3">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">Browser push alerts</p>
                <p className="text-[11px] text-slate-500">
                  {notifPermission === 'granted'
                    ? 'Enabled for new incoming messages'
                    : notifPermission === 'denied'
                      ? 'Blocked in browser settings'
                      : 'Get notified even when viewing another tab'}
                </p>
              </div>
              {notifPermission !== 'granted' && notifPermission !== 'denied' && (
                <button
                  type="button"
                  onClick={onRequestNotifPermission}
                  className="px-3 py-1.5 rounded-lg bg-[#00a884] text-white font-bold shrink-0"
                >
                  Enable
                </button>
              )}
            </div>
            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] cursor-pointer">
              <div>
                <p className="font-bold text-slate-800 dark:text-slate-100">Privacy mode (hide preview)</p>
                <p className="text-[11px] text-slate-500">Show sender name only in desktop alerts</p>
              </div>
              <input
                type="checkbox"
                checked={settings.hideNotifPreview}
                onChange={(e) => onUpdateSettings({ hideNotifPreview: e.target.checked })}
                className="w-4 h-4 accent-[#00a884]"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] cursor-pointer">
                <span className="font-bold">Message sounds</span>
                <input
                  type="checkbox"
                  checked={settings.soundEnabled}
                  onChange={(e) => onUpdateSettings({ soundEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#00a884]"
                />
              </label>
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-[#111b21] cursor-pointer">
                <span className="font-bold">Vibration</span>
                <input
                  type="checkbox"
                  checked={settings.vibrateEnabled}
                  onChange={(e) => onUpdateSettings({ vibrateEnabled: e.target.checked })}
                  className="w-4 h-4 accent-[#00a884]"
                />
              </label>
            </div>
          </section>

          {/* Personalization (Point 100) */}
          <section className="space-y-3">
            <h4 className="font-bold uppercase tracking-wider text-[11px] text-slate-500">Personalization</h4>

            <div>
              <p className="font-bold text-slate-700 dark:text-slate-200 mb-1.5">Chat color palette</p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ chatPalette: 'whatsapp' })}
                  className={`p-2.5 rounded-xl border text-left font-bold ${
                    settings.chatPalette === 'whatsapp'
                      ? 'border-[#00a884] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                      : 'border-slate-200 dark:border-[#374248]'
                  }`}
                >
                  <span className="inline-block w-3 h-3 rounded-full bg-[#00a884] mr-1.5" />
                  WhatsApp Emerald
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ chatPalette: 'riseher' })}
                  className={`p-2.5 rounded-xl border text-left font-bold ${
                    settings.chatPalette === 'riseher'
                      ? 'border-[#fdc306] bg-[#1a365f] text-[#fdc306]'
                      : 'border-slate-200 dark:border-[#374248]'
                  }`}
                >
                  <span className="inline-block w-3 h-3 rounded-full bg-[#fdc306] mr-1.5" />
                  Rise Her Navy & Gold
                </button>
              </div>
            </div>

            <div>
              <p className="font-bold text-slate-700 dark:text-slate-200 mb-1.5">Appearance</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'light', label: 'Light' },
                  { id: 'dark', label: 'Dark' },
                  { id: 'system', label: 'System' }
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onUpdateSettings({ themeMode: m.id })}
                    className={`py-2 rounded-xl border font-bold ${
                      settings.themeMode === m.id
                        ? 'border-[#00a884] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-[#374248]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-bold text-slate-700 dark:text-slate-200 mb-1.5">Text size</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'sm', label: 'Small' },
                  { id: 'md', label: 'Medium' },
                  { id: 'lg', label: 'Large' }
                ].map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onUpdateSettings({ fontSize: s.id })}
                    className={`py-2 rounded-xl border font-bold ${
                      settings.fontSize === s.id
                        ? 'border-[#00a884] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-[#374248]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="font-bold text-slate-700 dark:text-slate-200 mb-1.5">Chat wallpaper</p>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'doodle', label: 'Doodle' },
                  { id: 'dots', label: 'Soft Dots' },
                  { id: 'navy', label: 'Rise Navy' },
                  { id: 'minimal', label: 'Minimal' }
                ].map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => onUpdateSettings({ wallpaper: w.id })}
                    className={`py-2 px-1 rounded-xl border font-bold text-[11px] ${
                      settings.wallpaper === w.id
                        ? 'border-[#00a884] bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-[#374248]'
                    }`}
                  >
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

// 12. External Link Warning Modal (Point 86)
export function ExternalLinkModal({ url, onClose }) {
  if (!url) return null;
  return (
    <div className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-2xl p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
          <ExternalLink className="w-5 h-5" />
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">You are leaving Rise Her</h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          This link goes to an external website outside the Generation Rise Foundation portal. Only continue if you trust it.
        </p>
        <div className="p-2.5 rounded-xl bg-slate-100 dark:bg-[#111b21] text-[11px] font-mono break-all text-slate-700 dark:text-slate-200">
          {url}
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300">
            Stay here
          </button>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#1a365f] text-white text-xs font-bold hover:opacity-90"
          >
            Continue to link
          </a>
        </div>
      </div>
    </div>
  );
}

// 13. Sensitive Info Warning Modal (Point 85)
export function SensitiveInfoModal({ detectedKind, onConfirmSend, onCancel }) {
  if (!detectedKind) return null;
  return (
    <div className="fixed inset-0 z-[80] bg-black/55 flex items-center justify-center p-4" onClick={onCancel}>
      <div
        className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#202c33] border border-amber-300 dark:border-amber-500/40 shadow-2xl p-5 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
          <AlertTriangle className="w-5 h-5" />
          <h3 className="font-bold text-base text-slate-900 dark:text-slate-100">Are you sure you want to share this?</h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          Your message appears to include <strong>{detectedKind}</strong>. For your safety, avoid sharing personal ID numbers, phone numbers, or passwords unless necessary.
        </p>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onCancel} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#2a3942] text-xs font-bold text-slate-700 dark:text-slate-200">
            Edit message
          </button>
          <button type="button" onClick={onConfirmSend} className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold">
            Send anyway
          </button>
        </div>
      </div>
    </div>
  );
}
