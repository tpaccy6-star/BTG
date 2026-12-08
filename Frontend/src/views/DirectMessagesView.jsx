import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  Layers,
  MessageCircle,
  Search,
  SendHorizontal,
  Smile,
  X
} from 'lucide-react';
import { io } from 'socket.io-client';
import { motion, AnimatePresence } from 'framer-motion';

const QUICK_EMOJIS = [
  '👋', '😊', '👍', '🙏', '🎉', '❤️',
  '✨', '✅', '📚', '💡', '👏', '🔥',
  '🤝', '📝', '🎓', '🌟', '💬', '🙌'
];

function formatDateSeparator(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.valueOf())) return '';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const msgStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart - msgStart) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatSidebarTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.valueOf())) return '';
  const now = new Date();
  const isToday =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (isToday) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export default function DirectMessagesView({ currentUser, userRole }) {
  const isTeacher = userRole === 'teacher';
  const isCollaborator = userRole === 'collaborator';
  const isCeo = userRole === 'ceo';
  const [contacts, setContacts] = useState([]);
  const [cohortChannels, setCohortChannels] = useState([]);
  const [messages, setMessages] = useState([]);
  const [activeContactId, setActiveContactId] = useState(
    userRole === 'mentor' || userRole === 'teacher' || userRole === 'collaborator' || userRole === 'ceo'
      ? null
      : 'group-all'
  );
  const [messageInput, setMessageInput] = useState('');
  const [contactSearch, setContactSearch] = useState('');
  const [threadSearch, setThreadSearch] = useState('');
  const [showThreadSearch, setShowThreadSearch] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [unreadCounts, setUnreadCounts] = useState({});
  const [onlineContactIds, setOnlineContactIds] = useState(() => new Set());
  const [typingUser, setTypingUser] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [showContactsOnMobile, setShowContactsOnMobile] = useState(true);
  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);
  const emojiPickerRef = useRef(null);
  const activeContactIdRef = useRef(activeContactId);
  const typingTimeoutRef = useRef(null);
  const typingRecipientIdRef = useRef(null);
  const isTypingRef = useRef(false);
  activeContactIdRef.current = activeContactId;

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('token');

    const loadMessages = async () => {
      try {
        const [contactsResponse, messagesResponse, cohortsResponse] = await Promise.all([
          fetch('/api/chat/contacts', {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch('/api/chat/history', {
            headers: { Authorization: `Bearer ${token}` }
          }),
          fetch('/api/chat/cohorts', {
            headers: { Authorization: `Bearer ${token}` }
          }).catch(() => null)
        ]);
        if (!contactsResponse.ok || !messagesResponse.ok) {
          throw new Error('Unable to load messages and contacts.');
        }

        const [contactData, messageData, cohortData] = await Promise.all([
          contactsResponse.json(),
          messagesResponse.json(),
          cohortsResponse && cohortsResponse.ok ? cohortsResponse.json() : Promise.resolve([])
        ]);
        if (!active) return;
        const safeContacts = Array.isArray(contactData) ? contactData : [];
        const safeCohorts = Array.isArray(cohortData) ? cohortData : [];
        setContacts(safeContacts);
        setCohortChannels(safeCohorts);
        setMessages(Array.isArray(messageData) ? messageData : []);
        const savedChannel = localStorage.getItem('activeChatChannel');
        if (savedChannel) {
          localStorage.removeItem('activeChatChannel');
        }
        const isSavedChannelValid = Boolean(
          savedChannel && (
            safeContacts.some(c => c.id === savedChannel) ||
            (userRole !== 'mentor' && userRole !== 'collaborator' && userRole !== 'ceo' && safeCohorts.some(c => c.channelId === savedChannel)) ||
            (userRole !== 'mentor' && userRole !== 'teacher' && userRole !== 'collaborator' && userRole !== 'ceo' && savedChannel === 'group-all')
          )
        );
        setActiveContactId(current => (isSavedChannelValid ? savedChannel : null) || current || (
          userRole === 'teacher'
            ? (safeCohorts[0]?.channelId || safeContacts[0]?.id || null)
            : (userRole === 'mentor' || userRole === 'collaborator' || userRole === 'ceo')
              ? safeContacts[0]?.id || null
              : 'group-all'
        ));
      } catch (loadError) {
        console.error('Failed to load direct messages:', loadError);
        if (active) setError(loadError.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadMessages();

    const socketUrl = window.location.hostname === 'localhost'
      ? 'http://localhost:5000'
      : window.location.origin;
    const socket = io(socketUrl, { auth: { token } });
    socketRef.current = socket;
    socket.on('newMessage', (message) => {
      setMessages(previous => previous.some(item => item.id === message.id)
        ? previous
        : [...previous, message]);
      if (message.senderId !== currentUser.id) {
        const conversationId = message.recipientId === 'group-all' || String(message.recipientId || '').startsWith('cohort-')
          ? message.recipientId
          : message.senderId;
        if (activeContactIdRef.current !== conversationId) {
          setUnreadCounts(previous => ({
            ...previous,
            [conversationId]: (previous[conversationId] || 0) + 1
          }));
        }
      }
    });
    socket.on('messageError', message => setError(message));
    socket.on('communicationError', message => setError(message));
    socket.on('presenceSnapshot', ids => setOnlineContactIds(new Set(ids)));
    socket.on('presenceUpdate', ({ userId, online }) => {
      setOnlineContactIds(previous => {
        const updated = new Set(previous);
        if (online) updated.add(userId);
        else updated.delete(userId);
        return updated;
      });
    });
    socket.on('userTyping', ({ userId, userName, isTyping }) => {
      if (userId !== activeContactIdRef.current) return;
      setTypingUser(isTyping ? { userId, userName } : null);
    });
    socket.on('connect_error', () => setError('Unable to connect to messaging. Please sign in again.'));
    socket.emit('joinRoom', { userId: currentUser.id });

    return () => {
      active = false;
      clearTimeout(typingTimeoutRef.current);
      socket.disconnect();
    };
  }, [currentUser.id, userRole]);

  // Close emoji popover on outside click
  useEffect(() => {
    if (!showEmojiPicker) return undefined;
    const handleOutside = (event) => {
      if (emojiPickerRef.current && !emojiPickerRef.current.contains(event.target)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showEmojiPicker]);

  // Auto-resize composer textarea cleanly up to 5 lines (WhatsApp feel)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [messageInput, activeContactId]);

  const activeCohortChannel = cohortChannels.find(cohort => cohort.channelId === activeContactId);
  const activeContact = contacts.find(contact => contact.id === activeContactId);
  const isCohortActive = Boolean(activeCohortChannel);
  const canCompose = Boolean(
    activeContact ||
    activeCohortChannel ||
    (activeContactId === 'group-all' && !isTeacher && userRole !== 'mentor' && !isCollaborator && !isCeo)
  );

  const visibleCohortChannels = cohortChannels.filter(cohort =>
    cohort.name.toLowerCase().includes(contactSearch.trim().toLowerCase()) ||
    String(cohort.university || '').toLowerCase().includes(contactSearch.trim().toLowerCase())
  );

  const contactGroups = isTeacher
    ? [
        {
          label: 'Leadership & Admin',
          contacts: contacts.filter(contact => ['ceo', 'admin'].includes(contact.role))
        },
        {
          label: 'Mentors',
          contacts: contacts.filter(contact => contact.role === 'mentor')
        },
        {
          label: 'School Collaborators',
          contacts: contacts.filter(contact => contact.role === 'collaborator')
        },
        {
          label: 'Individual Scholars',
          contacts: contacts.filter(contact => ['scholar', 'beneficiary'].includes(contact.role))
        }
      ]
    : isCeo
      ? [
          {
            label: 'Administrators',
            contacts: contacts.filter(contact => contact.role === 'admin')
          },
          {
            label: 'Teachers',
            contacts: contacts.filter(contact => contact.role === 'teacher')
          },
          {
            label: 'Mentors',
            contacts: contacts.filter(contact => contact.role === 'mentor')
          },
          {
            label: 'School Collaborators',
            contacts: contacts.filter(contact => contact.role === 'collaborator')
          }
        ]
      : userRole === 'mentor'
        ? [
            {
              label: 'My Mentees',
              contacts: contacts.filter(contact => ['scholar', 'beneficiary'].includes(contact.role))
            },
            {
              label: 'Leadership & Staff',
              contacts: contacts.filter(contact => ['ceo', 'admin', 'teacher'].includes(contact.role))
            }
          ]
        : isCollaborator
          ? [
              {
                label: 'Leadership & Staff',
                contacts: contacts.filter(contact => ['ceo', 'admin', 'teacher'].includes(contact.role))
              }
            ]
          : [
              { label: 'People', contacts }
            ];

  const conversationMessages = messages.filter(message => {
    if (activeContactId === 'group-all') return message.recipientId === 'group-all';
    if (String(activeContactId || '').startsWith('cohort-')) return message.recipientId === activeContactId;
    return (message.senderId === currentUser.id && message.recipientId === activeContactId) ||
      (message.senderId === activeContactId && message.recipientId === currentUser.id);
  });

  const visibleMessages = conversationMessages.filter(message =>
    message.content.toLowerCase().includes(threadSearch.trim().toLowerCase())
  );

  const conversationSummaries = useMemo(() => {
    const summaries = new Map();
    for (const message of messages) {
      const conversationId = message.recipientId === 'group-all' || String(message.recipientId || '').startsWith('cohort-')
        ? message.recipientId
        : message.senderId === currentUser.id
          ? message.recipientId
          : message.senderId;
      summaries.set(conversationId, message);
    }
    return summaries;
  }, [messages, currentUser.id]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, activeContactId, typingUser]);

  useEffect(() => {
    if (isTypingRef.current && typingRecipientIdRef.current) {
      socketRef.current?.emit('typing', {
        recipientId: typingRecipientIdRef.current,
        isTyping: false
      });
      isTypingRef.current = false;
      typingRecipientIdRef.current = null;
    }
    clearTimeout(typingTimeoutRef.current);
    setTypingUser(null);
    setThreadSearch('');
    setShowThreadSearch(false);
    setShowEmojiPicker(false);
    setUnreadCounts(previous => ({ ...previous, [activeContactId]: 0 }));
  }, [activeContactId]);

  const handleMessageInput = (event) => {
    const content = event.target.value;
    setMessageInput(content);
    if (!activeContactId || activeContactId === 'group-all' || String(activeContactId).startsWith('cohort-') || !socketRef.current) return;

    if (!isTypingRef.current && content.trim()) {
      isTypingRef.current = true;
      typingRecipientIdRef.current = activeContactId;
      socketRef.current.emit('typing', { recipientId: activeContactId, isTyping: true });
    }
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        socketRef.current?.emit('typing', { recipientId: typingRecipientIdRef.current, isTyping: false });
        typingRecipientIdRef.current = null;
      }
    }, 900);
    if (!content.trim() && isTypingRef.current) {
      isTypingRef.current = false;
      socketRef.current.emit('typing', { recipientId: typingRecipientIdRef.current, isTyping: false });
      typingRecipientIdRef.current = null;
    }
  };

  const insertEmoji = (emoji) => {
    setMessageInput((prev) => `${prev}${emoji}`);
    setShowEmojiPicker(false);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const visibleContactGroups = contactGroups
    .map(group => ({
      ...group,
      contacts: group.contacts.filter(contact =>
        contact.name.toLowerCase().includes(contactSearch.trim().toLowerCase()) ||
        contact.role.toLowerCase().includes(contactSearch.trim().toLowerCase())
      )
    }))
    .filter(group => group.contacts.length > 0);

  const sendMessage = (event) => {
    event?.preventDefault();
    const content = messageInput.trim();
    if (!content || !activeContactId || !socketRef.current) return;

    setError('');
    setShowEmojiPicker(false);
    clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current && activeContactId !== 'group-all') {
      socketRef.current.emit('typing', { recipientId: typingRecipientIdRef.current, isTyping: false });
      isTypingRef.current = false;
      typingRecipientIdRef.current = null;
    }
    socketRef.current.emit('sendMessage', {
      recipientId: activeContactId,
      content
    }, response => {
      if (response?.error) {
        setError(response.error);
        return;
      }
      setMessageInput(current => current === content ? '' : current);
      requestAnimationFrame(() => textareaRef.current?.focus());
    });
  };

  const hasText = Boolean(messageInput.trim());

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.99 }}
      className="flex h-[calc(100dvh-11.5rem)] sm:h-[calc(100dvh-10.5rem)] lg:h-[calc(100dvh-8.5rem)] min-h-[380px] overflow-hidden rounded-2xl border border-[#c8d0d6] bg-white shadow-[0_8px_30px_rgba(11,20,26,0.08)] dark:border-slate-800 dark:bg-[#111b21]"
    >
      {/* Left Contacts Pane (WhatsApp Light Mode) */}
      <aside
        className={`w-full shrink-0 border-r border-[#e9edef] bg-white dark:border-slate-800 dark:bg-[#111b21] md:flex md:w-[340px] md:flex-col ${
          showContactsOnMobile ? 'flex flex-col' : 'hidden'
        }`}
      >
        {/* Sidebar Header */}
        <div className="shrink-0 border-b border-[#e9edef] bg-[#f0f2f5] px-5 py-4 dark:border-slate-800 dark:bg-[#202c33]">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-lg font-extrabold tracking-tight text-[#111b21] dark:text-[#e9edef]">
              Chats
            </h1>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-[#008069] shadow-xs dark:bg-[#111b21] dark:text-[#00a884]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#25d366]" />
              {contacts.length + cohortChannels.length} available
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-snug text-[#667781] dark:text-slate-400">
            {isTeacher
              ? 'Cohorts, scholars, mentors, collaborators & leadership.'
              : isCeo
                ? 'Executive chat with leadership & staff only.'
                : userRole === 'mentor'
                  ? 'Assigned mentee(s) and program staff only.'
                  : isCollaborator
                    ? 'Leadership & program staff for your volunteering school.'
                    : 'Direct messages and community conversations.'}
          </p>
        </div>

        {/* WhatsApp-style Pill Search Bar */}
        {(contacts.length > 0 || cohortChannels.length > 0) && (
          <div className="shrink-0 border-b border-[#e9edef] bg-white px-3 py-2.5 dark:border-slate-800 dark:bg-[#111b21]">
            <label className="flex items-center gap-2.5 rounded-xl border border-[#d1d7db] bg-[#f0f2f5] px-3.5 py-2 transition focus-within:border-[#00a884] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#00a884]/20 dark:border-slate-700 dark:bg-[#202c33] dark:focus-within:bg-[#2a3942]">
              <Search size={15} className="shrink-0 text-[#54656f] dark:text-slate-400" />
              <input
                value={contactSearch}
                onChange={event => setContactSearch(event.target.value)}
                placeholder={
                  isTeacher
                    ? 'Search or start a chat'
                    : isCeo
                      ? 'Search leadership or staff'
                      : userRole === 'mentor'
                        ? 'Search mentees or staff'
                        : isCollaborator
                          ? 'Search program staff'
                          : 'Search or start new chat'
                }
                className="min-w-0 flex-1 bg-transparent text-[13px] text-[#111b21] placeholder:text-[#667781] outline-none dark:text-[#e9edef] dark:placeholder:text-slate-400"
              />
              {contactSearch && (
                <button
                  type="button"
                  onClick={() => setContactSearch('')}
                  aria-label="Clear search"
                  className="text-[#667781] hover:text-[#111b21] dark:hover:text-white"
                >
                  <X size={14} />
                </button>
              )}
            </label>
          </div>
        )}

        {/* Scrollable Chat List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] dark:divide-slate-800/70">
          {error && (
            <div className="p-3">
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            </div>
          )}

          {/* Community Group (when allowed) */}
          {userRole !== 'mentor' && !isTeacher && !isCollaborator && !isCeo && (() => {
            const summary = conversationSummaries.get('group-all');
            const unread = unreadCounts['group-all'] || 0;
            const active = activeContactId === 'group-all';
            return (
              <button
                type="button"
                onClick={() => {
                  setActiveContactId('group-all');
                  setUnreadCounts(previous => ({ ...previous, 'group-all': 0 }));
                  setShowContactsOnMobile(false);
                  setError('');
                }}
                className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                  active
                    ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                    : 'bg-white hover:bg-[#f5f6f6] dark:bg-[#111b21] dark:hover:bg-[#202c33]'
                }`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00a884] text-sm font-black text-white shadow-xs">
                  RH
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                      Community Group
                    </span>
                    {summary?.timestamp && (
                      <span className={`shrink-0 text-[11px] ${unread > 0 ? 'font-bold text-[#00a884]' : 'text-[#667781] dark:text-slate-400'}`}>
                        {formatSidebarTime(summary.timestamp)}
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-[12.5px] text-[#667781] dark:text-slate-400">
                      {summary?.content || 'Shared community conversation'}
                    </span>
                    {unread > 0 && (
                      <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[10px] font-bold text-white">
                        {unread}
                      </span>
                    )}
                  </span>
                </span>
              </button>
            );
          })()}

          {/* Cohort Channels */}
          {visibleCohortChannels.length > 0 && (isTeacher || ['scholar', 'beneficiary'].includes(userRole)) && (
            <div>
              <h2 className="bg-[#f7f8fa] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#008069] dark:bg-[#182229] dark:text-[#00a884]">
                {isTeacher ? 'Cohorts' : 'My Cohort Group'}
              </h2>
              <div className="divide-y divide-[#f0f2f5] dark:divide-slate-800/60">
                {visibleCohortChannels.map(cohort => {
                  const summary = conversationSummaries.get(cohort.channelId);
                  const unread = unreadCounts[cohort.channelId] || 0;
                  const active = activeContactId === cohort.channelId;
                  return (
                    <button
                      key={cohort.channelId}
                      type="button"
                      onClick={() => {
                        setActiveContactId(cohort.channelId);
                        setUnreadCounts(previous => ({ ...previous, [cohort.channelId]: 0 }));
                        setShowContactsOnMobile(false);
                        setError('');
                      }}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                        active
                          ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                          : 'bg-white hover:bg-[#f5f6f6] dark:bg-[#111b21] dark:hover:bg-[#202c33]'
                      }`}
                    >
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-400 text-xs font-black text-slate-900">
                        C{cohort.id}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                            {cohort.name}
                          </span>
                          {summary?.timestamp && (
                            <span className={`shrink-0 text-[11px] ${unread > 0 ? 'font-bold text-[#00a884]' : 'text-[#667781] dark:text-slate-400'}`}>
                              {formatSidebarTime(summary.timestamp)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] text-[#667781] dark:text-slate-400">
                            {summary?.content || `${cohort.memberCount} scholars · Cohort group`}
                          </span>
                          {unread > 0 && (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[10px] font-bold text-white">
                              {unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Direct Contact Groups */}
          {visibleContactGroups.map(group => (
            <div key={group.label}>
              <h2 className="bg-[#f7f8fa] px-4 py-1.5 text-[10px] font-bold uppercase tracking-wider text-[#008069] dark:bg-[#182229] dark:text-[#00a884]">
                {group.label}
              </h2>
              <div className="divide-y divide-[#f0f2f5] dark:divide-slate-800/60">
                {group.contacts.map(contact => {
                  const summary = conversationSummaries.get(contact.id);
                  const unread = unreadCounts[contact.id] || 0;
                  const active = activeContactId === contact.id;
                  const isOnline = onlineContactIds.has(contact.id);
                  return (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => {
                        setActiveContactId(contact.id);
                        setUnreadCounts(previous => ({ ...previous, [contact.id]: 0 }));
                        setShowContactsOnMobile(false);
                        setError('');
                      }}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors ${
                        active
                          ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                          : 'bg-white hover:bg-[#f5f6f6] dark:bg-[#111b21] dark:hover:bg-[#202c33]'
                      }`}
                    >
                      <span className="relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a365f] text-xs font-bold text-yellow-400">
                        {contact.avatarUrl
                          ? <img src={contact.avatarUrl} alt="" className="h-full w-full object-cover" />
                          : contact.initials || contact.name?.slice(0, 2).toUpperCase()}
                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white dark:border-[#111b21] ${
                            isOnline ? 'bg-[#25d366]' : 'bg-[#cbd5e1] dark:bg-slate-600'
                          }`}
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[14px] font-semibold text-[#111b21] dark:text-[#e9edef]">
                            {contact.name}
                          </span>
                          {summary?.timestamp && (
                            <span className={`shrink-0 text-[11px] ${unread > 0 ? 'font-bold text-[#00a884]' : 'text-[#667781] dark:text-slate-400'}`}>
                              {formatSidebarTime(summary.timestamp)}
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[12.5px] text-[#667781] dark:text-slate-400">
                            {summary?.content ? (
                              <>
                                {summary.senderId === currentUser.id && (
                                  <CheckCheck size={13} className="mr-1 inline text-[#53bdeb]" />
                                )}
                                {summary.content}
                              </>
                            ) : (
                              <span className="capitalize">
                                {['scholar', 'beneficiary'].includes(contact.role)
                                  ? contact.university || 'Assigned scholar'
                                  : contact.role}
                              </span>
                            )}
                          </span>
                          {unread > 0 && (
                            <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#25d366] px-1.5 text-[10px] font-bold text-white">
                              {unread}
                            </span>
                          )}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          {loading && <p className="px-4 py-6 text-xs font-medium text-[#667781]">Loading conversations…</p>}
          {contacts.length === 0 && !error && !loading && (
            <p className="px-4 py-6 text-xs font-medium text-[#667781]">
              {userRole === 'mentor'
                ? 'No assigned mentees or staff are available to message.'
                : isCeo
                  ? 'No leadership or staff members are available to message.'
                  : isCollaborator
                    ? 'No leadership or program staff are available to message.'
                    : 'No contacts are available.'}
            </p>
          )}
          {contacts.length > 0 && visibleContactGroups.length === 0 && contactSearch && (
            <p className="px-4 py-6 text-xs font-medium text-[#667781]">No contacts match your search.</p>
          )}
        </div>
      </aside>

      {/* Right Active Conversation Pane (WhatsApp Inspired) */}
      <section
        className={`flex min-w-0 flex-1 flex-col wa-chat-wallpaper ${
          showContactsOnMobile ? 'hidden md:flex' : 'flex'
        }`}
      >
        {/* Conversation Header */}
        <header className="flex shrink-0 items-center gap-3 border-b border-[#d1d7db] bg-[#f0f2f5] px-4 py-3 dark:border-slate-800 dark:bg-[#202c33] sm:px-5">
          <button
            type="button"
            onClick={() => setShowContactsOnMobile(true)}
            className="rounded-full p-1.5 text-[#54656f] hover:bg-black/5 dark:text-slate-300 md:hidden"
            aria-label="Back to contacts"
          >
            <ArrowLeft size={20} />
          </button>

          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1a365f] text-xs font-bold text-yellow-400 shadow-xs">
            {activeContactId === 'group-all'
              ? 'RH'
              : isCohortActive
                ? `C${activeCohortChannel.id}`
                : activeContact?.avatarUrl
                  ? <img src={activeContact.avatarUrl} alt="" className="h-full w-full object-cover" />
                  : activeContact?.initials || activeContact?.name?.slice(0, 2).toUpperCase() || <MessageCircle size={18} />}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-bold leading-tight text-[#111b21] dark:text-[#e9edef]">
              {activeContactId === 'group-all'
                ? 'Community Group'
                : isCohortActive
                  ? activeCohortChannel.name
                  : activeContact?.name || 'Select a conversation'}
            </h2>
            {typingUser && activeContactId !== 'group-all' ? (
              <p className="text-[11.5px] font-semibold text-[#00a884]">typing…</p>
            ) : activeContactId === 'group-all' ? (
              <p className="text-[11.5px] text-[#667781] dark:text-slate-400">Shared community chat</p>
            ) : isCohortActive ? (
              <p className="flex items-center gap-1.5 text-[11.5px] text-[#667781] dark:text-slate-400">
                <Layers size={11} /> Cohort group · {activeCohortChannel.memberCount} scholars
              </p>
            ) : activeContact ? (
              <p className="flex items-center gap-1.5 text-[11.5px] text-[#667781] dark:text-slate-400">
                <span className={`h-2 w-2 rounded-full ${onlineContactIds.has(activeContact.id) ? 'bg-[#25d366]' : 'bg-[#cbd5e1] dark:bg-slate-600'}`} />
                <span className={onlineContactIds.has(activeContact.id) ? 'font-medium text-[#008069] dark:text-[#00a884]' : ''}>
                  {onlineContactIds.has(activeContact.id) ? 'online' : 'offline'}
                </span>
                <span className="capitalize">
                  · {['scholar', 'beneficiary'].includes(activeContact.role) ? 'Scholar' : activeContact.role}
                </span>
              </p>
            ) : null}
          </div>

          {/* Search inside conversation */}
          <div className="flex items-center gap-1.5">
            {showThreadSearch ? (
              <label className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 shadow-xs ring-1 ring-[#d1d7db] dark:bg-[#2a3942] dark:ring-slate-700">
                <Search size={14} className="shrink-0 text-[#54656f] dark:text-slate-400" />
                <input
                  autoFocus
                  value={threadSearch}
                  onChange={event => setThreadSearch(event.target.value)}
                  placeholder="Search messages"
                  aria-label="Search conversation"
                  className="w-32 sm:w-44 bg-transparent text-xs text-[#111b21] placeholder:text-[#667781] outline-none dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    setThreadSearch('');
                    setShowThreadSearch(false);
                  }}
                  aria-label="Close search"
                  className="text-[#667781] hover:text-[#111b21] dark:hover:text-white"
                >
                  <X size={14} />
                </button>
              </label>
            ) : (
              <button
                type="button"
                onClick={() => setShowThreadSearch(true)}
                aria-label="Search in conversation"
                title="Search messages"
                className="rounded-full p-2 text-[#54656f] transition hover:bg-black/5 hover:text-[#111b21] dark:text-slate-300 dark:hover:bg-white/10"
              >
                <Search size={18} />
              </button>
            )}
          </div>
        </header>

        {/* Scrollable Message Feed */}
        <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4 sm:px-8 sm:py-5">
          {error && (
            <p role="alert" className="mx-auto max-w-md rounded-xl bg-red-50 px-4 py-2.5 text-center text-xs font-semibold text-red-700 shadow-xs">
              {error}
            </p>
          )}

          {!canCompose ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-[#00a884] shadow-sm dark:bg-[#202c33]">
                <MessageCircle size={30} />
              </div>
              <div className="max-w-xs rounded-2xl bg-white/90 px-5 py-3 shadow-xs dark:bg-[#202c33]/90">
                <p className="text-sm font-bold text-[#111b21] dark:text-[#e9edef]">Rise Her Messaging</p>
                <p className="mt-1 text-xs text-[#667781] dark:text-slate-400">
                  {isTeacher
                    ? 'Choose a cohort, scholar, mentor, collaborator, or leadership member to start messaging.'
                    : 'Choose a contact from the left to start a conversation.'}
                </p>
              </div>
            </div>
          ) : visibleMessages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
              <span className="rounded-xl bg-white/95 px-4 py-2 text-xs font-semibold text-[#54656f] shadow-xs dark:bg-[#182229] dark:text-slate-300">
                {threadSearch ? 'No messages match your search.' : 'Say hello — start the conversation below.'}
              </span>
            </div>
          ) : (
            visibleMessages.map((message, index) => {
              const isSelf = message.senderId === currentUser.id;
              const prev = index > 0 ? visibleMessages[index - 1] : null;
              const dateLabel = formatDateSeparator(message.timestamp);
              const prevDateLabel = prev ? formatDateSeparator(prev.timestamp) : '';
              const showDateDivider = dateLabel && dateLabel !== prevDateLabel;
              const isFirstInRun = !prev || prev.senderId !== message.senderId || showDateDivider;
              const isGroupThread = activeContactId === 'group-all' || isCohortActive;

              return (
                <React.Fragment key={message.id}>
                  {showDateDivider && (
                    <div className="flex justify-center py-2">
                      <span className="rounded-lg bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#54656f] shadow-[0_1px_0.5px_rgba(11,20,26,0.12)] dark:bg-[#182229] dark:text-slate-300">
                        {dateLabel}
                      </span>
                    </div>
                  )}

                  <div className={`flex ${isSelf ? 'justify-end' : 'justify-start'} ${isFirstInRun ? 'mt-2' : 'mt-0.5'}`}>
                    <div
                      className={`relative max-w-[82%] sm:max-w-[68%] px-3 py-2 text-[13.5px] leading-[1.45] shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] ${
                        isSelf
                          ? `bg-[#d9fdd3] text-[#111b21] dark:bg-[#005c4b] dark:text-[#e9edef] ${
                              isFirstInRun ? 'rounded-[12px] rounded-tr-[3px]' : 'rounded-[12px]'
                            }`
                          : `bg-white text-[#111b21] dark:bg-[#202c33] dark:text-[#e9edef] ${
                              isFirstInRun ? 'rounded-[12px] rounded-tl-[3px]' : 'rounded-[12px]'
                            }`
                      }`}
                    >
                      {!isSelf && isFirstInRun && isGroupThread && (
                        <p className="mb-0.5 text-[11px] font-bold text-[#008069] dark:text-[#00a884]">
                          {message.senderName}
                        </p>
                      )}
                      <div className="flex flex-wrap items-end gap-x-2">
                        <p className="whitespace-pre-wrap break-words">{message.content}</p>
                        <span className="ml-auto inline-flex shrink-0 items-center gap-1 pt-1 text-[10.5px] leading-none text-[#667781] dark:text-slate-300/75 select-none">
                          <time>
                            {new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </time>
                          {isSelf && <CheckCheck size={14} className="text-[#53bdeb]" />}
                        </span>
                      </div>
                    </div>
                  </div>
                </React.Fragment>
              );
            })
          )}

          {/* WhatsApp-style live typing indicator bubble */}
          {typingUser && activeContactId !== 'group-all' && (
            <div className="flex justify-start pt-1">
              <div className="inline-flex items-center gap-1.5 rounded-[12px] rounded-tl-[3px] bg-white px-3.5 py-2.5 shadow-[0_1px_0.5px_rgba(11,20,26,0.13)] dark:bg-[#202c33]">
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#667781] [animation-delay:-0.3s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#667781] [animation-delay:-0.15s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#667781]" />
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* WhatsApp-Inspired Floating Pill Composer Bar */}
        <form
          onSubmit={sendMessage}
          className="relative flex shrink-0 items-end gap-2.5 border-t border-[#cfd6db] bg-[#e9edef] px-3 py-2.5 dark:border-slate-800 dark:bg-[#202c33] sm:px-4 sm:py-3"
        >
          {/* Quick Emoji Popover */}
          <AnimatePresence>
            {showEmojiPicker && canCompose && (
              <motion.div
                ref={emojiPickerRef}
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className="absolute bottom-[68px] left-3 z-30 w-64 rounded-2xl border border-[#d1d7db] bg-white p-2.5 shadow-xl dark:border-slate-700 dark:bg-[#233138]"
              >
                <p className="px-1.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#667781] dark:text-slate-400">
                  Quick Emojis
                </p>
                <div className="grid grid-cols-6 gap-1">
                  {QUICK_EMOJIS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => insertEmoji(emoji)}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-lg transition hover:bg-[#f0f2f5] active:scale-95 dark:hover:bg-[#2a3942]"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Elevated Pure-White Input Pill */}
          <div className="wa-composer-pill flex min-w-0 flex-1 items-end gap-1.5 px-2.5 py-1.5 transition-all">
            <button
              type="button"
              disabled={!canCompose}
              onClick={() => setShowEmojiPicker((open) => !open)}
              aria-label="Insert emoji"
              title="Emoji"
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition ${
                showEmojiPicker
                  ? 'bg-[#e7f8f3] text-[#00a884] dark:bg-[#005c4b]/50'
                  : 'text-[#54656f] hover:bg-[#f0f2f5] hover:text-[#111b21] dark:text-slate-300 dark:hover:bg-white/10'
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Smile size={20} />
            </button>

            <textarea
              ref={textareaRef}
              value={messageInput}
              onChange={handleMessageInput}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage(event);
                }
              }}
              placeholder={canCompose ? 'Type a message...' : 'Select a conversation to start messaging'}
              disabled={!canCompose}
              rows={1}
              className="wa-composer-textarea max-h-[120px] min-h-[38px] w-full min-w-0 flex-1 resize-none py-2 pr-2 text-[14px] font-medium leading-5 disabled:cursor-not-allowed disabled:opacity-60"
            />
          </div>

          {/* Signature Circular WhatsApp Send Button */}
          <button
            type="submit"
            disabled={!canCompose || !hasText}
            aria-label="Send message"
            title="Send (Enter)"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-sm transition-all active:scale-95 ${
              canCompose && hasText
                ? 'bg-[#00a884] text-white hover:bg-[#008f72] shadow-[0_2px_8px_rgba(0,168,132,0.35)]'
                : 'bg-[#d1d7db] text-white cursor-not-allowed dark:bg-[#2a3942] dark:text-slate-500'
            }`}
          >
            <SendHorizontal size={19} className={hasText ? 'translate-x-[1px]' : ''} />
          </button>
        </form>
      </section>
    </motion.div>
  );
}
