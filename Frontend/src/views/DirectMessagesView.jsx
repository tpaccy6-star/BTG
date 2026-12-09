import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Forward,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Mic,
  MoreVertical,
  Paperclip,
  Pin,
  Search,
  SendHorizontal,
  Settings,
  Shield,
  Smile,
  Star,
  Trash2,
  UploadCloud,
  WifiOff,
  X
} from 'lucide-react';
import { getSocketClient } from '../utils/socketClient';
import MessageBubble from '../components/chat/MessageBubble';
import { FullEmojiPicker } from '../components/chat/EmojiPickerPopover';
import VoiceRecorderBar from '../components/chat/VoiceRecorderBar';
import {
  AdminAuditDrawer,
  ChatSettingsModal,
  ConversationInfoDrawer,
  DeleteMessageModal,
  ExternalLinkModal,
  ForwardModal,
  ImageLightbox,
  MessageContextMenu,
  MessageInfoDrawer,
  ReactionDetailsModal,
  ReportMessageModal,
  SensitiveInfoModal,
  StarredMessagesModal
} from '../components/chat/ChatOverlays';
import {
  EDIT_WINDOW_MS,
  READ_ONLY_ANNOUNCEMENTS_CHANNEL,
  detectSensitiveInfo,
  extractFirstUrl,
  formatDateSeparator,
  formatFileSize,
  formatLastSeen,
  formatSidebarTime,
  generateClientMessageId,
  getConversationId,
  isGroupConversation,
  isImageAttachment,
  isMuteActive,
  isPdfAttachment,
  loadChatSettings,
  playNotificationChime,
  saveChatSettings,
  triggerHaptic,
  uploadChatFileWithProgress,
  validateChatFile
} from '../components/chat/chatUtils';

const WINDOW_STEP = 60;

