export const READ_ONLY_ANNOUNCEMENTS_CHANNEL = 'announcements-readonly';
export const MAX_CHAT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB (Point 49)
export const EDIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes (Point 26)

export const QUICK_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏'];

export const EMOJI_CATEGORIES = [
  {
    id: 'smileys',
    label: 'Smileys',
    icon: '😊',
    items: [
      { e: '😀', k: 'grinning happy smile' }, { e: '😃', k: 'smile happy joy' },
      { e: '😄', k: 'laugh smile happy' }, { e: '😁', k: 'grin beam' },
      { e: '😆', k: 'laugh haha' }, { e: '😅', k: 'sweat relief laugh' },
      { e: '😂', k: 'tears joy lol laugh' }, { e: '🤣', k: 'rofl laugh' },
      { e: '😊', k: 'blush smile warm' }, { e: '😇', k: 'angel halo' },
      { e: '🙂', k: 'slight smile' }, { e: '😉', k: 'wink' },
      { e: '😍', k: 'heart eyes love' }, { e: '🥰', k: 'hearts love' },
      { e: '😘', k: 'kiss' }, { e: '😋', k: 'yum' },
      { e: '😎', k: 'cool sunglasses' }, { e: '🤩', k: 'star struck wow' },
      { e: '🥳', k: 'party celebrate' }, { e: '🤔', k: 'thinking hmm' },
      { e: '🫡', k: 'salute respect' }, { e: '😮', k: 'surprised wow oh' },
      { e: '😢', k: 'cry sad tear' }, { e: '😭', k: 'sob cry' },
      { e: '😔', k: 'pensive sad' }, { e: '😌', k: 'relieved calm' },
      { e: '😴', k: 'sleep tired' }, { e: '🤗', k: 'hug warm' }
    ]
  },
  {
    id: 'gestures',
    label: 'Gestures',
    icon: '👋',
    items: [
      { e: '👋', k: 'wave hello hi bye' }, { e: '👍', k: 'thumbs up yes ok good' },
      { e: '👎', k: 'thumbs down no' }, { e: '👏', k: 'clap bravo applause' },
      { e: '🙌', k: 'raise hands hooray' }, { e: '🙏', k: 'pray thanks please grateful' },
      { e: '🤝', k: 'handshake deal mentor' }, { e: '💪', k: 'strong muscle power' },
      { e: '👌', k: 'ok perfect' }, { e: '✌️', k: 'peace victory' },
      { e: '🤞', k: 'fingers crossed luck' }, { e: '✍️', k: 'write note' },
      { e: '❤️', k: 'heart love red' }, { e: '💛', k: 'yellow gold heart' },
      { e: '💙', k: 'blue navy heart' }, { e: '💚', k: 'green heart' },
      { e: '🧡', k: 'orange heart' }, { e: '💜', k: 'purple heart' },
      { e: '💖', k: 'sparkling heart' }, { e: '💯', k: '100 hundred perfect' }
    ]
  },
  {
    id: 'study',
    label: 'Study & Work',
    icon: '📚',
    items: [
      { e: '📚', k: 'books study library' }, { e: '📖', k: 'open book read' },
      { e: '📝', k: 'memo note assignment homework' }, { e: '🎓', k: 'graduation scholar cap' },
      { e: '🏫', k: 'school campus' }, { e: '💻', k: 'laptop computer code' },
      { e: '🖥️', k: 'desktop monitor' }, { e: '📱', k: 'phone mobile' },
      { e: '📊', k: 'chart report data' }, { e: '📈', k: 'growth chart up' },
      { e: '🗓️', k: 'calendar schedule date' }, { e: '⏰', k: 'alarm clock time' },
      { e: '📌', k: 'pin important' }, { e: '📎', k: 'paperclip attach' },
      { e: '💡', k: 'idea bulb tip' }, { e: '🔬', k: 'science lab' },
      { e: '🎯', k: 'target goal focus' }, { e: '🧠', k: 'brain think learn' },
      { e: '🗂️', k: 'folder files' }, { e: '✅', k: 'check done complete' }
    ]
  },
  {
    id: 'celebration',
    label: 'Celebrate',
    icon: '🎉',
    items: [
      { e: '🎉', k: 'party popper congrats' }, { e: '🎊', k: 'confetti' },
      { e: '✨', k: 'sparkles shine' }, { e: '🌟', k: 'glowing star' },
      { e: '⭐', k: 'star' }, { e: '🏆', k: 'trophy win award' },
      { e: '🥇', k: 'gold medal first' }, { e: '🎖️', k: 'medal honor' },
      { e: '🔥', k: 'fire lit awesome' }, { e: '🚀', k: 'rocket launch rise' },
      { e: '🌈', k: 'rainbow hope' }, { e: '☀️', k: 'sun bright morning' },
      { e: '💐', k: 'bouquet flowers' }, { e: '🌸', k: 'blossom flower' },
      { e: '🎶', k: 'music notes' }, { e: '🔔', k: 'bell alert' },
      { e: '📢', k: 'megaphone announce' }, { e: '💬', k: 'speech bubble chat' },
      { e: '❗', k: 'exclamation alert' }, { e: '❓', k: 'question help' }
    ]
  }
];

