import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CircleDot,
  GraduationCap,
  HeartHandshake,
  Inbox,
  Info,
  Megaphone,
  MessageCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Users,
  Video,
  VideoOff,
  Wallet,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getSocketClient } from '../utils/socketClient';

const PREFS_STORAGE_KEY = 'riseher_user_preferences_v1';

function readNotificationPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}');
    return {
      classReminders: saved.classReminders ?? true,
      chatAlerts: saved.chatAlerts ?? true
    };
  } catch {
    return { classReminders: true, chatAlerts: true };
  }
}

function formatDurationCompact(startedAt, endedAt) {
  if (!startedAt || !endedAt) return null;
  const sec = Math.max(0, Math.round((new Date(endedAt).valueOf() - new Date(startedAt).valueOf()) / 1000));
  if (!Number.isFinite(sec) || sec < 60) return null;
  const mins = Math.round(sec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

function getCategoryMeta(item) {
  const type = String(item?.type || 'system').toLowerCase();
  const link = String(item?.link || '').toLowerCase();
  const title = String(item?.title || '').toLowerCase();

  if (type === 'live_session' || link.startsWith('#/live/')) {
    let liveStatus = String(item?.liveSessionStatus || '').toUpperCase();
    if (!liveStatus) {
      if (title.includes('scheduled') || title.includes('upcoming')) {
        liveStatus = 'UPCOMING';
      } else if (item?.createdAt && Date.now() - new Date(item.createdAt).valueOf() > 6 * 60 * 60 * 1000) {
        liveStatus = 'ENDED';
      } else {
        liveStatus = 'LIVE';
      }
    }

    if (liveStatus === 'ENDED') {
      const dur = formatDurationCompact(item?.liveStartedAt, item?.liveEndedAt);
      return {
        key: 'live',
        label: 'Live Class',
        liveState: 'ENDED',
        statusBadge: dur ? `Ended · ${dur}` : 'Ended',
        icon: VideoOff,
        iconClass: 'text-slate-400 dark:text-slate-500',
        avatarBg: 'bg-slate-100 dark:bg-slate-800/80',
        actionLabel: 'View session summary'
      };
    }

    if (liveStatus === 'UPCOMING') {
      return {
        key: 'live',
        label: 'Live Class',
        liveState: 'UPCOMING',
        statusBadge: 'Upcoming',
        icon: Calendar,
        iconClass: 'text-indigo-600 dark:text-indigo-400',
        avatarBg: 'bg-indigo-50 dark:bg-indigo-500/15',
        actionLabel: 'View class details'
      };
    }

    // LIVE (currently ongoing)
    return {
      key: 'live',
      label: 'Live Class',
      liveState: 'LIVE',
      statusBadge: 'Live now',
      icon: Radio,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      avatarBg: 'bg-emerald-500/15 ring-2 ring-emerald-500/30',
      isOngoingLive: true,
      actionLabel: 'Join live now'
    };
  }
  if (type === 'mentorship' || link.includes('mentorship') || link.includes('courses')) {
    return {
      key: 'mentorship',
      label: 'Mentorship',
      icon: HeartHandshake,
      iconClass: 'text-indigo-600 dark:text-indigo-400',
      avatarBg: 'bg-indigo-50 dark:bg-indigo-500/15',
      actionLabel: 'Open mentorship'
    };
  }
  if (type === 'school_report' || link.includes('school-reports')) {
    return {
      key: 'reports',
      label: 'School Report',
      icon: Building2,
      iconClass: 'text-teal-600 dark:text-teal-400',
      avatarBg: 'bg-teal-50 dark:bg-teal-500/15',
      actionLabel: 'View school reports'
    };
  }
  if (type === 'message' || link.includes('chat')) {
    return {
      key: 'messages',
      label: 'Message',
      icon: MessageCircle,
      iconClass: 'text-emerald-600 dark:text-emerald-400',
      avatarBg: 'bg-emerald-50 dark:bg-emerald-500/15',
      actionLabel: 'Open messages'
    };
  }
  if (type === 'announcement' || link.includes('announcements')) {
    return {
      key: 'broadcasts',
      label: 'Broadcast',
      icon: Megaphone,
      iconClass: 'text-[#1a365f] dark:text-[#fdc306]',
      avatarBg: 'bg-blue-50 dark:bg-[#fdc306]/15',
      actionLabel: 'View broadcasts'
    };
  }
  if (type === 'allowance') {
    return {
      key: 'support',
      label: 'My Allowance',
      icon: Wallet,
      iconClass: 'text-amber-600 dark:text-amber-400',
      avatarBg: 'bg-amber-50 dark:bg-amber-500/15',
      actionLabel: 'View my allowance'
    };
  }
  if (type === 'support' || link.includes('assistance')) {
    return {
      key: 'support',
      label: 'Support',
      icon: Wallet,
      iconClass: 'text-amber-600 dark:text-amber-400',
      avatarBg: 'bg-amber-50 dark:bg-amber-500/15',
      actionLabel: 'View support'
    };
  }
  if (type === 'program' || link.includes('friendly-weeks') || link.includes('academic-results')) {
    const isAcademic = link.includes('academic') || title.includes('academic') || title.includes('result');
    return {
      key: 'program',
      label: isAcademic ? 'Academics' : 'Friendly Week',
      icon: isAcademic ? GraduationCap : Users,
      iconClass: 'text-purple-600 dark:text-purple-400',
      avatarBg: 'bg-purple-50 dark:bg-purple-500/15',
      actionLabel: isAcademic ? 'View academic results' : 'Open Friendly Weeks'
    };
  }
  if (type === 'alert') {
    return {
      key: 'system',
      label: 'Security & Alert',
      icon: ShieldAlert,
      iconClass: 'text-amber-600 dark:text-amber-400',
      avatarBg: 'bg-amber-50 dark:bg-amber-500/15',
      actionLabel: null
    };
  }
  return {
    key: 'system',
    label: 'System',
    icon: Info,
    iconClass: 'text-slate-600 dark:text-slate-300',
    avatarBg: 'bg-slate-100 dark:bg-slate-700/60',
    actionLabel: title.includes('password') ? 'Update in profile' : null
  };
}

function resolveNavigationTarget(item, userRole) {
  const link = String(item?.link || '').trim();
  const type = String(item?.type || '').toLowerCase();
  const title = String(item?.title || '').toLowerCase();

  if (type === 'live_session' || link.startsWith('#/live/')) {
    return { view: null, hash: link || '#/mentorship' };
  }

  const hashMatch = link.match(/^#\/([^/?#]+)/);
  if (hashMatch) {
    let view = hashMatch[1];
    if (view === 'courses' || view === 'catalog' || view === 'tasks' || view === 'curriculum') {
      view = 'mentorship';
    }
    if (view === 'announcements' && userRole === 'collaborator') {
      return { view: 'school-reports', hash: '#/school-reports' };
    }
    return { view, hash: `#/${view}` };
  }

  if (type === 'school_report') return { view: 'school-reports', hash: '#/school-reports' };
  if (type === 'mentorship') return { view: 'mentorship', hash: '#/mentorship' };
  if (type === 'message') return { view: 'chat', hash: '#/chat' };
  if (type === 'announcement') {
    return userRole === 'collaborator'
      ? { view: 'school-reports', hash: '#/school-reports' }
      : { view: 'announcements', hash: '#/announcements' };
  }
  if (type === 'support') return { view: 'assistance', hash: '#/assistance' };
  if (type === 'program') {
    if (title.includes('academic') || title.includes('transcript')) {
      return { view: 'academic-results', hash: '#/academic-results' };
    }
    return { view: 'friendly-weeks', hash: '#/friendly-weeks' };
  }
  if (title.includes('password') || title.includes('security')) {
    return { view: 'profile', hash: '#/profile' };
  }
  return null;
}

function formatRelativeTime(dateString) {
  if (!dateString) return 'Just now';
  const date = new Date(dateString);
  if (Number.isNaN(date.valueOf())) return 'Just now';
  const diffMs = Date.now() - date.valueOf();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function getDateGroupLabel(dateString) {
  if (!dateString) return 'Today';
  const date = new Date(dateString);
  if (Number.isNaN(date.valueOf())) return 'Earlier';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).valueOf();
  const startOfYesterday = startOfToday - 24 * 60 * 60 * 1000;
  const ts = date.valueOf();
  if (ts >= startOfToday) return 'Today';
  if (ts >= startOfYesterday) return 'Yesterday';
  return 'Earlier';
}

const CATEGORY_LABELS = {
  all: 'All',
  live: 'Live',
  mentorship: 'Mentorship',
  messages: 'Messages',
  broadcasts: 'Broadcasts',
  reports: 'Reports',
  program: 'Program',
  support: 'Support',
  system: 'System'
};

export default function NotificationBell({ setCurrentView, userRole, isDarkMode }) {
  const [notifications, setNotifications] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState(false);

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'unread'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [bellPulse, setBellPulse] = useState(false);
  const [incomingToast, setIncomingToast] = useState(null);
  const [undoBanner, setUndoBanner] = useState(null);
  const [clearingRead, setClearingRead] = useState(false);

  const isOpenRef = useRef(isOpen);
  const searchInputRef = useRef(null);
  const pendingDeleteRef = useRef(null);
  const toastTimerRef = useRef(null);
  const hasInteractedRef = useRef(false);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  // Focus search input when toggled open
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Close drawer on Escape & lock background scroll while open
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (searchOpen && searchQuery) {
          setSearchQuery('');
        } else {
          setIsOpen(false);
        }
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, searchOpen, searchQuery]);

  const flushPendingDelete = useCallback(async () => {
    const pending = pendingDeleteRef.current;
    if (!pending) return;
    clearTimeout(pending.timerId);
    pendingDeleteRef.current = null;
    setUndoBanner(null);
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      await fetch(`/api/notifications/${pending.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      console.error('Failed to finalize dismissed notification:', err);
    }
  }, []);

  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    setFetchError(false);
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const query = hasInteractedRef.current ? '?seed=0' : '';
      const res = await fetch(`/api/notifications${query}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        const pendingId = pendingDeleteRef.current?.id;
        const cleanList = (Array.isArray(data) ? data : []).filter((n) => n.id !== pendingId);
        setNotifications(cleanList);
      } else {
        setFetchError(true);
      }
    } catch (err) {
      console.error('Failed to load notifications', err);
      setFetchError(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => fetchNotifications({ silent: true }), 30000);

    const token = localStorage.getItem('token');
    let socket = null;

    const handleNewNotification = (payload) => {
      setBellPulse(true);
      window.setTimeout(() => setBellPulse(false), 1200);
      fetchNotifications({ silent: true });

      if (payload && payload.type !== 'live_session' && !isOpenRef.current) {
        const prefs = readNotificationPrefs();
        if (payload.type === 'message' && !prefs.chatAlerts) return;
        if (payload.type === 'mentorship' && !prefs.classReminders) return;

        setIncomingToast({
          id: payload.id || `toast-${Date.now()}`,
          title: payload.title || 'New Notification',
          message: payload.message || '',
          type: payload.type || 'system',
          link: payload.link || null
        });
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = window.setTimeout(() => setIncomingToast(null), 5500);
      }
    };

    const handleLiveStatusChange = (data, forcedStatus = null) => {
      const sid = data?.sessionId || data?.id;
      const nextStatus = forcedStatus || (data?.status ? String(data.status).toUpperCase() : null);
      if (sid && nextStatus) {
        setNotifications((prev) =>
          prev.map((n) => {
            const matchId = n.liveSessionId || String(n.link || '').match(/#\/live\/([^/?#]+)/i)?.[1];
            if (String(matchId) !== String(sid)) return n;
            return {
              ...n,
              liveSessionId: sid,
              liveSessionStatus: nextStatus,
              liveEndedAt: nextStatus === 'ENDED' ? (data?.endedAt || new Date().toISOString()) : n.liveEndedAt,
              liveStartedAt: nextStatus === 'LIVE' ? (data?.startedAt || new Date().toISOString()) : n.liveStartedAt
            };
          })
        );
      }
      fetchNotifications({ silent: true });
    };

    const onLiveStarted = (data) => handleLiveStatusChange(data, 'LIVE');
    const onLiveEnded = (data) => handleLiveStatusChange(data, 'ENDED');
    const onLiveChanged = (data) => handleLiveStatusChange(data, null);

    if (token) {
      socket = getSocketClient();
      socket.on('notification:new', handleNewNotification);
      socket.on('live:session-started', onLiveStarted);
      socket.on('live:session-ended', onLiveEnded);
      socket.on('live:session-status-changed', onLiveChanged);
    }

    return () => {
      clearInterval(interval);
      window.clearTimeout(toastTimerRef.current);
      if (socket) {
        socket.off('notification:new', handleNewNotification);
        socket.off('live:session-started', onLiveStarted);
        socket.off('live:session-ended', onLiveEnded);
        socket.off('live:session-status-changed', onLiveChanged);
      }
      flushPendingDelete();
    };
  }, [fetchNotifications, flushPendingDelete]);

  const handleMarkAllRead = async () => {
    hasInteractedRef.current = true;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const token = localStorage.getItem('token');
      await fetch('/api/notifications/read-all', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      console.error('Failed to mark all as read', err);
      fetchNotifications({ silent: true });
    }
  };

  const handleToggleRead = async (item, e) => {
    if (e) e.stopPropagation();
    hasInteractedRef.current = true;
    const nextIsRead = !item.isRead;
    setNotifications((prev) => prev.map((n) => (n.id === item.id ? { ...n, isRead: nextIsRead } : n)));
    try {
      const token = localStorage.getItem('token');
      const endpoint = nextIsRead ? `/api/notifications/${item.id}/read` : `/api/notifications/${item.id}/unread`;
      await fetch(endpoint, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      console.error('Failed to update notification read status', err);
      fetchNotifications({ silent: true });
    }
  };

  const handleMarkSingleRead = async (id) => {
    hasInteractedRef.current = true;
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      const token = localStorage.getItem('token');
      await fetch(`/api/notifications/${id}/read`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch (err) {
      console.error('Failed to mark notification as read', err);
    }
  };

  const handleDismissNotification = async (item, e) => {
    if (e) e.stopPropagation();
    hasInteractedRef.current = true;

    if (pendingDeleteRef.current) {
      await flushPendingDelete();
    }

    const index = notifications.findIndex((n) => n.id === item.id);
    setNotifications((prev) => prev.filter((n) => n.id !== item.id));
    setUndoBanner({ item, index: Math.max(0, index) });

    const timerId = window.setTimeout(() => {
      flushPendingDelete();
    }, 4500);

    pendingDeleteRef.current = { id: item.id, timerId };
  };

  const handleUndoDismiss = () => {
    const pending = pendingDeleteRef.current;
    if (pending) {
      clearTimeout(pending.timerId);
      pendingDeleteRef.current = null;
    }
    if (undoBanner?.item) {
      setNotifications((prev) => {
        if (prev.some((n) => n.id === undoBanner.item.id)) return prev;
        const copy = [...prev];
        copy.splice(Math.min(undoBanner.index, copy.length), 0, undoBanner.item);
        return copy;
      });
    }
    setUndoBanner(null);
  };

  const handleClearRead = async () => {
    if (clearingRead) return;
    hasInteractedRef.current = true;
    setClearingRead(true);
    const snapshot = notifications;
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/notifications/clear-read', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        setNotifications(snapshot);
      }
    } catch (err) {
      console.error('Failed to clear read notifications', err);
      setNotifications(snapshot);
    } finally {
      setClearingRead(false);
    }
  };

  const handleNotificationClick = (item) => {
    if (!item.isRead && item.id) {
      handleMarkSingleRead(item.id);
    }

    const target = resolveNavigationTarget(item, userRole);
    if (!target) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        if (next.has(item.id)) next.delete(item.id);
        else next.add(item.id);
        return next;
      });
      return;
    }

    setIsOpen(false);
    setIncomingToast(null);
    if (target.view && setCurrentView) {
      setCurrentView(target.view);
    }
    if (target.hash) {
      window.location.hash = target.hash;
    }
  };

  const toggleExpand = (id, e) => {
    e.stopPropagation();
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const unreadCount = useMemo(() => notifications.filter((n) => !n.isRead).length, [notifications]);
  const readCount = notifications.length - unreadCount;
  const liveOngoingCount = useMemo(
    () => notifications.filter((n) => getCategoryMeta(n).liveState === 'LIVE').length,
    [notifications]
  );

  const availableCategories = useMemo(() => {
    const counts = {};
    notifications.forEach((n) => {
      const key = getCategoryMeta(n).key;
      counts[key] = (counts[key] || 0) + 1;
    });
    const keys = Object.keys(counts);
    return keys.length > 1 ? ['all', ...keys].map((key) => ({ key, count: key === 'all' ? notifications.length : counts[key] })) : [];
  }, [notifications]);

  useEffect(() => {
    if (categoryFilter !== 'all' && !availableCategories.some((c) => c.key === categoryFilter)) {
      setCategoryFilter('all');
    }
  }, [availableCategories, categoryFilter]);

  const filteredNotifications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return notifications.filter((item) => {
      if (activeTab === 'unread' && item.isRead) return false;
      if (categoryFilter !== 'all' && getCategoryMeta(item).key !== categoryFilter) return false;
      if (q) {
        const hay = `${item.title || ''} ${item.message || ''} ${getCategoryMeta(item).label}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notifications, activeTab, categoryFilter, searchQuery]);

  const groupedNotifications = useMemo(() => {
    const order = ['Today', 'Yesterday', 'Earlier'];
    const map = { Today: [], Yesterday: [], Earlier: [] };
    filteredNotifications.forEach((item) => {
      const bucket = getDateGroupLabel(item.createdAt);
      map[bucket].push(item);
    });
    return order
      .filter((label) => map[label].length > 0)
      .map((label) => ({ label, items: map[label] }));
  }, [filteredNotifications]);

  const footerPrimary =
    userRole === 'collaborator'
      ? { label: 'School Reports', view: 'school-reports', hash: '#/school-reports', icon: Building2 }
      : { label: 'Broadcasts', view: 'announcements', hash: '#/announcements', icon: Megaphone };

  const FooterIcon = footerPrimary.icon;

  const portalContent = (
    <div className={isDarkMode ? 'dark' : ''}>
      {/* Sleek Non-Intrusive Real-Time Toast */}
      <AnimatePresence>
        {incomingToast && !isOpen && (
          <motion.div
            initial={{ opacity: 0, x: 28, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            role="status"
            className="fixed right-4 top-20 sm:right-6 z-[85] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-slate-200/90 dark:border-[#2c405b] bg-white/95 dark:bg-[#18263a]/95 backdrop-blur-md p-4 shadow-2xl"
          >
            {(() => {
              const meta = getCategoryMeta(incomingToast);
              const ToastIcon = meta.icon;
              return (
                <div className="flex items-start gap-3">
                  <div className={`flex h-9 w-9 items-center justify-center rounded-xl shrink-0 ${meta.avatarBg}`}>
                    <ToastIcon size={16} className={meta.iconClass} />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleNotificationClick(incomingToast)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-400">
                      {meta.label} · Just now
                    </span>
                    <p className="text-[13px] font-extrabold text-slate-900 dark:text-white truncate mt-0.5">
                      {incomingToast.title}
                    </p>
                    {incomingToast.message && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 mt-0.5 leading-relaxed">
                        {incomingToast.message}
                      </p>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIncomingToast(null)}
                    aria-label="Close notification toast"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#20324a] shrink-0 transition"
                  >
                    <X size={14} />
                  </button>
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Right-Side Slide-Over Notification Drawer */}
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[90] flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-slate-950/35 dark:bg-[#000320]/60 backdrop-blur-[2px]"
              aria-hidden="true"
            />

            {/* Drawer Surface */}
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Notifications inbox"
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 flex h-dvh w-full sm:w-[440px] md:w-[460px] flex-col bg-white dark:bg-[#142033] text-slate-900 dark:text-slate-100 shadow-2xl border-l border-slate-200/80 dark:border-[#2c405b]"
            >
              {/* Top Header */}
              <div className="shrink-0 px-5 sm:px-6 pt-5 pb-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                      Inbox
                    </h2>
                    {liveOngoingCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                        {liveOngoingCount} live
                      </span>
                    )}
                    {unreadCount > 0 ? (
                      <span className="inline-flex items-center rounded-full bg-[#1a365f]/10 dark:bg-[#fdc306]/15 px-2.5 py-0.5 text-[11px] font-extrabold text-[#1a365f] dark:text-[#fdc306] tabular-nums">
                        {unreadCount} unread
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 size={11} /> All read
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#1a365f] dark:text-[#fdc306] hover:bg-slate-100 dark:hover:bg-[#1e2f47] transition"
                      >
                        <CheckCheck size={14} />
                        <span>Mark all read</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSearchOpen((prev) => {
                          if (prev) setSearchQuery('');
                          return !prev;
                        });
                      }}
                      title="Search notifications"
                      aria-label="Search notifications"
                      className={`p-2 rounded-lg transition ${
                        searchOpen
                          ? 'bg-slate-100 dark:bg-[#1e2f47] text-[#1a365f] dark:text-[#fdc306]'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1e2f47]'
                      }`}
                    >
                      <Search size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => fetchNotifications({ silent: true })}
                      disabled={refreshing}
                      title="Refresh"
                      aria-label="Refresh notifications"
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1e2f47] transition disabled:opacity-50"
                    >
                      <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsOpen(false)}
                      title="Close (Esc)"
                      aria-label="Close notifications"
                      className="p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-[#1e2f47] transition"
                    >
                      <X size={17} />
                    </button>
                  </div>
                </div>

                {/* Expandable Search Input */}
                <AnimatePresence>
                  {searchOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="relative mt-3">
                        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          ref={searchInputRef}
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search notifications…"
                          className="w-full rounded-xl border border-slate-200 dark:border-[#2c405b] bg-slate-50 dark:bg-[#111a28] pl-9 pr-8 py-2 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 outline-none focus:border-[#1a365f] dark:focus:border-[#fdc306] transition"
                        />
                        {searchQuery && (
                          <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            aria-label="Clear search"
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                          >
                            <X size={13} />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Clean Underline Tabs */}
              <div className="shrink-0 px-5 sm:px-6 border-b border-slate-200/80 dark:border-[#2c405b] flex items-center justify-between gap-3">
                <div className="flex items-center gap-5">
                  {[
                    { id: 'all', label: 'All', count: notifications.length },
                    { id: 'unread', label: 'Unread', count: unreadCount }
                  ].map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`relative pb-3 pt-1 text-xs font-bold transition flex items-center gap-1.5 ${
                          isActive
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        <span>{tab.label}</span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
                            isActive
                              ? 'bg-slate-900/8 dark:bg-white/10 text-slate-800 dark:text-white'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {tab.count}
                        </span>
                        {isActive && (
                          <motion.span
                            layoutId="notif-drawer-tab-indicator"
                            className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-[#1a365f] dark:bg-[#fdc306]"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {readCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearRead}
                    disabled={clearingRead}
                    className="pb-2.5 text-[11px] font-bold text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 transition disabled:opacity-50"
                  >
                    {clearingRead ? 'Clearing…' : 'Clear read'}
                  </button>
                )}
              </div>

              {/* Quiet Category Filter Strip (only when 2+ categories exist) */}
              {availableCategories.length > 0 && (
                <div className="shrink-0 px-5 sm:px-6 py-2.5 border-b border-slate-100 dark:border-[#22344d] bg-slate-50/50 dark:bg-[#111a28]/40 flex items-center gap-1.5 overflow-x-auto">
                  {availableCategories.map((cat) => {
                    const active = categoryFilter === cat.key;
                    return (
                      <button
                        key={cat.key}
                        type="button"
                        onClick={() => setCategoryFilter(cat.key)}
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold transition tabular-nums ${
                          active
                            ? 'bg-[#1a365f] text-white dark:bg-[#fdc306] dark:text-[#111a28]'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-[#1e2f47] hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        {CATEGORY_LABELS[cat.key] || cat.key}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Sync Error Banner */}
              {fetchError && (
                <div className="shrink-0 px-5 sm:px-6 py-2.5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200/70 dark:border-amber-800/50 flex items-center justify-between gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                  <span>Unable to sync latest notifications.</span>
                  <button
                    type="button"
                    onClick={() => fetchNotifications({ silent: true })}
                    className="font-extrabold underline hover:opacity-80"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Main Scrollable Inbox Stream */}
              <div className="flex-1 overflow-y-auto">
                {loading ? (
                  <div className="px-5 sm:px-6 py-5 space-y-5">
                    {[1, 2, 3, 4].map((n) => (
                      <div key={n} className="flex items-start gap-3.5 animate-pulse">
                        <div className="h-10 w-10 rounded-2xl bg-slate-100 dark:bg-[#1e2f47] shrink-0" />
                        <div className="flex-1 space-y-2 pt-1">
                          <div className="h-2.5 w-24 rounded bg-slate-100 dark:bg-[#1e2f47]" />
                          <div className="h-3.5 w-4/5 rounded bg-slate-100 dark:bg-[#1e2f47]" />
                          <div className="h-3 w-full rounded bg-slate-100 dark:bg-[#1e2f47]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredNotifications.length === 0 ? (
                  <div className="flex h-full min-h-[300px] flex-col items-center justify-center px-8 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 dark:bg-[#1e2f47] text-slate-400 dark:text-slate-400 mb-4">
                      {activeTab === 'unread' ? (
                        <CheckCircle2 size={26} className="text-emerald-500" />
                      ) : (
                        <Inbox size={26} />
                      )}
                    </div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {searchQuery
                        ? 'No matching notifications'
                        : activeTab === 'unread'
                        ? 'Zero unread notifications'
                        : categoryFilter !== 'all'
                        ? `No ${CATEGORY_LABELS[categoryFilter]?.toLowerCase() || ''} alerts`
                        : 'Your inbox is clear'}
                    </h3>
                    <p className="mt-1.5 max-w-xs text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                      {searchQuery
                        ? `Nothing matched "${searchQuery}". Try a different keyword.`
                        : activeTab === 'unread'
                        ? 'You have read everything in your inbox.'
                        : 'Updates for live classes, mentorship sessions, broadcasts, and messages will show up here.'}
                    </p>
                    {(activeTab !== 'all' || categoryFilter !== 'all' || searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('all');
                          setCategoryFilter('all');
                          setSearchQuery('');
                        }}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 dark:bg-[#1e2f47] hover:bg-slate-200 dark:hover:bg-[#273c59] px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
                      >
                        Reset filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="pb-4">
                    {groupedNotifications.map((group) => (
                      <section key={group.label} aria-label={group.label}>
                        <div className="sticky top-0 z-10 px-5 sm:px-6 py-2 bg-white/95 dark:bg-[#142033]/95 backdrop-blur-sm border-b border-slate-100 dark:border-[#22344d]">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                            {group.label}
                          </span>
                        </div>

                        <div className="divide-y divide-slate-100 dark:divide-[#22344d]">
                          {group.items.map((item) => {
                            const meta = getCategoryMeta(item);
                            const TypeIcon = meta.icon;
                            const navTarget = resolveNavigationTarget(item, userRole);
                            const isLongMessage = (item.message || '').length > 140;
                            const isExpanded = expandedIds.has(item.id);
                            const exactDate = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';

                            const isEndedLive = meta.liveState === 'ENDED';
                            const isOngoingLive = meta.liveState === 'LIVE';
                            const isUpcomingLive = meta.liveState === 'UPCOMING';

                            return (
                              <article
                                key={item.id}
                                className={`relative px-5 sm:px-6 py-4 transition-colors group ${
                                  isOngoingLive
                                    ? 'bg-emerald-50/55 dark:bg-emerald-950/25 hover:bg-emerald-50/90 dark:hover:bg-emerald-950/40'
                                    : isEndedLive
                                    ? 'bg-slate-50/60 dark:bg-[#111a28]/55 hover:bg-slate-100/70 dark:hover:bg-[#18263a]/80'
                                    : !item.isRead
                                    ? 'bg-[#f6f9ff] dark:bg-[#1a2b43]/75 hover:bg-[#eef4ff] dark:hover:bg-[#1f334f]'
                                    : 'bg-white dark:bg-[#142033] hover:bg-slate-50/80 dark:hover:bg-[#18263a]'
                                }`}
                              >
                                {/* Left Accent Indicator Bar */}
                                {isOngoingLive ? (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-0 top-3 bottom-3 w-[3.5px] rounded-r-full bg-emerald-500"
                                  />
                                ) : !item.isRead && !isEndedLive ? (
                                  <span
                                    aria-hidden="true"
                                    className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#f74f22] dark:bg-[#fdc306]"
                                  />
                                ) : null}

                                <div className="flex items-start gap-3.5">
                                  {/* Icon Avatar */}
                                  <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${meta.avatarBg}`}
                                  >
                                    <TypeIcon size={17} className={`${meta.iconClass} ${isOngoingLive ? 'animate-pulse' : ''}`} />
                                  </div>

                                  {/* Body */}
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center justify-between gap-2 mb-1">
                                      <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                                        {!item.isRead && !isOngoingLive && !isEndedLive && (
                                          <span className="h-1.5 w-1.5 rounded-full bg-[#f74f22] dark:bg-[#fdc306] shrink-0" />
                                        )}
                                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 truncate">
                                          {meta.label}
                                        </span>
                                        {isOngoingLive && (
                                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                                            {meta.statusBadge}
                                          </span>
                                        )}
                                        {isEndedLive && (
                                          <span className="inline-flex items-center rounded-full bg-slate-200/80 dark:bg-slate-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                            {meta.statusBadge}
                                          </span>
                                        )}
                                        {isUpcomingLive && (
                                          <span className="inline-flex items-center rounded-full bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-200/70 dark:border-indigo-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                                            {meta.statusBadge}
                                          </span>
                                        )}
                                      </div>
                                      <time
                                        title={exactDate}
                                        className="text-[11px] font-medium text-slate-400 dark:text-slate-500 shrink-0 tabular-nums"
                                      >
                                        {formatRelativeTime(item.createdAt)}
                                      </time>
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => handleNotificationClick(item)}
                                      className="w-full text-left focus:outline-none"
                                    >
                                      <h3
                                        className={`text-[13.5px] leading-snug break-words ${
                                          isEndedLive
                                            ? 'font-semibold text-slate-500 dark:text-slate-400'
                                            : !item.isRead || isOngoingLive
                                            ? 'font-extrabold text-slate-900 dark:text-white'
                                            : 'font-semibold text-slate-700 dark:text-slate-300'
                                        }`}
                                      >
                                        {item.title}
                                      </h3>
                                      <p
                                        className={`mt-1 text-[12.5px] leading-relaxed break-words ${
                                          isEndedLive
                                            ? 'text-slate-500 dark:text-slate-400/80'
                                            : 'text-slate-600 dark:text-slate-300/85'
                                        } ${isExpanded ? '' : 'line-clamp-3'}`}
                                      >
                                        {isEndedLive && item.liveEndedAt
                                          ? `This live class ended ${formatRelativeTime(item.liveEndedAt)}. ${item.message || ''}`
                                          : item.message}
                                      </p>
                                    </button>

                                    {/* Bottom Action & Quiet Controls Row */}
                                    <div className="mt-2.5 flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-3 min-w-0">
                                        {navTarget && meta.actionLabel && (
                                          <button
                                            type="button"
                                            onClick={() => handleNotificationClick(item)}
                                            className={`inline-flex items-center gap-1.5 text-xs font-bold transition ${
                                              isOngoingLive
                                                ? 'rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 shadow-sm'
                                                : isEndedLive
                                                ? 'rounded-lg border border-slate-200 dark:border-[#2c405b] bg-white dark:bg-[#18263a] px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-900 dark:hover:text-white'
                                                : 'text-[#1a365f] dark:text-[#fdc306] hover:underline'
                                            }`}
                                          >
                                            {isOngoingLive && <Video size={13} />}
                                            <span>{meta.actionLabel}</span>
                                            <ArrowRight size={12} />
                                          </button>
                                        )}

                                        {isLongMessage && (
                                          <button
                                            type="button"
                                            onClick={(e) => toggleExpand(item.id, e)}
                                            className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition"
                                          >
                                            {isExpanded ? (
                                              <>
                                                Less <ChevronUp size={12} />
                                              </>
                                            ) : (
                                              <>
                                                More <ChevronDown size={12} />
                                              </>
                                            )}
                                          </button>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-1 shrink-0 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity">
                                        <button
                                          type="button"
                                          onClick={(e) => handleToggleRead(item, e)}
                                          title={item.isRead ? 'Mark as unread' : 'Mark as read'}
                                          aria-label={item.isRead ? 'Mark notification as unread' : 'Mark notification as read'}
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-[#1a365f] dark:hover:text-[#fdc306] hover:bg-slate-200/60 dark:hover:bg-[#243854] transition"
                                        >
                                          {item.isRead ? <CircleDot size={14} /> : <Check size={14} />}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={(e) => handleDismissNotification(item, e)}
                                          title="Dismiss"
                                          aria-label="Dismiss notification"
                                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-200/60 dark:hover:bg-[#243854] transition"
                                        >
                                          <Trash2 size={14} />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      </section>
                    ))}
                  </div>
                )}
              </div>

              {/* Inline Undo Dismiss Toast Bar */}
              <AnimatePresence>
                {undoBanner && (
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    className="shrink-0 mx-5 mb-3 rounded-xl bg-slate-900 dark:bg-[#0b1320] border border-slate-800 dark:border-[#2c405b] px-4 py-2.5 text-white flex items-center justify-between gap-3 shadow-lg"
                  >
                    <span className="text-xs font-medium truncate">Notification dismissed</span>
                    <button
                      type="button"
                      onClick={handleUndoDismiss}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#fdc306] hover:text-yellow-300 shrink-0 transition"
                    >
                      <RotateCcw size={13} /> Undo
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Grounded Drawer Footer */}
              <div className="shrink-0 px-5 sm:px-6 py-3.5 border-t border-slate-200/80 dark:border-[#2c405b] bg-slate-50/70 dark:bg-[#111a28]/70 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    if (setCurrentView) {
                      setCurrentView(footerPrimary.view);
                      window.location.hash = footerPrimary.hash;
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#1a365f] hover:bg-[#13294a] dark:bg-[#fdc306] dark:hover:bg-yellow-300 px-3.5 py-2 text-xs font-bold text-white dark:text-[#111a28] transition shadow-sm"
                >
                  <FooterIcon size={14} />
                  <span>{footerPrimary.label}</span>
                  <ArrowRight size={13} />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    if (setCurrentView) {
                      setCurrentView('settings');
                      window.location.hash = '#/settings';
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-[#1e2f47] hover:text-slate-900 dark:hover:text-white transition"
                >
                  <Settings size={14} />
                  <span>Preferences</span>
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      {/* Header Bell Trigger */}
      <button
        type="button"
        onClick={() => {
          const next = !isOpen;
          setIsOpen(next);
          if (next) {
            setIncomingToast(null);
            fetchNotifications({ silent: true });
          }
        }}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        title={unreadCount > 0 ? `${unreadCount} unread notifications` : 'Notifications'}
        className={`rise-notification-button relative p-2 sm:p-2.5 rounded-xl transition-all cursor-pointer ${
          isOpen
            ? 'bg-blue-100 dark:bg-slate-800 text-blue-900 dark:text-yellow-400 ring-2 ring-blue-900/15 dark:ring-yellow-400/25'
            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
        }`}
      >
        <motion.span
          animate={bellPulse ? { rotate: [0, -16, 16, -12, 12, 0] } : { rotate: 0 }}
          transition={{ duration: 0.55 }}
          className="inline-flex items-center justify-center"
        >
          <Bell size={18} />
        </motion.span>
        {unreadCount > 0 && (
          <span
            aria-live="polite"
            className="absolute -top-0.5 -right-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#f74f22] px-1 text-[9px] font-black text-white shadow-sm ring-2 ring-white dark:ring-slate-900 tabular-nums"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Portal-mounted Drawer & Real-Time Toast */}
      {typeof document !== 'undefined' ? createPortal(portalContent, document.body) : null}
    </>
  );
}