function parseChatDeepLink() {
  const hash = String(window.location.hash || '');
  if (!hash.startsWith('#/chat/')) return { conversationId: null, messageId: null };
  const parts = hash.replace(/^#\/chat\//, '').split('/').filter(Boolean);
  return {
    conversationId: parts[0] ? decodeURIComponent(parts[0]) : null,
    messageId: parts[1] ? Number(parts[1]) || null : null
  };
}

export default function DirectMessagesView({ currentUser, userRole, isDarkMode, setIsDarkMode }) {
  const isTeacher = userRole === 'teacher';
  const isCollaborator = userRole === 'collaborator';
  const isCeo = userRole === 'ceo';
  const isMentor = userRole === 'mentor';
  const canUseCommunityGroup = !isMentor && !isTeacher && !isCollaborator && !isCeo;

  // Core data
  const [contacts, setContacts] = useState([]);
  const [cohortChannels, setCohortChannels] = useState([]);
  const [channelSettings, setChannelSettings] = useState({});
  const [messages, setMessages] = useState([]);
  const [preferences, setPreferences] = useState({});
  const [privacy, setPrivacy] = useState({ readReceipts: true, lastSeen: true });
  const [chatSettings, setChatSettings] = useState(() => loadChatSettings());

  // Navigation & selection
  const [activeContactId, setActiveContactId] = useState(
    canUseCommunityGroup ? 'group-all' : null
  );
  const [showContactsOnMobile, setShowContactsOnMobile] = useState(true);
  const [showArchivedSection, setShowArchivedSection] = useState(false);

  // Search (Sidebar + Global + Smart In-Thread)
  const [contactSearch, setContactSearch] = useState('');
  const [globalResults, setGlobalResults] = useState([]);
  const [globalSearching, setGlobalSearching] = useState(false);
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [threadSearch, setThreadSearch] = useState('');
  const [activeSearchMatchIdx, setActiveSearchMatchIdx] = useState(0);

  // Presence, Typing, Connection & Offline Queue
  const [onlineContactIds, setOnlineContactIds] = useState(() => new Set());
  const [typingUser, setTypingUser] = useState(null);
  const [groupTypersByConv, setGroupTypersByConv] = useState({});
  const [isOnlineBrowser, setIsOnlineBrowser] = useState(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [socketStatus, setSocketStatus] = useState('connected'); // 'connected' | 'connecting' | 'disconnected'
  const [unreadCounts, setUnreadCounts] = useState({});
  const [unreadDividerByConv, setUnreadDividerByConv] = useState({});

  // Composer, Attachments, Reply, Edit, Voice, Slow Mode
  const [messageInput, setMessageInput] = useState('');
  const [replyingTo, setReplyingTo] = useState(null);
  const [editingMessage, setEditingMessage] = useState(null);
  const [pendingAttachments, setPendingAttachments] = useState([]); // [{ id, file, previewUrl, kind, name, size }]
  const [draftLinkPreview, setDraftLinkPreview] = useState(null);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const [slowModeCountdown, setSlowModeCountdown] = useState(0);

  // Thread UX: Pagination, Windowing, Scroll-to-Bottom, Sticky Date, Highlight
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [hasOlderByConv, setHasOlderByConv] = useState({});
  const [visibleWindowCount, setVisibleWindowCount] = useState(WINDOW_STEP);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [stickyDateLabel, setStickyDateLabel] = useState('');
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);

  // Actions, Multi-select, Modals & Drawers
  const [contextMenu, setContextMenu] = useState(null); // { message, position }
  const [reactionDetailsMsg, setReactionDetailsMsg] = useState(null);
  const [deleteModalMsg, setDeleteModalMsg] = useState(null);
  const [forwardMessages, setForwardMessages] = useState([]);
  const [infoDrawerMsg, setInfoDrawerMsg] = useState(null);
  const [reportModalMsg, setReportModalMsg] = useState(null);
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [showStarredModal, setShowStarredModal] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showAuditDrawer, setShowAuditDrawer] = useState(false);
  const [auditData, setAuditData] = useState({ logs: [], reports: [] });
  const [auditLoading, setAuditLoading] = useState(false);
  const [lightboxState, setLightboxState] = useState({ images: [], index: -1 });
  const [externalLinkUrl, setExternalLinkUrl] = useState(null);
  const [sensitiveWarning, setSensitiveWarning] = useState(null); // { detectedKind, bypassFn }
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedMsgIds, setSelectedMsgIds] = useState(() => new Set());
  const [rowMenuConvId, setRowMenuConvId] = useState(null);

  // Feedback, Undo Snackbar, Screen Reader Announcer & Notifications
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null); // string
  const [undoSnackbar, setUndoSnackbar] = useState(null); // { messageId, timer }
  const [srAnnouncement, setSrAnnouncement] = useState('');
  const [notifPermission, setNotifPermission] = useState(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Refs
  const socketRef = useRef(null);
  const activeContactIdRef = useRef(activeContactId);
  const preferencesRef = useRef(preferences);
  const chatSettingsRef = useRef(chatSettings);
  const threadContainerRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const searchSidebarRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const attachMenuRef = useRef(null);
  const photoInputRef = useRef(null);
  const cameraInputRef = useRef(null);
  const docInputRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const typingRecipientIdRef = useRef(null);
  const isTypingRef = useRef(false);
  const scrollPositionsRef = useRef({});
  const draftSaveTimerRef = useRef(null);
  const linkPreviewTimerRef = useRef(null);
  const lastFetchedUrlRef = useRef('');
  const uploadControllersRef = useRef(new Map());
  const offlineQueueRef = useRef([]);
  const pendingDeepLinkMsgRef = useRef(null);

  activeContactIdRef.current = activeContactId;
  preferencesRef.current = preferences;
  chatSettingsRef.current = chatSettings;

  const palette = chatSettings.chatPalette || 'whatsapp';
  const authHeaders = useCallback(() => ({
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
    'Content-Type': 'application/json'
  }), []);

  const showToast = useCallback((msg) => {
    setToast(msg);
    setSrAnnouncement(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Sync themeMode preference (Point 100)
  useEffect(() => {
    if (!setIsDarkMode) return;
    if (chatSettings.themeMode === 'dark') {
      setIsDarkMode(true);
    } else if (chatSettings.themeMode === 'light') {
      setIsDarkMode(false);
    } else if (chatSettings.themeMode === 'system' && window.matchMedia) {
      setIsDarkMode(window.matchMedia('(prefers-color-scheme: dark)').matches);
    }
  }, [chatSettings.themeMode, setIsDarkMode]);

  // Browser online/offline tracking (Point 54)
  useEffect(() => {
    const onOnline = () => setIsOnlineBrowser(true);
    const onOffline = () => setIsOnlineBrowser(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Slow mode countdown ticker (Point 87)
  useEffect(() => {
    if (slowModeCountdown <= 0) return undefined;
    const id = setInterval(() => {
      setSlowModeCountdown((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [slowModeCountdown]);

  // Tab title unread badge (Point 98)
  const totalUnread = useMemo(() => {
    let sum = Object.values(unreadCounts).reduce((acc, n) => acc + (Number(n) || 0), 0);
    Object.entries(preferences).forEach(([convId, pref]) => {
      if (pref?.markedUnread && !(unreadCounts[convId] > 0)) {
        sum += 1;
      }
    });
    return sum;
  }, [unreadCounts, preferences]);

  useEffect(() => {
    const originalTitle = 'Generation Rise · Portal';
    document.title = totalUnread > 0 ? `(${totalUnread}) Messages · Rise Her` : originalTitle;
    return () => {
      document.title = originalTitle;
    };
  }, [totalUnread]);

  // Mark conversation read helper (Points 52, 57, 59, 60)
  const markConversationRead = useCallback(async (conversationId) => {
    if (!conversationId) return;
    setUnreadCounts((prev) => {
      if (!prev[conversationId]) return prev;
      const next = { ...prev };
      delete next[conversationId];
      return next;
    });
    setPreferences((prev) => {
      const existing = prev[conversationId];
      if (!existing?.markedUnread) return prev;
      return { ...prev, [conversationId]: { ...existing, markedUnread: false } };
    });

    try {
      await fetch('/api/chat/messages/read', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ conversationId })
      });
    } catch {
      // non-fatal
    }
  }, [authHeaders]);

  // Flush queued offline messages when back online & connected (Point 54)
  const flushOfflineQueue = useCallback(() => {
    const socket = socketRef.current;
    if (!socket || !socket.connected || !navigator.onLine) return;
    const queued = [...offlineQueueRef.current];
    if (!queued.length) return;
    offlineQueueRef.current = [];

    queued.forEach((item) => {
      socket.emit('sendMessage', item.payload, (ack = {}) => {
        if (ack?.success && ack.message) {
          setMessages((prev) =>
            prev.map((m) => (m.clientMessageId === item.payload.clientMessageId ? ack.message : m))
          );
        } else {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientMessageId === item.payload.clientMessageId
                ? { ...m, clientStatus: 'failed', errorMessage: ack?.error || 'Failed to send' }
                : m
            )
          );
        }
      });
    });
  }, []);

  // Jump & highlight helper (Points 33, 67, 70)
  const jumpToMessage = useCallback((messageId, targetConvId = null) => {
    if (targetConvId && targetConvId !== activeContactIdRef.current) {
      pendingDeepLinkMsgRef.current = messageId;
      setActiveContactId(targetConvId);
      setShowContactsOnMobile(false);
      return;
    }
    if (!messageId) return;
    // Expand render window if needed so the target message is in DOM
    setVisibleWindowCount((prev) => Math.max(prev, 500));
    setTimeout(() => {
      const el = document.getElementById(`chat-msg-${messageId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedMsgId(messageId);
        setTimeout(() => setHighlightedMsgId((cur) => (cur === messageId ? null : cur)), 1900);
      }
    }, 80);
  }, []);

  // Load initial chat data + attach shared Socket.IO listeners
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');

    const loadAll = async () => {
      try {
        const [contactsRes, historyRes, cohortsRes, channelsRes, prefsRes] = await Promise.all([
          fetch('/api/chat/contacts', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/chat/history?limit=150', { headers: { Authorization: `Bearer ${token}` } }),
          fetch('/api/chat/cohorts', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
          fetch('/api/chat/channels', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null),
          fetch('/api/chat/preferences', { headers: { Authorization: `Bearer ${token}` } }).catch(() => null)
        ]);
        if (!contactsRes.ok || !historyRes.ok) {
          throw new Error('Unable to load messages and contacts.');
        }

        const [contactData, historyData, cohortData, channelsData, prefsData] = await Promise.all([
          contactsRes.json(),
          historyRes.json(),
          cohortsRes?.ok ? cohortsRes.json() : Promise.resolve([]),
          channelsRes?.ok ? channelsRes.json() : Promise.resolve([]),
          prefsRes?.ok ? prefsRes.json() : Promise.resolve({ preferences: {}, privacy: { readReceipts: true, lastSeen: true } })
        ]);
        if (!active) return;

        const safeContacts = Array.isArray(contactData) ? contactData : [];
        const safeCohorts = Array.isArray(cohortData) ? cohortData : [];
        const safeMessages = Array.isArray(historyData) ? historyData : (historyData?.messages || []);
        const channelMap = Array.isArray(channelsData)
          ? Object.fromEntries(channelsData.map((ch) => [ch.channelId, ch]))
          : (channelsData && typeof channelsData === 'object' ? channelsData : {});

        setContacts(safeContacts);
        setCohortChannels(safeCohorts);
        setChannelSettings(channelMap);
        setMessages(safeMessages);
        setPreferences(prefsData?.preferences || {});
        if (prefsData?.privacy) setPrivacy(prefsData.privacy);

        // Compute initial unread counts from messages not yet read by currentUser
        const initialUnreads = {};
        safeMessages.forEach((m) => {
          if (m.senderId === currentUser.id) return;
          const alreadyRead = (m.readBy || []).some((r) => r.userId === currentUser.id);
          if (!alreadyRead) {
            const cId = getConversationId(m, currentUser.id);
            if (cId) initialUnreads[cId] = (initialUnreads[cId] || 0) + 1;
          }
        });
        setUnreadCounts(initialUnreads);

        // Resolve initial active conversation (deep link > savedChannel > default)
        const deepLink = parseChatDeepLink();
        const savedChannel = localStorage.getItem('activeChatChannel');
        if (savedChannel) localStorage.removeItem('activeChatChannel');

        const candidate = deepLink.conversationId || savedChannel;
        const isValidCandidate = Boolean(
          candidate && (
            candidate === READ_ONLY_ANNOUNCEMENTS_CHANNEL ||
            safeContacts.some((c) => c.id === candidate) ||
            (!isMentor && !isCollaborator && !isCeo && safeCohorts.some((c) => c.channelId === candidate)) ||
            (canUseCommunityGroup && candidate === 'group-all')
          )
        );

        const defaultConv = isTeacher
          ? (safeCohorts[0]?.channelId || safeContacts[0]?.id || READ_ONLY_ANNOUNCEMENTS_CHANNEL)
          : (isMentor || isCollaborator || isCeo)
            ? (safeContacts[0]?.id || READ_ONLY_ANNOUNCEMENTS_CHANNEL)
            : 'group-all';

        const chosen = isValidCandidate ? candidate : defaultConv;
        setActiveContactId(chosen);

        if (deepLink.conversationId && isValidCandidate) {
          setShowContactsOnMobile(false);
          if (deepLink.messageId) {
            pendingDeepLinkMsgRef.current = deepLink.messageId;
          }
        }
      } catch (err) {
        if (active) setError(err?.message || 'Unable to load chat.');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadAll();

    // Use shared Socket.IO singleton
    const socket = getSocketClient();
    socketRef.current = socket;
    setSocketStatus(socket.connected ? 'connected' : 'connecting');

    const onConnect = () => {
      setSocketStatus('connected');
      socket.emit('joinRoom', { userId: currentUser.id });
      flushOfflineQueue();
    };
    const onDisconnect = () => setSocketStatus('connecting');
    const onConnectError = () => setSocketStatus('connecting');

    const onNewMessage = (message) => {
      setMessages((prev) => {
        const idxByClient = message.clientMessageId
          ? prev.findIndex((item) => item.clientMessageId && item.clientMessageId === message.clientMessageId)
          : -1;
        if (idxByClient >= 0) {
          const copy = [...prev];
          copy[idxByClient] = message;
          return copy;
        }
        if (prev.some((item) => item.id === message.id)) return prev;
        return [...prev, message];
      });

      const convId = getConversationId(message, currentUser.id);
      if (message.senderId !== currentUser.id && convId) {
        const pref = preferencesRef.current[convId];
        const muted = isMuteActive(pref);
        const isViewingThisConv = activeContactIdRef.current === convId && document.visibilityState === 'visible';

        setSrAnnouncement(`New message from ${message.senderName}: ${message.content || 'Attachment'}`);

        if (isViewingThisConv) {
          markConversationRead(convId);
        } else {
          setUnreadCounts((prev) => ({ ...prev, [convId]: (prev[convId] || 0) + 1 }));
        }

        // Sound, vibration & Browser Notifications (Points 97, 99)
        if (!muted) {
          const cfg = chatSettingsRef.current;
          if (pref?.soundOverride !== 'off' && (pref?.soundOverride === 'on' || cfg.soundEnabled)) {
            playNotificationChime(cfg);
          }
          if (cfg.vibrateEnabled) triggerHaptic(18, cfg);

          if (
            typeof Notification !== 'undefined' &&
            Notification.permission === 'granted' &&
            (document.visibilityState !== 'visible' || activeContactIdRef.current !== convId)
          ) {
            try {
              const body = cfg.hideNotifPreview
                ? 'New message on Rise Her'
                : (message.content || 'Sent an attachment').slice(0, 120);
              const n = new Notification(message.senderName || 'Rise Her Chat', {
                body,
                tag: `chat-${convId}`
              });
              n.onclick = () => {
                window.focus();
                window.location.hash = `#/chat/${encodeURIComponent(convId)}/${message.id}`;
              };
            } catch {
              // ignore browser notification restrictions
            }
          }
        }
      }
    };

    const onMessageUpdated = (updated) => {
      setMessages((prev) =>
        prev.map((item) => {
          if (item.id !== updated.id) return item;
          // Preserve viewer-specific starred flag if server broadcast wasn't scoped to viewer
          return { ...updated, starred: item.starred };
        })
      );
    };

    const onPresenceSnapshot = (ids) => setOnlineContactIds(new Set(ids || []));
    const onPresenceUpdate = ({ userId, online, lastSeenAt }) => {
      setOnlineContactIds((prev) => {
        const next = new Set(prev);
        if (online) next.add(userId);
        else next.delete(userId);
        return next;
      });
      if (!online && lastSeenAt) {
        setContacts((prev) => prev.map((c) => (c.id === userId ? { ...c, lastSeenAt } : c)));
      }
    };

    const onUserTyping = ({ userId, userName, isTyping }) => {
      if (userId !== activeContactIdRef.current) return;
      setTypingUser(isTyping ? { userId, userName } : null);
    };

    const onGroupTypingUpdate = ({ conversationId, typers = [] }) => {
      const others = typers.filter((t) => t.userId !== currentUser.id);
      setGroupTypersByConv((prev) => ({ ...prev, [conversationId]: others }));
    };

    const onReadSync = ({ conversationId }) => {
      if (!conversationId) return;
      setUnreadCounts((prev) => {
        if (!prev[conversationId]) return prev;
        const next = { ...prev };
        delete next[conversationId];
        return next;
      });
    };

    const onPreferenceSync = (payload) => {
      const convId = payload?.conversationId || payload?.preference?.conversationId;
      const pref = payload?.preference || payload;
      if (!convId) return;
      setPreferences((prev) => ({ ...prev, [convId]: pref }));
    };

    const onChannelSettingUpdated = (setting) => {
      if (!setting?.channelId) return;
      setChannelSettings((prev) => ({ ...prev, [setting.channelId]: setting }));
    };

    const onCommunicationError = (msg) => setError(String(msg || 'Chat error'));

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('newMessage', onNewMessage);
    socket.on('messageUpdated', onMessageUpdated);
    socket.on('presenceSnapshot', onPresenceSnapshot);
    socket.on('presenceUpdate', onPresenceUpdate);
    socket.on('userTyping', onUserTyping);
    socket.on('groupTypingUpdate', onGroupTypingUpdate);
    socket.on('conversationReadSync', onReadSync);
    socket.on('chatPrefsUpdated', onPreferenceSync);
    socket.on('channelSettingsUpdated', onChannelSettingUpdated);
    socket.on('communicationError', onCommunicationError);

    if (socket.connected) {
      socket.emit('joinRoom', { userId: currentUser.id });
    }

    return () => {
      active = false;
      clearTimeout(typingTimeoutRef.current);
      clearTimeout(draftSaveTimerRef.current);
      clearTimeout(linkPreviewTimerRef.current);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('newMessage', onNewMessage);
      socket.off('messageUpdated', onMessageUpdated);
      socket.off('presenceSnapshot', onPresenceSnapshot);
      socket.off('presenceUpdate', onPresenceUpdate);
      socket.off('userTyping', onUserTyping);
      socket.off('groupTypingUpdate', onGroupTypingUpdate);
      socket.off('conversationReadSync', onReadSync);
      socket.off('chatPrefsUpdated', onPreferenceSync);
      socket.off('channelSettingsUpdated', onChannelSettingUpdated);
      socket.off('communicationError', onCommunicationError);
    };
  }, [currentUser.id, userRole, canUseCommunityGroup, isTeacher, isMentor, isCollaborator, isCeo, flushOfflineQueue, markConversationRead]);

  // Listen to browser hashchange for Deep Links (#/chat/<convId>/<msgId>, Point 70)
  useEffect(() => {
    const onHash = () => {
      const dl = parseChatDeepLink();
      if (dl.conversationId) {
        jumpToMessage(dl.messageId, dl.conversationId);
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [jumpToMessage]);

  // Flush offline queue once browser comes back online
  useEffect(() => {
    if (isOnlineBrowser && socketStatus === 'connected') {
      flushOfflineQueue();
    }
  }, [isOnlineBrowser, socketStatus, flushOfflineQueue]);

  // Close popovers on outside click
  useEffect(() => {
    const handleClick = (e) => {
      if (showEmojiPicker && emojiPickerRef.current && !emojiPickerRef.current.contains(e.target)) {
        setShowEmojiPicker(false);
      }
      if (showAttachMenu && attachMenuRef.current && !attachMenuRef.current.contains(e.target)) {
        setShowAttachMenu(false);
      }
      if (rowMenuConvId) setRowMenuConvId(null);
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [showEmojiPicker, showAttachMenu, rowMenuConvId]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [messageInput, activeContactId]);

  // Global search across all conversations when typing in sidebar search (Point 69)
  useEffect(() => {
    const q = contactSearch.trim();
    if (q.length < 2) {
      setGlobalResults([]);
      return undefined;
    }
    const timer = setTimeout(async () => {
      setGlobalSearching(true);
      try {
        const res = await fetch(`/api/chat/history?q=${encodeURIComponent(q)}&limit=40`, {
          headers: authHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          setGlobalResults(Array.isArray(data) ? data : (data?.messages || []));
        }
      } catch {
        // ignore
      } finally {
        setGlobalSearching(false);
      }
    }, 280);
    return () => clearTimeout(timer);
  }, [contactSearch, authHeaders]);

  // Link preview auto-fetch when user types/pastes a URL (Point 45)
  useEffect(() => {
    clearTimeout(linkPreviewTimerRef.current);
    const url = extractFirstUrl(messageInput);
    if (!url) {
      lastFetchedUrlRef.current = '';
      setDraftLinkPreview(null);
      return undefined;
    }
    if (url === lastFetchedUrlRef.current) return undefined;

    linkPreviewTimerRef.current = setTimeout(async () => {
      lastFetchedUrlRef.current = url;
      try {
        const res = await fetch(`/api/chat/link-preview?url=${encodeURIComponent(url)}`, {
          headers: authHeaders()
        });
        if (res.ok) {
          const data = await res.json();
          const preview = data?.preview || (data?.url ? data : null);
          if (preview) setDraftLinkPreview(preview);
        }
      } catch {
        // ignore
      }
    }, 550);
    return () => clearTimeout(linkPreviewTimerRef.current);
  }, [messageInput, authHeaders]);

  // Active conversation metadata
  const activeCohortChannel = cohortChannels.find((c) => c.channelId === activeContactId);
  const activeContact = contacts.find((c) => c.id === activeContactId);
  const activePreference = preferences[activeContactId] || {};
  const activeChannelSetting = channelSettings[activeContactId] || {};
  const isReadOnlyActive =
    (activeContactId === READ_ONLY_ANNOUNCEMENTS_CHANNEL || activeChannelSetting.readOnly) &&
    userRole !== 'admin';
  const isBlockedActive = Boolean(activePreference.isBlocked);
  const canCompose = Boolean(
    activeContactId &&
    !isReadOnlyActive &&
    !isBlockedActive &&
    (activeContact ||
      activeCohortChannel ||
      (activeContactId === 'group-all' && canUseCommunityGroup) ||
      (activeContactId === READ_ONLY_ANNOUNCEMENTS_CHANNEL && userRole === 'admin'))
  );

  // Messages for the active conversation (filtered by clearedAt)
  const activeMessages = useMemo(() => {
    if (!activeContactId) return [];
    const clearedTs = activePreference.clearedAt ? new Date(activePreference.clearedAt).getTime() : 0;
    return messages
      .filter((m) => {
        if (m.hiddenForViewer) return false;
        const cId = getConversationId(m, currentUser.id);
        if (cId !== activeContactId) return false;
        if (clearedTs && new Date(m.timestamp).getTime() <= clearedTs) return false;
        return true;
      })
      .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  }, [messages, activeContactId, activePreference.clearedAt, currentUser.id]);

  // Windowed messages for smooth long threads (Point 64)
  const displayedMessages = useMemo(() => {
    if (activeMessages.length <= visibleWindowCount) return activeMessages;
    return activeMessages.slice(activeMessages.length - visibleWindowCount);
  }, [activeMessages, visibleWindowCount]);

  // Pinned message banner under header (Point 33)
  const pinnedMessage = useMemo(() => {
    const pinned = activeMessages.filter((m) => m.pinnedAt && !m.deletedForAll && !m.deletedByModerator);
    if (!pinned.length) return null;
    return pinned.sort((a, b) => new Date(b.pinnedAt) - new Date(a.pinnedAt))[0];
  }, [activeMessages]);

  // Smarter in-thread search matches ("3 of 14" + up/down arrows — Point 68)
  const threadSearchMatches = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return [];
    return activeMessages
      .filter((m) => !m.deletedForAll && !m.deletedByModerator && String(m.content || '').toLowerCase().includes(q))
      .map((m) => m.id);
  }, [activeMessages, threadSearch]);

  useEffect(() => {
    setActiveSearchMatchIdx(0);
    if (threadSearchMatches.length > 0) {
      jumpToMessage(threadSearchMatches[threadSearchMatches.length - 1]);
      setActiveSearchMatchIdx(threadSearchMatches.length - 1);
    }
  }, [threadSearch]);

  // All viewable Photos & PDFs in the active thread for unified Media Viewer (Point 47)
  const threadMediaItems = useMemo(() => {
    const list = [];
    activeMessages.forEach((m) => {
      if (m.deletedForAll || m.deletedByModerator) return;
      (m.attachments || []).forEach((att) => {
        const isImg = isImageAttachment(att);
        const isPdf = isPdfAttachment(att);
        if (isImg || isPdf) {
          list.push({
            kind: isPdf ? 'pdf' : 'image',
            url: att.url || att.previewUrl,
            name: att.fileName || att.name,
            fileName: att.fileName || att.name,
            mimeType: att.mimeType,
            size: att.size,
            senderName: m.senderName,
            caption: m.content
          });
        }
      });
    });
    return list;
  }, [activeMessages]);

  const openThreadMediaViewer = useCallback((mediaUrl, fallbackMessage = null) => {
    const idx = threadMediaItems.findIndex((item) => item.url === mediaUrl);
    if (idx >= 0) {
      setLightboxState({ images: threadMediaItems, index: idx });
      return;
    }
    if (mediaUrl) {
      const att = (fallbackMessage?.attachments || []).find((a) => (a.url || a.previewUrl) === mediaUrl) || {};
      const isPdf = isPdfAttachment(att) || /\.pdf(\?.*)?$/i.test(mediaUrl);
      setLightboxState({
        images: [{
          kind: isPdf ? 'pdf' : 'image',
          url: mediaUrl,
          name: att.fileName || att.name || (isPdf ? 'document.pdf' : 'photo'),
          fileName: att.fileName || att.name,
          mimeType: att.mimeType,
          size: att.size,
          senderName: fallbackMessage?.senderName || 'Attachment',
          caption: fallbackMessage?.content || ''
        }],
        index: 0
      });
    }
  }, [threadMediaItems]);

  // Load draft & unread divider when switching chats, remember scroll position (Points 65, 71, 82)
  const prevConvRef = useRef(null);
  useEffect(() => {
    const prevConv = prevConvRef.current;
    if (prevConv && threadContainerRef.current) {
      scrollPositionsRef.current[prevConv] = threadContainerRef.current.scrollTop;
    }
    prevConvRef.current = activeContactId;

    if (!activeContactId) return;

    // Reset per-chat ephemeral states
    setTypingUser(null);
    setReplyingTo(null);
    setEditingMessage(null);
    setShowThreadSearch(false);
    setThreadSearch('');
    setMultiSelectMode(false);
    setSelectedMsgIds(new Set());
    setVisibleWindowCount(WINDOW_STEP);
    setStickyDateLabel('');

    // Restore saved draft (Point 82)
    const savedDraft = preferencesRef.current[activeContactId]?.draftText || '';
    setMessageInput(savedDraft);

    // Capture unread count before clearing for the unread divider (Point 65)
    const unreadNow = unreadCounts[activeContactId] || 0;
    if (unreadNow > 0) {
      const firstUnread = activeMessages.find(
        (m) => m.senderId !== currentUser.id && !(m.readBy || []).some((r) => r.userId === currentUser.id)
      );
      if (firstUnread) {
        setUnreadDividerByConv((prev) => ({
          ...prev,
          [activeContactId]: { firstUnreadId: firstUnread.id, count: unreadNow }
        }));
      }
    }

    markConversationRead(activeContactId);

    // Update deep link hash cleanly if already on chat
    if (window.location.hash.startsWith('#/chat')) {
      const targetHash = `#/chat/${encodeURIComponent(activeContactId)}`;
      if (window.location.hash !== targetHash && !pendingDeepLinkMsgRef.current) {
        window.history.replaceState(null, '', targetHash);
      }
    }

    // Restore scroll position, jump to deep link, jump to first unread, or scroll to bottom
    requestAnimationFrame(() => {
      if (pendingDeepLinkMsgRef.current) {
        const msgId = pendingDeepLinkMsgRef.current;
        pendingDeepLinkMsgRef.current = null;
        jumpToMessage(msgId);
        return;
      }
      const savedScroll = scrollPositionsRef.current[activeContactId];
      if (typeof savedScroll === 'number' && threadContainerRef.current) {
        threadContainerRef.current.scrollTop = savedScroll;
      } else {
        messagesEndRef.current?.scrollIntoView({ behavior: 'auto' });
      }
    });
  }, [activeContactId]);

  // Auto-scroll on new messages when near bottom
  const prevMsgCountRef = useRef(0);
  useEffect(() => {
    const el = threadContainerRef.current;
    const grew = activeMessages.length > prevMsgCountRef.current;
    prevMsgCountRef.current = activeMessages.length;
    if (!grew || !el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 220) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length]);

  // Keyboard shortcuts: Esc, Ctrl+K, Up-arrow edit last own message (Point 92)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (contextMenu) setContextMenu(null);
        else if (lightboxState.index >= 0) setLightboxState({ images: [], index: -1 });
        else if (showInfoDrawer) setShowInfoDrawer(false);
        else if (showSettingsModal) setShowSettingsModal(false);
        else if (showAuditDrawer) setShowAuditDrawer(false);
        else if (showStarredModal) setShowStarredModal(false);
        else if (infoDrawerMsg) setInfoDrawerMsg(null);
        else if (showEmojiPicker) setShowEmojiPicker(false);
        else if (showAttachMenu) setShowAttachMenu(false);
        else if (showThreadSearch) { setShowThreadSearch(false); setThreadSearch(''); }
        else if (replyingTo) setReplyingTo(null);
        else if (editingMessage) { setEditingMessage(null); setMessageInput(''); }
        else if (multiSelectMode) { setMultiSelectMode(false); setSelectedMsgIds(new Set()); }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchSidebarRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    contextMenu, lightboxState.index, showInfoDrawer, showSettingsModal, showAuditDrawer,
    showStarredModal, infoDrawerMsg, showEmojiPicker, showAttachMenu, showThreadSearch,
    replyingTo, editingMessage, multiSelectMode
  ]);

  // Upward infinite scroll pagination + floating scroll-to-bottom + sticky date chip (Points 63, 64, 66, 72)
  const loadOlderMessages = useCallback(async () => {
    if (!activeContactId || loadingOlder || hasOlderByConv[activeContactId] === false) return;
    // First expand local window if hidden messages exist
    if (visibleWindowCount < activeMessages.length) {
      const container = threadContainerRef.current;
      const prevHeight = container?.scrollHeight || 0;
      setVisibleWindowCount((c) => c + WINDOW_STEP);
      requestAnimationFrame(() => {
        if (container) container.scrollTop += container.scrollHeight - prevHeight;
      });
      return;
    }

    const oldest = activeMessages[0];
    if (!oldest?.timestamp || String(oldest.id).startsWith('temp-')) return;

    setLoadingOlder(true);
    const container = threadContainerRef.current;
    const prevHeight = container?.scrollHeight || 0;

    try {
      const res = await fetch(
        `/api/chat/history?conversationId=${encodeURIComponent(activeContactId)}&before=${encodeURIComponent(oldest.timestamp)}&limit=40`,
        { headers: authHeaders() }
      );
      if (res.ok) {
        const data = await res.json();
        const older = Array.isArray(data?.messages) ? data.messages : [];
        if (older.length > 0) {
          setMessages((prev) => {
            const existingIds = new Set(prev.map((m) => m.id));
            const unique = older.filter((m) => !existingIds.has(m.id));
            return [...unique, ...prev];
          });
          setVisibleWindowCount((c) => c + older.length);
          requestAnimationFrame(() => {
            if (container) container.scrollTop += container.scrollHeight - prevHeight;
          });
        }
        setHasOlderByConv((prev) => ({ ...prev, [activeContactId]: Boolean(data?.hasMore) }));
      }
    } catch {
      // ignore
    } finally {
      setLoadingOlder(false);
    }
  }, [activeContactId, loadingOlder, hasOlderByConv, visibleWindowCount, activeMessages, authHeaders]);

  const handleThreadScroll = () => {
    const el = threadContainerRef.current;
    if (!el) return;
    const distBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distBottom > 260);

    // Trigger upward pagination near top (Point 63)
    if (el.scrollTop < 80) {
      loadOlderMessages();
    }

    // Compute sticky date chip (Point 72)
    const separators = el.querySelectorAll('[data-date-sep]');
    let currentLabel = '';
    const containerTop = el.getBoundingClientRect().top + 16;
    separators.forEach((sep) => {
      if (sep.getBoundingClientRect().top <= containerTop) {
        currentLabel = sep.getAttribute('data-date-sep') || '';
      }
    });
    setStickyDateLabel(el.scrollTop > 40 ? currentLabel : '');
  };

  // Typing emitter
  const stopTypingSignal = useCallback(() => {
    if (!isTypingRef.current || !socketRef.current || !typingRecipientIdRef.current) return;
    socketRef.current.emit('typing', { recipientId: typingRecipientIdRef.current, isTyping: false });
    isTypingRef.current = false;
    typingRecipientIdRef.current = null;
  }, []);

  const handleInputChange = (val) => {
    setMessageInput(val);
    if (!activeContactId || !canCompose) return;

    // Persist per-chat draft (Point 82)
    setPreferences((prev) => ({
      ...prev,
      [activeContactId]: { ...(prev[activeContactId] || {}), conversationId: activeContactId, draftText: val }
    }));
    clearTimeout(draftSaveTimerRef.current);
    const convSnapshot = activeContactId;
    draftSaveTimerRef.current = setTimeout(() => {
      fetch(`/api/chat/preferences/${encodeURIComponent(convSnapshot)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({ draftText: val })
      }).catch(() => {});
    }, 650);

    // Emit typing signal for both DMs and groups (Point 58)
    if (!val.trim()) {
      clearTimeout(typingTimeoutRef.current);
      stopTypingSignal();
      return;
    }
    if (socketRef.current?.connected) {
      if (!isTypingRef.current || typingRecipientIdRef.current !== activeContactId) {
        socketRef.current.emit('typing', { recipientId: activeContactId, isTyping: true });
        isTypingRef.current = true;
        typingRecipientIdRef.current = activeContactId;
      }
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => stopTypingSignal(), 2200);
    }
  };

  // File selection, clipboard paste & drag-and-drop (Points 36, 39, 42, 43, 44, 49)
  const queueFilesForPreview = useCallback((fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const validItems = [];
    for (const file of files) {
      const err = validateChatFile(file);
      if (err) {
        setError(err);
        continue;
      }
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '');
      validItems.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        kind: isImage ? 'image' : isPdf ? 'pdf' : 'document',
        name: file.name,
        size: file.size,
        previewUrl: (isImage || isPdf) ? URL.createObjectURL(file) : null
      });
    }
    if (validItems.length) {
      setError('');
      setPendingAttachments((prev) => [...prev, ...validItems].slice(0, 6));
    }
  }, []);

  const removePendingAttachment = (id) => {
    setPendingAttachments((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handlePaste = (e) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles = items
      .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter(Boolean);
    if (imageFiles.length > 0) {
      e.preventDefault();
      queueFilesForPreview(imageFiles);
      showToast('Pasted image into preview tray');
    }
  };

  // Core send routine (supports text, attachments, voice notes, optimistic send, offline queue, edit — Points 26, 48, 51, 53, 54, 61, 85, 87)
  const executeSend = async ({
    overrideText = null,
    overrideFiles = null,
    voiceDurationSec = null,
    skipSensitiveCheck = false
  } = {}) => {
    const text = (overrideText !== null ? overrideText : messageInput).trim();
    const filesToSend = overrideFiles !== null ? overrideFiles : pendingAttachments;

    if (!activeContactId || !canCompose) return;
    if (slowModeCountdown > 0) {
      setError(`Slow mode active — wait ${slowModeCountdown}s.`);
      return;
    }

    // Handle Edit Mode (Point 26)
    if (editingMessage && overrideFiles === null) {
      if (!text) return;
      try {
        const res = await fetch(`/api/chat/messages/${editingMessage.id}`, {
          method: 'PATCH',
          headers: authHeaders(),
          body: JSON.stringify({ content: text })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not edit message.');
        setMessages((prev) => prev.map((m) => (m.id === data.id ? { ...data, starred: m.starred } : m)));
        setEditingMessage(null);
        setMessageInput('');
        showToast('Message edited');
      } catch (err) {
        setError(err.message);
      }
      return;
    }

    if (!text && filesToSend.length === 0) return;

    // Sensitive info check (Point 85)
    if (!skipSensitiveCheck && text) {
      const detectedKind = detectSensitiveInfo(text);
      if (detectedKind) {
        setSensitiveWarning({
          detectedKind,
          bypassFn: () => {
            setSensitiveWarning(null);
            executeSend({ overrideText: text, overrideFiles: filesToSend, voiceDurationSec, skipSensitiveCheck: true });
          }
        });
        return;
      }
    }

    stopTypingSignal();
    setError('');
    const targetConvId = activeContactId;
    const replySnapshot = replyingTo
      ? {
          id: replyingTo.id,
          senderId: replyingTo.senderId,
          senderName: replyingTo.senderName,
          content: replyingTo.content || 'Attachment',
          messageType: replyingTo.messageType
        }
      : null;
    const replyToId = replyingTo?.id || null;
    const linkPreviewToUse = draftLinkPreview;

    // Clear composer immediately for instant UX
    if (overrideText === null) setMessageInput('');
    if (overrideFiles === null) setPendingAttachments([]);
    setReplyingTo(null);
    setDraftLinkPreview(null);
    lastFetchedUrlRef.current = '';

    // Clear saved draft
    setPreferences((prev) => ({
      ...prev,
      [targetConvId]: { ...(prev[targetConvId] || {}), conversationId: targetConvId, draftText: '' }
    }));
    fetch(`/api/chat/preferences/${encodeURIComponent(targetConvId)}`, {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify({ draftText: '' })
    }).catch(() => {});

    const clientMessageId = generateClientMessageId();
    const optimisticAttachments = filesToSend.map((f) => ({
      kind: f.kind || (voiceDurationSec ? 'voice' : 'document'),
      name: f.name || f.file?.name || 'Attachment',
      size: f.size || f.file?.size || 0,
      mimeType: f.file?.type || '',
      previewUrl: f.previewUrl || null,
      url: f.previewUrl || null,
      durationSec: voiceDurationSec || null
    }));

    const optimisticMsg = {
      id: `temp-${clientMessageId}`,
      clientMessageId,
      senderId: currentUser.id,
      senderName: currentUser.name,
      recipientId: targetConvId,
      content: text,
      messageType: voiceDurationSec
        ? 'voice'
        : optimisticAttachments[0]?.kind || 'text',
      replyToId,
      replySnapshot,
      attachments: optimisticAttachments,
      linkPreview: linkPreviewToUse,
      reactions: {},
      deliveredTo: [],
      readBy: [],
      clientStatus: !isOnlineBrowser || !socketRef.current?.connected ? 'queued' : 'sending',
      uploadProgress: filesToSend.length ? 5 : 100,
      timestamp: new Date().toISOString()
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    requestAnimationFrame(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }));

    // Upload attachments with live progress & cancel support (Point 48)
    const uploadedAttachments = [];
    if (filesToSend.length > 0) {
      const controller = new AbortController();
      uploadControllersRef.current.set(clientMessageId, controller);
      const token = localStorage.getItem('token');

      try {
        for (let i = 0; i < filesToSend.length; i += 1) {
          const item = filesToSend[i];
          const uploaded = await uploadChatFileWithProgress({
            file: item.file || item,
            token,
            durationSec: voiceDurationSec,
            signal: controller.signal,
            onProgress: (pct) => {
              const overall = Math.round(((i + pct / 100) / filesToSend.length) * 100);
              setMessages((prev) =>
                prev.map((m) => (m.clientMessageId === clientMessageId ? { ...m, uploadProgress: overall } : m))
              );
            }
          });
          uploadedAttachments.push(uploaded);
        }
      } catch (uploadErr) {
        uploadControllersRef.current.delete(clientMessageId);
        if (uploadErr.message === 'Upload cancelled.') {
          setMessages((prev) => prev.filter((m) => m.clientMessageId !== clientMessageId));
          return;
        }
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId
              ? { ...m, clientStatus: 'failed', uploadProgress: 100, errorMessage: uploadErr.message }
              : m
          )
        );
        return;
      } finally {
        uploadControllersRef.current.delete(clientMessageId);
      }
    }

    const payload = {
      recipientId: targetConvId,
      content: text,
      clientMessageId,
      messageType: voiceDurationSec
        ? 'voice'
        : uploadedAttachments[0]?.kind || 'text',
      attachments: uploadedAttachments,
      replyToId,
      linkPreview: linkPreviewToUse
    };

    // Offline queue (Point 54)
    if (!navigator.onLine || !socketRef.current?.connected) {
      offlineQueueRef.current.push({ payload });
      setMessages((prev) =>
        prev.map((m) =>
          m.clientMessageId === clientMessageId
            ? { ...m, attachments: uploadedAttachments.length ? uploadedAttachments : m.attachments, clientStatus: 'queued', uploadProgress: 100 }
            : m
        )
      );
      return;
    }

    socketRef.current.emit('sendMessage', payload, (ack = {}) => {
      if (ack?.success && ack.message) {
        setMessages((prev) =>
          prev.map((m) => (m.clientMessageId === clientMessageId ? ack.message : m))
        );
        const slowSec = Number(activeChannelSetting?.slowModeSeconds || 0);
        if (slowSec > 0 && userRole !== 'admin' && isGroupConversation(targetConvId)) {
          setSlowModeCountdown(slowSec);
        }
      } else {
        if (ack?.retryAfterSec) setSlowModeCountdown(ack.retryAfterSec);
        setMessages((prev) =>
          prev.map((m) =>
            m.clientMessageId === clientMessageId
              ? {
                  ...m,
                  attachments: uploadedAttachments.length ? uploadedAttachments : m.attachments,
                  clientStatus: 'failed',
                  uploadProgress: 100,
                  errorMessage: ack?.error || 'Could not send message'
                }
              : m
          )
        );
      }
    });
  };

  const handleRetryFailed = (failedMsg) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === failedMsg.id ? { ...m, clientStatus: 'sending', errorMessage: '' } : m))
    );
    const payload = {
      recipientId: failedMsg.recipientId,
      content: failedMsg.content,
      clientMessageId: failedMsg.clientMessageId || generateClientMessageId(),
      messageType: failedMsg.messageType || 'text',
      attachments: (failedMsg.attachments || []).filter((a) => a.url && !String(a.url).startsWith('blob:')),
      replyToId: failedMsg.replyToId || null,
      linkPreview: failedMsg.linkPreview || null
    };
    socketRef.current?.emit('sendMessage', payload, (ack = {}) => {
      if (ack?.success && ack.message) {
        setMessages((prev) => prev.map((m) => (m.id === failedMsg.id ? ack.message : m)));
      } else {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === failedMsg.id
              ? { ...m, clientStatus: 'failed', errorMessage: ack?.error || 'Retry failed' }
              : m
          )
        );
      }
    });
  };

  const handleCancelUpload = (msg) => {
    const ctrl = uploadControllersRef.current.get(msg.clientMessageId);
    if (ctrl) ctrl.abort();
  };

  // Message actions API handlers (Points 23–35, 83, 89)
  const handleToggleReaction = async (messageId, emoji) => {
    try {
      const res = await fetch(`/api/chat/messages/${messageId}/react`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({ emoji })
      });
      if (res.ok) {
        const updated = await res.json();
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        if (reactionDetailsMsg?.id === updated.id) setReactionDetailsMsg(updated);
      }
    } catch {
      // ignore
    }
  };

  const handleToggleStar = async (msg) => {
    try {
      const res = await fetch(`/api/chat/messages/${msg.id}/star`, {
        method: 'POST',
        headers: authHeaders()
      });
      if (res.ok) {
        const updated = await res.json();
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        showToast(updated.starred ? 'Message starred' : 'Star removed');
      }
    } catch {
      // ignore
    }
  };

  const handleTogglePin = async (msg) => {
    try {
      const res = await fetch(`/api/chat/messages/${msg.id}/pin`, {
        method: 'POST',
        headers: authHeaders()
      });
      if (res.ok) {
        const updated = await res.json();
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        showToast(updated.pinnedAt ? 'Message pinned to chat' : 'Message unpinned');
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteScope = async (msg, scope, reason = '') => {
    try {
      const res = await fetch(`/api/chat/messages/${msg.id}`, {
        method: 'DELETE',
        headers: authHeaders(),
        body: JSON.stringify({ scope, reason })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete message.');

      if (scope === 'me') {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, hiddenForViewer: true } : m)));
        // 5-second Undo snackbar (Point 29)
        if (undoSnackbar?.timer) clearTimeout(undoSnackbar.timer);
        const timer = setTimeout(() => setUndoSnackbar(null), 5000);
        setUndoSnackbar({ messageId: msg.id, timer });
      } else if (data.message) {
        setMessages((prev) => prev.map((m) => (m.id === msg.id ? data.message : m)));
        showToast(scope === 'moderator' ? 'Removed by moderator' : 'Message deleted for everyone');
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleUndoDeleteForMe = async () => {
    if (!undoSnackbar?.messageId) return;
    const id = undoSnackbar.messageId;
    clearTimeout(undoSnackbar.timer);
    setUndoSnackbar(null);
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, hiddenForViewer: false } : m)));
    await fetch(`/api/chat/messages/${id}/restore-for-me`, {
      method: 'POST',
      headers: authHeaders()
    }).catch(() => {});
    showToast('Message restored');
  };

  const handleCopyText = async (msg) => {
    try {
      await navigator.clipboard.writeText(msg.content || '');
      showToast('Copied');
    } catch {
      showToast('Could not copy');
    }
  };

  const handleConfirmForward = async (messageIds, targetConversationIds) => {
    const res = await fetch('/api/chat/messages/forward', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ messageIds, targetConversationIds })
    });
    if (res.ok) {
      showToast(`Forwarded to ${targetConversationIds.length} chat${targetConversationIds.length > 1 ? 's' : ''}`);
      setMultiSelectMode(false);
      setSelectedMsgIds(new Set());
    }
  };

  const handleSubmitReport = async (msg, reason, notes) => {
    const res = await fetch('/api/chat/report', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ messageId: msg.id, reason, notes })
    });
    if (res.ok) showToast('Message reported for staff review');
  };

  // Multi-select bulk actions (Point 34)
  const selectedMessagesList = useMemo(
    () => activeMessages.filter((m) => selectedMsgIds.has(m.id)),
    [activeMessages, selectedMsgIds]
  );

  const handleBulkCopy = async () => {
    const text = selectedMessagesList.map((m) => `${m.senderName}: ${m.content}`).join('\n');
    await navigator.clipboard.writeText(text).catch(() => {});
    showToast(`Copied ${selectedMessagesList.length} messages`);
    setMultiSelectMode(false);
    setSelectedMsgIds(new Set());
  };

  const handleBulkStar = async () => {
    await Promise.all(selectedMessagesList.map((m) => handleToggleStar(m)));
    setMultiSelectMode(false);
    setSelectedMsgIds(new Set());
  };

  const handleBulkDelete = async () => {
    await Promise.all(selectedMessagesList.map((m) => handleDeleteScope(m, 'me')));
    setMultiSelectMode(false);
    setSelectedMsgIds(new Set());
  };

  // Conversation preference updates (Pin max 3, Mute, Archive, Mark unread, Block, Clear — Points 73–78)
  const handleUpdatePreference = async (conversationId, updates) => {
    try {
      const res = await fetch(`/api/chat/preferences/${encodeURIComponent(conversationId)}`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(updates)
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not update chat setting.');
        return;
      }
      setPreferences((prev) => ({ ...prev, [conversationId]: data }));
      if (updates.isPinned !== undefined) showToast(updates.isPinned ? 'Chat pinned' : 'Chat unpinned');
      if (updates.isArchived !== undefined) showToast(updates.isArchived ? 'Chat archived' : 'Chat unarchived');
      if (updates.isBlocked !== undefined) showToast(updates.isBlocked ? 'Contact blocked' : 'Contact unblocked');
      if (updates.markedUnread !== undefined) showToast(updates.markedUnread ? 'Marked as unread' : 'Marked as read');
    } catch {
      setError('Could not update chat preferences.');
    }
  };

  const handleClearChat = async (conversationId) => {
    await handleUpdatePreference(conversationId, { clearChat: true });
    showToast('Chat history cleared for your view');
  };

  const handleUpdateChannelSettings = async (channelId, updates) => {
    try {
      const res = await fetch(`/api/chat/channels/${encodeURIComponent(channelId)}/settings`, {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const data = await res.json();
        setChannelSettings((prev) => ({ ...prev, [channelId]: data }));
        showToast('Channel moderation settings updated');
      }
    } catch {
      setError('Could not update channel settings.');
    }
  };

  const handleUpdatePrivacy = async (nextPrivacy) => {
    setPrivacy(nextPrivacy);
    await fetch('/api/chat/privacy', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(nextPrivacy)
    }).catch(() => {});
  };

  const handleUpdateChatSettings = (partial) => {
    setChatSettings(saveChatSettings(partial));
  };

  const handleRequestNotifPermission = async () => {
    if (typeof Notification === 'undefined') return;
    const result = await Notification.requestPermission();
    setNotifPermission(result);
    handleUpdateChatSettings({ notifPromptDismissed: true });
    if (result === 'granted') showToast('Notifications enabled');
  };

  // Admin Audit Log Loader (Point 88)
  const openAdminAudit = async () => {
    setShowAuditDrawer(true);
    setAuditLoading(true);
    try {
      const res = await fetch('/api/chat/admin/audit', { headers: authHeaders() });
      if (res.ok) setAuditData(await res.json());
    } finally {
      setAuditLoading(false);
    }
  };

  const handleResolveReport = async (reportId, status) => {
    const res = await fetch(`/api/chat/admin/reports/${reportId}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify({ status })
    });
    if (res.ok) {
      setAuditData((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? { ...r, status } : r))
      }));
      showToast(`Report marked ${status}`);
    }
  };

  // Sidebar items construction (Pinned max 3, Archived collapsible, Muted bell, Draft preview, Unread badge)
  const allConversations = useMemo(() => {
    const items = [];

    // Official Read-only Announcements channel (Point 90)
    items.push({
      id: READ_ONLY_ANNOUNCEMENTS_CHANNEL,
      name: 'Official Announcements',
      subtitle: 'Read-only · Admins post',
      kind: 'announcements',
      initials: 'AN'
    });

    if (canUseCommunityGroup) {
      items.push({
        id: 'group-all',
        name: 'Community Group',
        subtitle: 'Scholars & Staff',
        kind: 'group',
        initials: 'CG'
      });
    }

    cohortChannels.forEach((cohort) => {
      items.push({
        id: cohort.channelId,
        name: cohort.name,
        subtitle: cohort.university || `${cohort.memberCount || 0} members`,
        kind: 'cohort',
        initials: cohort.name.slice(0, 2).toUpperCase(),
        cohort
      });
    });

    contacts.forEach((contact) => {
      items.push({
        id: contact.id,
        name: contact.name,
        subtitle: contact.role,
        kind: 'direct',
        initials: contact.initials || contact.name.slice(0, 2).toUpperCase(),
        avatarUrl: contact.avatarUrl,
        contact
      });
    });

    // Attach last message, timestamp, preference, unread count
    const lastByConv = {};
    messages.forEach((m) => {
      if (m.hiddenForViewer) return;
      const cId = getConversationId(m, currentUser.id);
      if (!cId) return;
      const pref = preferences[cId];
      if (pref?.clearedAt && new Date(m.timestamp).getTime() <= new Date(pref.clearedAt).getTime()) return;
      if (!lastByConv[cId] || new Date(m.timestamp) > new Date(lastByConv[cId].timestamp)) {
        lastByConv[cId] = m;
      }
    });

    return items.map((item) => {
      const pref = preferences[item.id] || {};
      const lastMsg = lastByConv[item.id] || null;
      return {
        ...item,
        pref,
        lastMsg,
        lastTime: lastMsg?.timestamp || null,
        unread: unreadCounts[item.id] || 0,
        isPinned: Boolean(pref.isPinned),
        isArchived: Boolean(pref.isArchived),
        isMuted: isMuteActive(pref),
        markedUnread: Boolean(pref.markedUnread),
        draftText: pref.draftText || ''
      };
    });
  }, [canUseCommunityGroup, cohortChannels, contacts, messages, preferences, unreadCounts, currentUser.id]);

  const qLower = contactSearch.trim().toLowerCase();
  const filteredConversations = useMemo(() => {
    const matched = qLower
      ? allConversations.filter(
          (c) =>
            c.name.toLowerCase().includes(qLower) ||
            String(c.subtitle || '').toLowerCase().includes(qLower)
        )
      : allConversations;

    return [...matched].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.lastTime && b.lastTime) return new Date(b.lastTime) - new Date(a.lastTime);
      if (a.lastTime) return -1;
      if (b.lastTime) return 1;
      return a.name.localeCompare(b.name);
    });
  }, [allConversations, qLower]);

  const archivedList = filteredConversations.filter((c) => c.isArchived);
  const activeList = filteredConversations.filter((c) => !c.isArchived);

  // Global search results grouped by chat (Point 69)
  const groupedGlobalResults = useMemo(() => {
    const map = new Map();
    globalResults.forEach((m) => {
      const cId = getConversationId(m, currentUser.id);
      if (!cId) return;
      if (!map.has(cId)) {
        const conv = allConversations.find((c) => c.id === cId);
        map.set(cId, { conversationId: cId, name: conv?.name || m.senderName, items: [] });
      }
      map.get(cId).items.push(m);
    });
    return Array.from(map.values());
  }, [globalResults, allConversations, currentUser.id]);

  // Starred messages across all loaded chats (Point 32)
  const starredMessages = useMemo(
    () => messages.filter((m) => m.starred && !m.hiddenForViewer && !m.deletedForAll && !m.deletedByModerator),
    [messages]
  );

  // Forward targets (all writable chats)
  const forwardTargets = useMemo(
    () =>
      allConversations
        .filter((c) => !(c.id === READ_ONLY_ANNOUNCEMENTS_CHANNEL && userRole !== 'admin'))
        .map((c) => ({ id: c.id, name: c.name, subtitle: c.subtitle })),
    [allConversations, userRole]
  );

  // Group typing status string (Point 58: "Aline and 2 others are typing…")
  const activeGroupTypers = groupTypersByConv[activeContactId] || [];
  const groupTypingLabel = useMemo(() => {
    if (!activeGroupTypers.length) return '';
    if (activeGroupTypers.length === 1) return `${activeGroupTypers[0].userName} is typing...`;
    if (activeGroupTypers.length === 2) return `${activeGroupTypers[0].userName} and ${activeGroupTypers[1].userName} are typing...`;
    return `${activeGroupTypers[0].userName} and ${activeGroupTypers.length - 1} others are typing...`;
  }, [activeGroupTypers]);

  // Wallpaper class (Point 100)
  const wallpaperClass =
    chatSettings.wallpaper === 'dots'
      ? 'wa-chat-wallpaper-dots'
      : chatSettings.wallpaper === 'minimal'
        ? 'wa-chat-wallpaper-minimal'
        : chatSettings.wallpaper === 'navy'
          ? 'wa-chat-wallpaper-navy'
          : 'wa-chat-wallpaper';

  const activeAccentBg = palette === 'riseher' ? 'bg-[#1a365f] text-[#fdc306]' : 'bg-[#00a884] text-white';
  const activeAccentText = palette === 'riseher' ? 'text-[#1a365f] dark:text-[#fdc306]' : 'text-[#008069] dark:text-[#25d366]';

  // Render a single sidebar conversation row
  const renderConversationRow = (item) => {
    const isActive = activeContactId === item.id;
    const isOnline = item.kind === 'direct' && onlineContactIds.has(item.id);
    const hasDraft = Boolean(item.draftText && item.id !== activeContactId);
    const preview = hasDraft
      ? item.draftText
      : item.lastMsg
        ? item.lastMsg.deletedByModerator
          ? 'Removed by moderator'
          : item.lastMsg.deletedForAll
            ? 'This message was deleted'
            : item.lastMsg.content || (item.lastMsg.messageType === 'voice' ? '🎤 Voice note' : item.lastMsg.messageType === 'image' ? '📷 Photo' : '📄 Document')
        : item.subtitle;

    return (
      <div
        key={item.id}
        className={`group/row relative flex items-center gap-3 px-3 py-2.5 cursor-pointer transition-colors border-b border-slate-100/80 dark:border-[#202c33] ${
          isActive
            ? palette === 'riseher'
              ? 'bg-[#1a365f]/10 dark:bg-[#1a365f]/40'
              : 'bg-[#f0f2f5] dark:bg-[#2a3942]'
            : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
        }`}
        onClick={() => {
          setActiveContactId(item.id);
          setShowContactsOnMobile(false);
        }}
      >
        {/* Avatar */}
        <div className="relative shrink-0">
          <div
            className={`w-11 h-11 rounded-full flex items-center justify-center font-bold text-sm overflow-hidden ${
              item.kind === 'announcements'
                ? 'bg-[#1a365f] text-[#fdc306]'
                : item.kind === 'cohort'
                  ? 'bg-emerald-600 text-white'
                  : item.kind === 'group'
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-200 dark:bg-[#2a3942] text-slate-700 dark:text-slate-200'
            }`}
          >
            {item.avatarUrl ? (
              <img src={item.avatarUrl} alt={item.name} className="w-full h-full object-cover" />
            ) : item.kind === 'announcements' ? (
              <Megaphone className="w-5 h-5" />
            ) : item.kind === 'cohort' ? (
              <Layers className="w-5 h-5" />
            ) : (
              item.initials
            )}
          </div>
          {isOnline && (
            <span
              className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-[#111b21]"
              aria-label="Online"
            />
          )}
        </div>

        {/* Name & preview */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-[14px] text-[#111b21] dark:text-[#e9edef] truncate">
              {item.name}
            </span>
            <span className={`text-[11px] shrink-0 tabular-nums ${item.unread > 0 ? activeAccentText + ' font-bold' : 'text-[#667781] dark:text-[#8696a0]'}`}>
              {formatSidebarTime(item.lastTime)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1.5 mt-0.5">
            <p className="text-[12.5px] text-[#667781] dark:text-[#8696a0] truncate">
              {hasDraft ? (
                <span>
                  <strong className="text-emerald-600 dark:text-emerald-400">Draft: </strong>
                  {preview}
                </span>
              ) : (
                preview
              )}
            </p>
            <div className="flex items-center gap-1 shrink-0">
              {item.isMuted && <BellOff className="w-3.5 h-3.5 text-slate-400" title="Muted" />}
              {item.isPinned && <Pin className="w-3.5 h-3.5 text-slate-400" title="Pinned" />}
              {item.unread > 0 ? (
                <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold flex items-center justify-center tabular-nums ${activeAccentBg}`}>
                  {item.unread}
                </span>
              ) : item.markedUnread ? (
                <span className="w-2.5 h-2.5 rounded-full bg-[#00a884]" title="Marked unread" />
              ) : null}
            </div>
          </div>
        </div>

        {/* Row Quick Menu button (Pin, Mute, Archive, Mark unread — Points 73–76) */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setRowMenuConvId((cur) => (cur === item.id ? null : item.id));
          }}
          aria-label={`Manage ${item.name}`}
          className="opacity-70 md:opacity-0 md:group-hover/row:opacity-100 focus:opacity-100 p-2 rounded-full hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 transition-opacity shrink-0"
        >
          <MoreVertical className="w-4 h-4" />
        </button>

        {rowMenuConvId === item.id && (
          <div
            className="absolute right-3 top-12 z-30 w-44 rounded-xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] shadow-xl py-1 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => { handleUpdatePreference(item.id, { isPinned: !item.isPinned }); setRowMenuConvId(null); }}
              className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center gap-2"
            >
              <Pin className="w-3.5 h-3.5" /> {item.isPinned ? 'Unpin chat' : 'Pin chat'}
            </button>
            <button
              type="button"
              onClick={() => {
                handleUpdatePreference(item.id, {
                  mutedUntil: item.isMuted ? null : new Date(Date.now() + 8 * 3600 * 1000).toISOString()
                });
                setRowMenuConvId(null);
              }}
              className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center gap-2"
            >
              {item.isMuted ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              {item.isMuted ? 'Unmute' : 'Mute 8 hours'}
            </button>
            <button
              type="button"
              onClick={() => { handleUpdatePreference(item.id, { isArchived: !item.isArchived }); setRowMenuConvId(null); }}
              className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center gap-2"
            >
              <Archive className="w-3.5 h-3.5" /> {item.isArchived ? 'Unarchive' : 'Archive chat'}
            </button>
            <button
              type="button"
              onClick={() => { handleUpdatePreference(item.id, { markedUnread: !item.markedUnread }); setRowMenuConvId(null); }}
              className="w-full px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-[#2a3942] flex items-center gap-2"
            >
              <MessageCircle className="w-3.5 h-3.5" /> {item.markedUnread ? 'Mark as read' : 'Mark as unread'}
            </button>
          </div>
        )}
      </div>
    );
  };

  // Header subtitle
  const activeHeaderSubtitle = useMemo(() => {
    if (typingUser && activeContact?.id === typingUser.userId) return 'typing...';
    if (groupTypingLabel) return groupTypingLabel;
    if (activeContact) {
      return onlineContactIds.has(activeContact.id)
        ? 'online'
        : formatLastSeen(activeContact.lastSeenAt);
    }
    if (activeCohortChannel) {
      return `${activeCohortChannel.memberCount || 0} members${
        activeChannelSetting.slowModeSeconds ? ` · Slow mode ${activeChannelSetting.slowModeSeconds}s` : ''
      }`;
    }
    if (activeContactId === READ_ONLY_ANNOUNCEMENTS_CHANNEL) {
      return 'Official Announcements · Read-only';
    }
    return 'Rise Her Community · Tap header for info';
  }, [typingUser, groupTypingLabel, activeContact, onlineContactIds, activeCohortChannel, activeChannelSetting, activeContactId]);

  const roleHeaderSubtitle = isMentor
    ? 'Assigned mentees & program staff'
    : isTeacher
      ? 'Cohorts, scholars, mentors & staff'
      : isCollaborator
        ? 'Program staff & leadership'
        : isCeo
          ? 'Leadership & staff directory'
          : userRole === 'admin'
            ? 'All cohorts, staff, mentors & scholars'
            : 'Your mentor, cohort & program staff';

  const groupMemberCount = activeCohortChannel?.memberCount || 2;

  return (
    <div
      className={`flex-1 min-h-0 h-full w-full flex sm:rounded-2xl overflow-hidden sm:border border-slate-200 dark:border-[#2a3942] bg-white dark:bg-[#111b21] sm:shadow-sm ${
        palette === 'riseher' ? 'riseher-chat-theme' : ''
      }`}
    >
      {/* Polite screen-reader live region (Point 91) */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {srAnnouncement}
      </div>

      {/* LEFT PANE: Contacts & Channels Directory */}
      <aside
        className={`${
          showContactsOnMobile ? 'flex' : 'hidden md:flex'
        } w-full md:w-[290px] lg:w-[330px] xl:w-[370px] shrink-0 flex-col border-r border-slate-200 dark:border-[#2a3942] bg-white dark:bg-[#111b21] min-h-0`}
      >
        {/* Directory Header */}
        <div
          className={`px-4 py-3 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-[#2a3942] ${
            palette === 'riseher' ? 'bg-[#1a365f] text-white' : 'bg-[#f0f2f5] dark:bg-[#202c33]'
          }`}
        >
          <div className="min-w-0">
            <h2 className="text-base font-extrabold truncate">Messages</h2>
            <p className={`text-[11px] truncate ${palette === 'riseher' ? 'text-white/75' : 'text-[#667781] dark:text-[#8696a0]'}`}>
              {roleHeaderSubtitle}
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowStarredModal(true)}
              aria-label="Starred messages"
              title="Starred messages"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            >
              <Star className="w-4 h-4" />
            </button>
            {userRole === 'admin' && (
              <button
                type="button"
                onClick={openAdminAudit}
                aria-label="Chat moderation and audit log"
                title="Moderation & Audit Log"
                className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
              >
                <Shield className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSettingsModal(true)}
              aria-label="Chat settings"
              title="Chat settings & themes"
              className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Polite Browser Notification Permission Explainer (Point 97) */}
        {notifPermission === 'default' && !chatSettings.notifPromptDismissed && (
          <div className="px-3 py-2.5 bg-emerald-50 dark:bg-emerald-950/35 border-b border-emerald-200 dark:border-emerald-800/40 flex items-center gap-2 text-xs">
            <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <p className="flex-1 text-emerald-900 dark:text-emerald-100 leading-snug">
              Turn on desktop alerts so you never miss a mentor or cohort reply.
            </p>
            <button
              type="button"
              onClick={handleRequestNotifPermission}
              className="px-2.5 py-1 rounded-lg bg-[#00a884] text-white font-bold shrink-0"
            >
              Allow
            </button>
            <button
              type="button"
              onClick={() => handleUpdateChatSettings({ notifPromptDismissed: true })}
              aria-label="Dismiss notification prompt"
              className="p-1 text-emerald-700 dark:text-emerald-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Search Pill (Ctrl+K — Points 7, 69, 92) */}
        <div className="p-2.5 border-b border-slate-100 dark:border-[#202c33]">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#f0f2f5] dark:bg-[#202c33]">
            <Search className="w-4 h-4 text-[#667781] dark:text-[#8696a0] shrink-0" />
            <input
              ref={searchSidebarRef}
              type="text"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Search chats or messages (Ctrl+K)"
              aria-label="Search chats and messages"
              className="w-full bg-transparent text-xs text-[#111b21] dark:text-[#e9edef] placeholder:text-[#667781] focus:outline-none"
            />
            {contactSearch && (
              <button type="button" onClick={() => setContactSearch('')} aria-label="Clear search">
                <X className="w-3.5 h-3.5 text-slate-400" />
              </button>
            )}
          </div>
        </div>

        {/* Conversation List & Skeleton Loaders (Point 62) */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-3 space-y-3" aria-label="Loading conversations">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="flex items-center gap-3 animate-pulse">
                  <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-[#202c33]" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-[#202c33]" />
                    <div className="h-3 w-48 rounded bg-slate-100 dark:bg-[#1a252c]" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {/* Collapsible Archived Section at top (Point 75) */}
              {archivedList.length > 0 && (
                <div className="border-b border-slate-200 dark:border-[#2a3942]">
                  <button
                    type="button"
                    onClick={() => setShowArchivedSection((p) => !p)}
                    className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-[#008069] dark:text-[#25d366] hover:bg-slate-50 dark:hover:bg-[#202c33]"
                  >
                    <span className="flex items-center gap-2.5">
                      <Archive className="w-4 h-4" /> Archived ({archivedList.length})
                    </span>
                    {showArchivedSection ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  {showArchivedSection && archivedList.map(renderConversationRow)}
                </div>
              )}

              {/* Active chats */}
              {activeList.length === 0 && !qLower ? (
                <p className="text-xs text-center text-slate-500 py-10 px-4">
                  No conversations available yet.
                </p>
              ) : (
                activeList.map(renderConversationRow)
              )}

              {/* Global message search results grouped by chat (Point 69) */}
              {qLower.length >= 2 && (
                <div className="border-t border-slate-200 dark:border-[#2a3942] bg-slate-50/70 dark:bg-[#0b141a]">
                  <div className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                    <span>Messages matching "{contactSearch.trim()}"</span>
                    {globalSearching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  </div>
                  {groupedGlobalResults.length === 0 && !globalSearching ? (
                    <p className="text-xs text-slate-500 px-3 pb-4">No matching messages found.</p>
                  ) : (
                    groupedGlobalResults.map((group) => (
                      <div key={group.conversationId} className="pb-2">
                        <p className="px-3 py-1 text-[11px] font-bold text-[#008069] dark:text-[#25d366]">
                          {group.name}
                        </p>
                        {group.items.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => jumpToMessage(m.id, group.conversationId)}
                            className="w-full text-left px-3 py-2 hover:bg-white dark:hover:bg-[#202c33] border-b border-slate-100 dark:border-[#202c33]/60"
                          >
                            <p className="text-xs text-slate-800 dark:text-slate-100 line-clamp-2">{m.content}</p>
                            <p className="text-[10.5px] text-slate-400 mt-0.5">
                              {m.senderName} · {formatSidebarTime(m.timestamp)}
                            </p>
                          </button>
                        ))}
                      </div>
                    ))
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </aside>

      {/* RIGHT PANE: Active Conversation */}
      <section
        className={`${
          showContactsOnMobile ? 'hidden md:flex' : 'flex'
        } flex-1 flex-col min-w-0 relative`}
        onDragOver={(e) => {
          if (!canCompose) return;
          e.preventDefault();
          setIsDraggingFiles(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setIsDraggingFiles(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setIsDraggingFiles(false);
          if (canCompose && e.dataTransfer?.files?.length) {
            queueFilesForPreview(e.dataTransfer.files);
          }
        }}
      >
        {/* Drag-and-Drop Overlay (Point 43) */}
        {isDraggingFiles && (
          <div className="absolute inset-0 z-40 bg-[#00a884]/15 dark:bg-[#00a884]/25 backdrop-blur-sm border-2 border-dashed border-[#00a884] flex flex-col items-center justify-center gap-2 pointer-events-none">
            <UploadCloud className="w-12 h-12 text-[#008069] dark:text-[#25d366]" />
            <p className="text-base font-extrabold text-[#111b21] dark:text-white">Drop files to send</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">Photos & documents up to 15 MB</p>
          </div>
        )}

        {/* Top Bar: Multi-Select Action Bar (Point 34) OR Conversation Header (Point 11) */}
        {multiSelectMode ? (
          <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#1a365f] text-white border-b border-white/10">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => { setMultiSelectMode(false); setSelectedMsgIds(new Set()); }}
                aria-label="Exit selection mode"
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
              <span className="font-bold text-sm">{selectedMsgIds.size} selected</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!selectedMsgIds.size}
                onClick={handleBulkStar}
                aria-label="Star selected"
                title="Star"
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center disabled:opacity-40"
              >
                <Star className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!selectedMsgIds.size}
                onClick={handleBulkCopy}
                aria-label="Copy selected"
                title="Copy"
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center disabled:opacity-40"
              >
                <Copy className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!selectedMsgIds.size}
                onClick={() => setForwardMessages(selectedMessagesList)}
                aria-label="Forward selected"
                title="Forward"
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center disabled:opacity-40"
              >
                <Forward className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={!selectedMsgIds.size}
                onClick={handleBulkDelete}
                aria-label="Delete selected for me"
                title="Delete"
                className="w-10 h-10 rounded-full hover:bg-rose-500/30 text-rose-200 flex items-center justify-center disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <header
            className={`px-3 sm:px-4 py-2.5 flex items-center justify-between gap-2 border-b border-slate-200 dark:border-[#2a3942] ${
              palette === 'riseher' ? 'bg-[#1a365f] text-white' : 'bg-[#f0f2f5] dark:bg-[#202c33]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={() => setShowContactsOnMobile(true)}
                aria-label="Back to conversations"
                className="md:hidden w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              {activeContactId && (
                <button
                  type="button"
                  onClick={() => setShowInfoDrawer(true)}
                  className="flex items-center gap-3 min-w-0 text-left flex-1 py-0.5 rounded-xl hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <div className="w-10 h-10 rounded-full bg-[#00a884] text-white font-bold text-sm flex items-center justify-center shrink-0 overflow-hidden">
                    {activeContact?.avatarUrl ? (
                      <img src={activeContact.avatarUrl} alt={activeContact.name} className="w-full h-full object-cover" />
                    ) : activeContactId === READ_ONLY_ANNOUNCEMENTS_CHANNEL ? (
                      <Megaphone className="w-5 h-5" />
                    ) : activeCohortChannel ? (
                      <Layers className="w-5 h-5" />
                    ) : (
                      activeContact?.initials || 'CG'
                    )}
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm truncate">
                      {activeContact?.name ||
                        activeCohortChannel?.name ||
                        (activeContactId === READ_ONLY_ANNOUNCEMENTS_CHANNEL
                          ? 'Official Announcements'
                          : 'Community Group')}
                    </h3>
                    <p
                      className={`text-[11.5px] truncate ${
                        typingUser || groupTypingLabel
                          ? 'text-emerald-500 font-bold'
                          : palette === 'riseher'
                            ? 'text-white/75'
                            : 'text-[#667781] dark:text-[#8696a0]'
                      }`}
                    >
                      {activeHeaderSubtitle}
                    </p>
                  </div>
                </button>
              )}
            </div>

            {activeContactId && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowThreadSearch((p) => !p)}
                  aria-label="Search in conversation"
                  title="Search in thread"
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <Search className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowInfoDrawer(true)}
                  aria-label="Conversation info"
                  title="Info, media & settings"
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            )}
          </header>
        )}

        {/* Smarter In-Thread Search Bar ("3 of 14" + Up/Down — Point 68) */}
        {showThreadSearch && activeContactId && (
          <div className="px-3 py-2 bg-white dark:bg-[#202c33] border-b border-slate-200 dark:border-[#2a3942] flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              autoFocus
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder="Find in this conversation..."
              className="flex-1 bg-transparent text-xs text-slate-800 dark:text-slate-100 focus:outline-none"
            />
            {threadSearch.trim() && (
              <span className="text-[11px] font-bold text-slate-500 tabular-nums shrink-0">
                {threadSearchMatches.length > 0
                  ? `${activeSearchMatchIdx + 1} of ${threadSearchMatches.length}`
                  : '0 matches'}
              </span>
            )}
            <button
              type="button"
              disabled={!threadSearchMatches.length}
              onClick={() => {
                const next = (activeSearchMatchIdx - 1 + threadSearchMatches.length) % threadSearchMatches.length;
                setActiveSearchMatchIdx(next);
                jumpToMessage(threadSearchMatches[next]);
              }}
              aria-label="Previous match"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a3942] disabled:opacity-40"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!threadSearchMatches.length}
              onClick={() => {
                const next = (activeSearchMatchIdx + 1) % threadSearchMatches.length;
                setActiveSearchMatchIdx(next);
                jumpToMessage(threadSearchMatches[next]);
              }}
              aria-label="Next match"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a3942] disabled:opacity-40"
            >
              <ChevronDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => { setShowThreadSearch(false); setThreadSearch(''); }}
              aria-label="Close search"
              className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-[#2a3942]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Offline & Auto-Reconnect Banners (Points 54, 55) */}
        {!isOnlineBrowser ? (
          <div className="px-4 py-1.5 bg-amber-500 text-slate-950 text-xs font-bold flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5" />
            You're offline. Messages will send when you're back.
          </div>
        ) : socketStatus !== 'connected' ? (
          <div className="px-4 py-1.5 bg-sky-600 text-white text-xs font-bold flex items-center justify-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Connecting…
          </div>
        ) : null}

        {/* Pinned Message Banner under header (Point 33) */}
        {pinnedMessage && (
          <div className="px-4 py-2 bg-white/95 dark:bg-[#202c33]/95 border-b border-slate-200 dark:border-[#2a3942] flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => jumpToMessage(pinnedMessage.id)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left"
            >
              <Pin className="w-3.5 h-3.5 text-[#00a884] shrink-0" />
              <span className="font-bold text-slate-700 dark:text-slate-200 shrink-0">Pinned:</span>
              <span className="truncate text-slate-600 dark:text-slate-300">
                {pinnedMessage.content || 'Attachment'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => handleTogglePin(pinnedMessage)}
              aria-label="Unpin message"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Error banner */}
        {error && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/60 border-b border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-200 flex items-center justify-between gap-2">
            <span>{error}</span>
            <button type="button" onClick={() => setError('')} aria-label="Dismiss error">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* MESSAGES THREAD CANVAS */}
        <div
          ref={threadContainerRef}
          onScroll={handleThreadScroll}
          className={`flex-1 overflow-y-auto px-3 sm:px-6 py-4 relative ${wallpaperClass}`}
        >
          {/* Sticky Floating Date Chip while scrolling (Point 72) */}
          {stickyDateLabel && (
            <div className="sticky top-1 z-20 flex justify-center pointer-events-none mb-2">
              <span className="px-3 py-1 rounded-full bg-white/95 dark:bg-[#182229]/95 text-[11px] font-bold text-[#54656f] dark:text-[#8696a0] shadow-md border border-black/5 dark:border-white/10">
                {stickyDateLabel}
              </span>
            </div>
          )}

          {/* Older messages spinner (Point 63) */}
          {loadingOlder && (
            <div className="flex justify-center py-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#00a884]" />
            </div>
          )}

          {loading ? (
            <div className="space-y-3 py-4" aria-label="Loading messages">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className={`flex ${n % 2 === 0 ? 'justify-end' : 'justify-start'}`}>
                  <div className="h-14 w-56 rounded-2xl bg-white/70 dark:bg-[#202c33]/70 animate-pulse" />
                </div>
              ))}
            </div>
          ) : !activeContactId ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="w-16 h-16 rounded-full bg-white/85 dark:bg-[#202c33] flex items-center justify-center shadow-sm mb-3">
                <MessageCircle className="w-8 h-8 text-[#00a884]" />
              </div>
              <p className="font-bold text-slate-800 dark:text-slate-100">Select a conversation</p>
              <p className="text-xs text-slate-500 mt-1">Choose a contact, cohort, or announcement channel to begin.</p>
            </div>
          ) : displayedMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-6">
              <div className="px-4 py-3 rounded-2xl bg-white/90 dark:bg-[#202c33]/90 shadow-sm max-w-xs">
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">No messages yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  {isReadOnlyActive
                    ? 'Official announcements from administrators will appear here.'
                    : 'Say hello to start the conversation!'}
                </p>
              </div>
            </div>
          ) : (
            displayedMessages.map((msg, index) => {
              const prev = displayedMessages[index - 1];
              const next = displayedMessages[index + 1];
              const dateLabel = formatDateSeparator(msg.timestamp);
              const prevDateLabel = prev ? formatDateSeparator(prev.timestamp) : '';
              const showDateSep = dateLabel && dateLabel !== prevDateLabel;

              const isFirstInGroup =
                !prev || prev.senderId !== msg.senderId || showDateSep;
              const isLastInGroup =
                !next || next.senderId !== msg.senderId || formatDateSeparator(next.timestamp) !== dateLabel;

              const unreadDivider = unreadDividerByConv[activeContactId];
              const showUnreadDivider = unreadDivider?.firstUnreadId === msg.id && unreadDivider.count > 0;

              return (
                <React.Fragment key={msg.id || msg.clientMessageId}>
                  {showDateSep && (
                    <div data-date-sep={dateLabel} className="flex justify-center my-3">
                      <span className="px-3 py-1 rounded-lg bg-white/90 dark:bg-[#182229] text-[11px] font-bold text-[#54656f] dark:text-[#8696a0] shadow-xs">
                        {dateLabel}
                      </span>
                    </div>
                  )}

                  {/* Unread Messages Divider (Point 65) */}
                  {showUnreadDivider && (
                    <div className="my-3 flex items-center gap-3">
                      <div className="flex-1 h-px bg-[#00a884]/40" />
                      <span className="px-3 py-1 rounded-full bg-white dark:bg-[#202c33] text-[#008069] dark:text-[#25d366] text-[11px] font-extrabold shadow-xs">
                        {unreadDivider.count} unread message{unreadDivider.count > 1 ? 's' : ''}
                      </span>
                      <div className="flex-1 h-px bg-[#00a884]/40" />
                    </div>
                  )}

                  <MessageBubble
                    message={msg}
                    isMine={msg.senderId === currentUser.id}
                    isGroup={isGroupConversation(activeContactId)}
                    groupMemberCount={groupMemberCount}
                    isFirstInGroup={isFirstInGroup}
                    isLastInGroup={isLastInGroup}
                    currentUserId={currentUser.id}
                    palette={palette}
                    fontSize={chatSettings.fontSize}
                    searchQuery={showThreadSearch ? threadSearch : ''}
                    isActiveSearchMatch={threadSearchMatches[activeSearchMatchIdx] === msg.id}
                    isHighlighted={highlightedMsgId === msg.id}
                    multiSelectMode={multiSelectMode}
                    isSelected={selectedMsgIds.has(msg.id)}
                    onToggleSelect={(id) => {
                      setSelectedMsgIds((prevSet) => {
                        const nextSet = new Set(prevSet);
                        if (nextSet.has(id)) nextSet.delete(id);
                        else nextSet.add(id);
                        return nextSet;
                      });
                    }}
                    onOpenContextMenu={(message, position) => setContextMenu({ message, position })}
                    onReply={(message) => {
                      setEditingMessage(null);
                      setReplyingTo(message);
                      textareaRef.current?.focus();
                    }}
                    onToggleReaction={handleToggleReaction}
                    onOpenReactionDetails={(message) => setReactionDetailsMsg(message)}
                    onJumpToMessage={(targetId) => jumpToMessage(targetId)}
                    onOpenImageLightbox={(mediaUrl, msgObj) => openThreadMediaViewer(mediaUrl, msgObj)}
                    onOpenExternalLink={(url) => setExternalLinkUrl(url)}
                    onRetryFailed={handleRetryFailed}
                    onDeleteFailed={(failedMsg) =>
                      setMessages((prevList) => prevList.filter((m) => m.id !== failedMsg.id))
                    }
                    onCancelUpload={handleCancelUpload}
                  />
                </React.Fragment>
              );
            })
          )}

          {/* Live Typing Indicator Bubble (Points 18, 58) */}
          {(typingUser || activeGroupTypers.length > 0) && (
            <div className="flex justify-start mt-2 px-2">
              <div className="px-3.5 py-2 rounded-2xl rounded-tl-[4px] bg-white dark:bg-[#202c33] shadow-xs flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '0ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '150ms' }} />
                <span className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: '300ms' }} />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Floating Scroll-to-Bottom Button with Unread Badge (Point 66) */}
        {showScrollBottom && (
          <button
            type="button"
            onClick={() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
            aria-label="Scroll to latest messages"
            className="absolute right-5 bottom-24 z-20 w-11 h-11 rounded-full bg-white dark:bg-[#202c33] border border-slate-200 dark:border-[#374248] shadow-lg flex items-center justify-center text-slate-700 dark:text-slate-200 hover:scale-105 transition-transform"
          >
            <ArrowDown className="w-5 h-5" />
            {(unreadCounts[activeContactId] || 0) > 0 && (
              <span className={`absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full text-[10px] font-bold flex items-center justify-center ${activeAccentBg}`}>
                {unreadCounts[activeContactId]}
              </span>
            )}
          </button>
        )}

        {/* 5-Second Delete Undo Snackbar (Point 29) */}
        {undoSnackbar && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-24 z-30 px-4 py-2.5 rounded-full bg-[#111b21] text-white text-xs font-semibold shadow-xl flex items-center gap-3">
            <span>Message deleted</span>
            <button
              type="button"
              onClick={handleUndoDeleteForMe}
              className="text-[#25d366] font-extrabold hover:underline"
            >
              Undo
            </button>
          </div>
        )}

        {/* Brief Toast (Point 30) */}
        {toast && (
          <div className="absolute left-1/2 -translate-x-1/2 top-16 z-30 px-4 py-1.5 rounded-full bg-[#111b21]/90 text-white text-xs font-bold shadow-lg">
            {toast}
          </div>
        )}

        {/* COMPOSER AREA (Read-only bar, Blocked bar, Voice Recorder, or Full Floating Pill Composer) */}
        {activeContactId && (
          <div className="px-3 sm:px-4 pt-2 chat-safe-bottom bg-[#f0f2f5] dark:bg-[#202c33] border-t border-slate-200 dark:border-[#2a3942]">
            {isReadOnlyActive ? (
              <div className="py-3 px-4 rounded-2xl bg-white/80 dark:bg-[#111b21]/80 text-center text-xs font-bold text-slate-600 dark:text-slate-300 flex items-center justify-center gap-2">
                <Lock className="w-4 h-4 text-[#1a365f] dark:text-[#fdc306]" />
                Only admins can send messages
              </div>
            ) : isBlockedActive ? (
              <div className="py-3 px-4 rounded-2xl bg-rose-50 dark:bg-rose-950/30 text-center text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center justify-center gap-3">
                <span>You blocked this contact.</span>
                <button
                  type="button"
                  onClick={() => handleUpdatePreference(activeContactId, { isBlocked: false })}
                  className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                >
                  Unblock
                </button>
              </div>
            ) : isRecordingVoice ? (
              <VoiceRecorderBar
                palette={palette}
                onCancel={() => setIsRecordingVoice(false)}
                onError={(msg) => setError(msg)}
                onComplete={(audioFile, durationSec) => {
                  setIsRecordingVoice(false);
                  executeSend({
                    overrideText: '',
                    overrideFiles: [{ file: audioFile, kind: 'voice', name: audioFile.name, size: audioFile.size }],
                    voiceDurationSec: durationSec,
                    skipSensitiveCheck: true
                  });
                }}
              />
            ) : (
              <div className="space-y-2">
                {/* Reply / Edit Banner above composer (Points 22, 26) */}
                {(replyingTo || editingMessage) && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111b21] border-l-4 border-[#00a884] text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-[#008069] dark:text-[#25d366]">
                        {editingMessage ? 'Editing message' : `Replying to ${replyingTo.senderName}`}
                      </p>
                      <p className="text-slate-600 dark:text-slate-300 truncate">
                        {(editingMessage || replyingTo).content || 'Attachment'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingTo(null);
                        if (editingMessage) {
                          setEditingMessage(null);
                          setMessageInput('');
                        }
                      }}
                      aria-label="Cancel reply or edit"
                      className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Link Preview Draft Card (Point 45) */}
                {draftLinkPreview && (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#111b21] border border-slate-200 dark:border-[#374248] text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{draftLinkPreview.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{draftLinkPreview.domain || draftLinkPreview.host || draftLinkPreview.url}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDraftLinkPreview(null)}
                      aria-label="Remove link preview"
                      className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-[#2a3942]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Attachment Preview Tray above composer (Point 44) */}
                {pendingAttachments.length > 0 && (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {pendingAttachments.map((att) => {
                      const canPreviewLocal = Boolean(att.previewUrl && (att.kind === 'image' || att.kind === 'pdf'));
                      return (
                      <div
                        key={att.id}
                        onClick={() => {
                          if (!canPreviewLocal) return;
                          setLightboxState({
                            images: [{
                              kind: att.kind === 'pdf' ? 'pdf' : 'image',
                              url: att.previewUrl,
                              name: att.name,
                              fileName: att.name,
                              size: att.size,
                              senderName: 'Draft preview'
                            }],
                            index: 0
                          });
                        }}
                        className={`relative shrink-0 rounded-xl border border-slate-200 dark:border-[#374248] bg-white dark:bg-[#111b21] p-1.5 flex items-center gap-2 ${
                          canPreviewLocal ? 'cursor-pointer hover:border-[#00a884]' : ''
                        }`}
                      >
                        {att.kind === 'image' && att.previewUrl ? (
                          <img src={att.previewUrl} alt={att.name} className="w-12 h-12 rounded-lg object-cover" />
                        ) : (
                          <div className={`w-12 h-12 rounded-lg flex flex-col items-center justify-center ${
                            att.kind === 'pdf'
                              ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300'
                              : 'bg-slate-100 dark:bg-[#202c33] text-[#00a884]'
                          }`}>
                            <FileText className="w-5 h-5" />
                            {att.kind === 'pdf' && <span className="text-[8px] font-black leading-none mt-0.5">PDF</span>}
                          </div>
                        )}
                        <div className="max-w-[120px] pr-4">
                          <p className="text-[11px] font-bold truncate text-slate-800 dark:text-slate-100">{att.name}</p>
                          <p className="text-[10px] text-slate-500">
                            {formatFileSize(att.size)}
                            {canPreviewLocal ? ' · Preview' : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePendingAttachment(att.id);
                          }}
                          aria-label={`Remove ${att.name}`}
                          className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-slate-800 text-white flex items-center justify-center shadow"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      );
                    })}
                  </div>
                )}

                {/* Main Composer Row */}
                <div className="flex items-end gap-2 relative">
                  {/* Hidden file inputs for Photo, Camera (mobile), Document (Points 36, 39) */}
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => { queueFilesForPreview(e.target.files); e.target.value = ''; }}
                  />
                  <input
                    ref={cameraInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => { queueFilesForPreview(e.target.files); e.target.value = ''; }}
                  />
                  <input
                    ref={docInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.zip"
                    multiple
                    className="hidden"
                    onChange={(e) => { queueFilesForPreview(e.target.files); e.target.value = ''; }}
                  />

                  {/* Attachment Popover Menu (Point 36) */}
                  <div ref={attachMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => { setShowAttachMenu((p) => !p); setShowEmojiPicker(false); }}
                      aria-label="Attach photo, document, or voice note"
                      className="w-11 h-11 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
                    >
                      <Paperclip className="w-5 h-5" />
                    </button>
                    {showAttachMenu && (
                      <div className="absolute left-0 bottom-14 z-30 w-48 rounded-2xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] shadow-2xl py-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => { setShowAttachMenu(false); photoInputRef.current?.click(); }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-100 dark:hover:bg-[#2a3942] font-semibold"
                        >
                          <ImageIcon className="w-4 h-4 text-sky-500" /> Photo
                        </button>
                        <button
                          type="button"
                          onClick={() => { setShowAttachMenu(false); cameraInputRef.current?.click(); }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-100 dark:hover:bg-[#2a3942] font-semibold sm:hidden"
                        >
                          <Camera className="w-4 h-4 text-rose-500" /> Camera
                        </button>
                        <button
                          type="button"
                          onClick={() => { setShowAttachMenu(false); docInputRef.current?.click(); }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-100 dark:hover:bg-[#2a3942] font-semibold"
                        >
                          <FileText className="w-4 h-4 text-violet-500" /> Document
                        </button>
                        <button
                          type="button"
                          onClick={() => { setShowAttachMenu(false); setIsRecordingVoice(true); }}
                          className="w-full px-3.5 py-2.5 flex items-center gap-3 hover:bg-slate-100 dark:hover:bg-[#2a3942] font-semibold"
                        >
                          <Mic className="w-4 h-4 text-emerald-500" /> Voice note
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Floating Pill Input + Full Emoji Picker (Points 19, 46) */}
                  <div className="wa-composer-pill flex-1 min-w-0 flex items-end gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5">
                    <div ref={emojiPickerRef}>
                      <button
                        type="button"
                        onClick={() => { setShowEmojiPicker((p) => !p); setShowAttachMenu(false); }}
                        aria-label="Open emoji picker"
                        className="w-9 h-9 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#aebac1] hover:bg-black/5 dark:hover:bg-white/10 transition-colors shrink-0"
                      >
                        <Smile className="w-5 h-5" />
                      </button>
                      {showEmojiPicker && (
                        <div className="absolute left-0 sm:left-12 bottom-full mb-2 z-30 max-w-full">
                          <FullEmojiPicker
                            onSelect={(emoji) => {
                              handleInputChange(`${messageInput}${emoji}`);
                              textareaRef.current?.focus();
                            }}
                          />
                        </div>
                      )}
                    </div>

                    <textarea
                      ref={textareaRef}
                      rows={1}
                      value={messageInput}
                      onChange={(e) => handleInputChange(e.target.value)}
                      onPaste={handlePaste}
                      onKeyDown={(e) => {
                        // Enter or Ctrl+Enter sends (Point 92)
                        if (e.key === 'Enter' && (!e.shiftKey || e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          executeSend();
                          return;
                        }
                        // Up arrow on empty composer edits your last message within 15m (Point 92)
                        if (e.key === 'ArrowUp' && !messageInput.trim() && !editingMessage) {
                          const lastOwn = [...activeMessages]
                            .reverse()
                            .find(
                              (m) =>
                                m.senderId === currentUser.id &&
                                !m.deletedForAll &&
                                !m.deletedByModerator &&
                                m.messageType === 'text' &&
                                Date.now() - new Date(m.timestamp).getTime() <= EDIT_WINDOW_MS
                            );
                          if (lastOwn) {
                            e.preventDefault();
                            setEditingMessage(lastOwn);
                            setMessageInput(lastOwn.content || '');
                          }
                        }
                      }}
                      placeholder={
                        editingMessage
                          ? 'Edit your message...'
                          : pendingAttachments.length
                            ? 'Add a caption (optional)...'
                            : 'Type a message'
                      }
                      aria-label="Message composer"
                      className="wa-composer-textarea flex-1 resize-none py-1.5 text-sm leading-snug max-h-32"
                    />
                  </div>

                  {/* Send OR Voice Mic Circular Button (Points 20, 40, 87) */}
                  {messageInput.trim() || pendingAttachments.length > 0 || editingMessage ? (
                    <button
                      type="button"
                      disabled={slowModeCountdown > 0}
                      onClick={() => executeSend()}
                      aria-label={slowModeCountdown > 0 ? `Slow mode ${slowModeCountdown} seconds` : 'Send message'}
                      className={`w-11 h-11 rounded-full flex items-center justify-center shadow-sm transition-all shrink-0 disabled:opacity-50 ${activeAccentBg}`}
                    >
                      {slowModeCountdown > 0 ? (
                        <span className="text-xs font-extrabold tabular-nums">{slowModeCountdown}s</span>
                      ) : (
                        <SendHorizontal className="w-5 h-5" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsRecordingVoice(true)}
                      aria-label="Record voice note"
                      title="Record voice note"
                      className={`w-11 h-11 rounded-full flex items-center justify-center shadow-sm transition-all shrink-0 ${activeAccentBg}`}
                    >
                      <Mic className="w-5 h-5" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* OVERLAYS, MODALS & DRAWERS */}
      <MessageContextMenu
        message={contextMenu?.message}
        position={contextMenu?.position}
        currentUser={currentUser}
        userRole={userRole}
        onClose={() => setContextMenu(null)}
        onReact={handleToggleReaction}
        onReply={(msg) => { setEditingMessage(null); setReplyingTo(msg); textareaRef.current?.focus(); }}
        onCopy={handleCopyText}
        onForward={(msgs) => setForwardMessages(msgs)}
        onStar={handleToggleStar}
        onPin={handleTogglePin}
        onEdit={(msg) => { setReplyingTo(null); setEditingMessage(msg); setMessageInput(msg.content || ''); textareaRef.current?.focus(); }}
        onDelete={(msg) => setDeleteModalMsg(msg)}
        onInfo={(msg) => setInfoDrawerMsg(msg)}
        onReport={(msg) => setReportModalMsg(msg)}
        onEnterMultiSelect={(msgId) => {
          setMultiSelectMode(true);
          setSelectedMsgIds(new Set([msgId]));
        }}
      />

      <ReactionDetailsModal
        message={reactionDetailsMsg}
        currentUserId={currentUser.id}
        onToggleReaction={handleToggleReaction}
        onClose={() => setReactionDetailsMsg(null)}
      />

      <DeleteMessageModal
        message={deleteModalMsg}
        currentUserId={currentUser.id}
        userRole={userRole}
        onDeleteScope={handleDeleteScope}
        onClose={() => setDeleteModalMsg(null)}
      />

      <ForwardModal
        messagesToForward={forwardMessages}
        targets={forwardTargets}
        onConfirmForward={handleConfirmForward}
        onClose={() => setForwardMessages([])}
      />

      <MessageInfoDrawer
        message={infoDrawerMsg}
        onClose={() => setInfoDrawerMsg(null)}
      />

      <ConversationInfoDrawer
        open={showInfoDrawer}
        onClose={() => setShowInfoDrawer(false)}
        conversationId={activeContactId}
        contact={activeContact}
        cohortChannel={activeCohortChannel}
        channelSetting={activeChannelSetting}
        isOnline={activeContact ? onlineContactIds.has(activeContact.id) : false}
        messages={activeMessages}
        preference={activePreference}
        currentUser={currentUser}
        userRole={userRole}
        onUpdatePreference={handleUpdatePreference}
        onClearChat={handleClearChat}
        onUpdateChannelSettings={handleUpdateChannelSettings}
        onOpenImageLightbox={(mediaUrl, msgObj) => openThreadMediaViewer(mediaUrl, msgObj)}
        onOpenExternalLink={(url) => setExternalLinkUrl(url)}
      />

      <ImageLightbox
        images={lightboxState.images}
        currentIndex={lightboxState.index}
        onChangeIndex={(idx) => setLightboxState((prev) => ({ ...prev, index: idx }))}
        onClose={() => setLightboxState({ images: [], index: -1 })}
      />

      <ReportMessageModal
        message={reportModalMsg}
        onSubmitReport={handleSubmitReport}
        onClose={() => setReportModalMsg(null)}
      />

      <AdminAuditDrawer
        open={showAuditDrawer}
        data={auditData}
        loading={auditLoading}
        onResolveReport={handleResolveReport}
        onClose={() => setShowAuditDrawer(false)}
      />

      <StarredMessagesModal
        open={showStarredModal}
        messages={starredMessages}
        onJumpTo={(msg) => jumpToMessage(msg.id, getConversationId(msg, currentUser.id))}
        onUnstar={handleToggleStar}
        onClose={() => setShowStarredModal(false)}
      />

      <ChatSettingsModal
        open={showSettingsModal}
        settings={chatSettings}
        privacy={privacy}
        notifPermission={notifPermission}
        onUpdateSettings={handleUpdateChatSettings}
        onUpdatePrivacy={handleUpdatePrivacy}
        onRequestNotifPermission={handleRequestNotifPermission}
        onClose={() => setShowSettingsModal(false)}
      />

      <ExternalLinkModal
        url={externalLinkUrl}
        onClose={() => setExternalLinkUrl(null)}
      />

      <SensitiveInfoModal
        detectedKind={sensitiveWarning?.detectedKind}
        onConfirmSend={() => sensitiveWarning?.bypassFn?.()}
        onCancel={() => setSensitiveWarning(null)}
      />
    </div>
  );
}