const RECENT_EMOJIS_KEY = 'riseher_chat_recent_emojis_v1';
const CHAT_SETTINGS_KEY = 'riseher_chat_settings_v1';

export const DEFAULT_CHAT_SETTINGS = {
  themeMode: 'system', // 'light' | 'dark' | 'system'
  chatPalette: 'whatsapp', // 'whatsapp' | 'riseher'
  fontSize: 'md', // 'sm' | 'md' | 'lg'
  wallpaper: 'doodle', // 'doodle' | 'minimal' | 'dots' | 'navy'
  soundEnabled: true,
  vibrateEnabled: true,
  hideNotifPreview: false,
  notifPromptDismissed: false
};

export function loadChatSettings() {
  try {
    const raw = localStorage.getItem(CHAT_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_CHAT_SETTINGS };
    return { ...DEFAULT_CHAT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CHAT_SETTINGS };
  }
}

export function saveChatSettings(next) {
  const merged = { ...loadChatSettings(), ...next };
  try {
    localStorage.setItem(CHAT_SETTINGS_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota issues
  }
  return merged;
}

export function getRecentEmojis() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECENT_EMOJIS_KEY) || '[]');
    if (Array.isArray(parsed) && parsed.length > 0) return parsed.slice(0, 12);
  } catch {
    // ignore
  }
  return ['👍', '😊', '🙏', '🎉', '❤️', '✨', '📚', '💡'];
}

export function recordRecentEmoji(emoji) {
  if (!emoji) return getRecentEmojis();
  const prev = getRecentEmojis().filter((item) => item !== emoji);
  const next = [emoji, ...prev].slice(0, 12);
  try {
    localStorage.setItem(RECENT_EMOJIS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function isGroupConversation(id = '') {
  return (
    id === 'group-all' ||
    id === READ_ONLY_ANNOUNCEMENTS_CHANNEL ||
    String(id).startsWith('cohort-')
  );
}

export function getConversationId(message, currentUserId) {
  if (!message) return null;
  if (isGroupConversation(message.recipientId)) return message.recipientId;
  return message.senderId === currentUserId ? message.recipientId : message.senderId;
}

export function canUserBlock(userRole, targetRole) {
  if (!userRole || !targetRole) return false;
  if (['admin', 'ceo'].includes(targetRole)) return false;
  if (['scholar', 'beneficiary'].includes(userRole) && targetRole === 'teacher') return false;
  return true;
}

export function formatDateSeparator(timestamp) {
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

export function formatSidebarTime(timestamp) {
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

export function formatMessageTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.valueOf())) return '';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatLastSeen(timestamp) {
  if (!timestamp) return 'offline';
  const date = new Date(timestamp);
  if (Number.isNaN(date.valueOf())) return 'offline';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const seenStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((todayStart - seenStart) / (1000 * 60 * 60 * 24));
  const timeStr = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `last seen today at ${timeStr}`;
  if (diffDays === 1) return `last seen yesterday at ${timeStr}`;
  const dateStr = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `last seen ${dateStr} at ${timeStr}`;
}

export function formatFileSize(bytes = 0) {
  const num = Number(bytes || 0);
  if (num < 1024) return `${num} B`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
  return `${(num / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDuration(seconds = 0) {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

// Point 85: Detect sensitive info (phone numbers, national IDs, passwords)
export function detectSensitiveInfo(text = '') {
  if (!text || typeof text !== 'string') return null;
  if (/(?:password|passcode|pin\s*code|secret\s*key)\s*[:=\-is ]+\S{3,}/i.test(text)) {
    return 'a password or passcode';
  }
  // Rwanda / general National ID (12-16 consecutive digits)
  if (/\b\d{12,16}\b/.test(text.replace(/[\s-]/g, ''))) {
    return 'an ID or account number';
  }
  // International or local phone number (+250 78..., 078..., etc.)
  if (/(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)?\d{3}[\s.-]?\d{4}\b/.test(text)) {
    return 'a phone number';
  }
  return null;
}

const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;

export function extractFirstUrl(text = '') {
  if (!text || typeof text !== 'string') return null;
  const matches = text.match(URL_REGEX);
  return matches?.[0] || null;
}

export function extractAllUrls(text = '') {
  if (!text || typeof text !== 'string') return [];
  return text.match(URL_REGEX) || [];
}

export function isExternalUrl(urlStr = '') {
  try {
    const parsed = new URL(urlStr);
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function triggerHaptic(pattern = 12, settings = null) {
  const cfg = settings || loadChatSettings();
  if (!cfg.vibrateEnabled || prefersReducedMotion()) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported browsers
  }
}

let sharedAudioCtx = null;
export function playNotificationChime(settings = null) {
  const cfg = settings || loadChatSettings();
  if (!cfg.soundEnabled) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  } catch {
    // ignore autoplay restriction
  }
}

const ALLOWED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
  '.txt', '.csv', '.zip',
  '.webm', '.ogg', '.mp3', '.m4a', '.wav'
]);

export function validateChatFile(file) {
  if (!file) return 'No file selected.';
  if (file.size > MAX_CHAT_FILE_BYTES) {
    return `That file is over 15 MB (${formatFileSize(file.size)}). Please choose a smaller file.`;
  }
  const name = String(file.name || '').toLowerCase();
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx >= 0 ? name.slice(dotIdx) : '';
  if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
    return `Unsupported file type (${ext}). Supported: images, PDF, Office docs, TXT, CSV, ZIP, and audio.`;
  }
  return null;
}

// Point 48: Upload with live progress and AbortSignal cancel
export function uploadChatFileWithProgress({ file, token, durationSec = null, onProgress, signal }) {
  return new Promise((resolve, reject) => {
    const validationErr = validateChatFile(file);
    if (validationErr) {
      reject(new Error(validationErr));
      return;
    }

    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append('file', file);
    if (durationSec != null) {
      formData.append('durationSec', String(durationSec));
    }

    const handleAbort = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
      reject(new Error('Upload cancelled.'));
    };

    if (signal) {
      if (signal.aborted) {
        handleAbort();
        return;
      }
      signal.addEventListener('abort', handleAbort, { once: true });
    }

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && typeof onProgress === 'function') {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      try {
        const payload = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          if (typeof onProgress === 'function') onProgress(100);
          resolve(payload.attachment || payload);
        } else {
          reject(new Error(payload.error || payload.detail || 'File upload failed.'));
        }
      } catch {
        reject(new Error('File upload failed.'));
      }
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', handleAbort);
      reject(new Error('Network error while uploading file.'));
    };

    xhr.open('POST', '/api/chat/upload', true);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  });
}

export function isMuteActive(pref) {
  if (!pref?.mutedUntil) return false;
  const ts = new Date(pref.mutedUntil).getTime();
  return Number.isFinite(ts) && ts > Date.now();
}

export function isImageAttachment(att) {
  if (!att) return false;
  if (att.kind === 'image') return true;
  if (String(att.mimeType || '').toLowerCase().startsWith('image/')) return true;
  const name = String(att.fileName || att.name || att.url || '').toLowerCase();
  return /\.(png|jpe?g|webp|gif|bmp|avif)(\?.*)?$/.test(name);
}

export function isPdfAttachment(att) {
  if (!att) return false;
  if (att.kind === 'pdf') return true;
  if (String(att.mimeType || '').toLowerCase() === 'application/pdf') return true;
  const name = String(att.fileName || att.name || att.url || '').toLowerCase();
  return /\.pdf(\?.*)?$/.test(name);
}

export function generateClientMessageId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `cmsg-${crypto.randomUUID()}`;
  }
  return `cmsg-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}
