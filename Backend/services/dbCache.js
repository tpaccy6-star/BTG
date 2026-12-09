import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'generation_rise_super_secret_key_2026';
const DEFAULT_TTL_MS = Math.max(5_000, Number(process.env.DB_CACHE_TTL_MS) || 60_000);
const MAX_CACHE_ENTRIES = Math.max(100, Number(process.env.DB_CACHE_MAX_ENTRIES) || 1000);
const BROADCAST_COALESCE_MS = 40;

// Map each Sequelize model to the API cache domain tags it affects
const MODEL_TAG_MAP = {
  User: [
    'users',
    'roster',
    'cohorts',
    'program:dashboard',
    'program:beneficiaries',
    'chat:contacts',
    'auth:me'
  ],
  Cohort: [
    'cohorts',
    'program:cohorts',
    'program:dashboard',
    'chat:cohorts',
    'mentorship-sessions'
  ],
  Lesson: ['lessons', 'submissions', 'roster'],
  Submission: ['submissions', 'roster', 'auth:me'],
  Attendance: ['roster', 'auth:me'],
  Message: ['chat:history'],
  ChatPreference: ['chat:prefs'],
  ChatReport: ['chat:admin'],
  ChatAuditLog: ['chat:admin'],
  ChatChannelSetting: ['chat:cohorts', 'chat:channels'],
  Announcement: ['announcements', 'notifications'],
  Notification: ['notifications'],
  ProgramReport: ['program-reports', 'program:dashboard'],
  ProgramAcademicResult: ['academic-results', 'program:dashboard', 'cohorts'],
  ProgramAcademicModule: ['academic-results', 'program:dashboard'],
  ProgramModuleTemplate: ['academic-templates'],
  ProgramFriendlyWeek: ['friendly-weeks', 'program:dashboard'],
  ProgramMentorship: ['program-mentorship', 'program:dashboard'],
  ProgramAssistance: ['financial-assistance', 'program:dashboard'],
  ProgramSupportRequest: ['support-requests', 'program:dashboard'],
  ProgramAttachment: ['program-reports', 'academic-results', 'program:dashboard'],
  MentorshipSession: ['mentorship-sessions', 'live-sessions', 'program:dashboard', 'notifications'],
  MentorshipMaterial: ['mentorship-sessions', 'live-sessions'],
  MentorshipAttendance: ['mentorship-sessions', 'program:dashboard'],
  MentorshipSubmission: ['mentorship-sessions', 'program:dashboard', 'notifications'],
  LiveSession: ['live-sessions', 'mentorship-sessions', 'program:dashboard'],
  LiveSessionParticipant: ['live-sessions', 'mentorship-sessions'],
  SchoolMeetingReport: ['collaborator-reports', 'program:dashboard', 'notifications']
};

// Map REST path prefixes to cache tags (used for both GET tagging & mutation invalidation)
const ROUTE_TAG_RULES = [
  { prefix: '/api/auth/me', tags: ['auth:me'] },
  { prefix: '/api/users', tags: ['users', 'roster', 'cohorts', 'program:beneficiaries', 'chat:contacts', 'auth:me'] },
  { prefix: '/api/roster', tags: ['roster'] },
  { prefix: '/api/lessons', tags: ['lessons'] },
  { prefix: '/api/submissions', tags: ['submissions', 'roster'] },
  { prefix: '/api/tasks', tags: ['submissions', 'roster', 'auth:me'] },
  { prefix: '/api/attendance', tags: ['roster', 'auth:me'] },
  { prefix: '/api/cohorts', tags: ['cohorts', 'program:cohorts', 'chat:cohorts'] },
  { prefix: '/api/admin/cohorts', tags: ['cohorts', 'program:cohorts', 'program:dashboard', 'chat:cohorts', 'users'] },
  { prefix: '/api/admin/submissions', tags: ['submissions', 'roster'] },
  { prefix: '/api/admin/lessons', tags: ['lessons'] },
  { prefix: '/api/admin/announcements', tags: ['announcements', 'notifications'] },
  { prefix: '/api/announcements', tags: ['announcements', 'notifications'] },
  { prefix: '/api/notifications', tags: ['notifications'] },
  { prefix: '/api/chat/contacts', tags: ['chat:contacts'] },
  { prefix: '/api/chat/cohorts', tags: ['chat:cohorts'] },
  { prefix: '/api/chat/channels', tags: ['chat:channels', 'chat:cohorts'] },
  { prefix: '/api/chat/preferences', tags: ['chat:prefs'] },
  { prefix: '/api/chat/history', tags: ['chat:history'] },
  { prefix: '/api/chat/messages', tags: ['chat:history'] },
  { prefix: '/api/chat/admin', tags: ['chat:admin'] },
  { prefix: '/api/chat/report', tags: ['chat:admin'] },
  { prefix: '/api/program/dashboard', tags: ['program:dashboard'] },
  { prefix: '/api/program/beneficiaries', tags: ['program:beneficiaries', 'users'] },
  { prefix: '/api/program/cohorts', tags: ['program:cohorts', 'cohorts', 'program:dashboard'] },
  { prefix: '/api/program/reports', tags: ['program-reports', 'program:dashboard'] },
  { prefix: '/api/program/academic-results', tags: ['academic-results', 'program:dashboard'] },
  { prefix: '/api/program/academic-templates', tags: ['academic-templates'] },
  { prefix: '/api/program/friendly-weeks', tags: ['friendly-weeks', 'program:dashboard'] },
  { prefix: '/api/program/mentorship-sessions', tags: ['mentorship-sessions', 'live-sessions', 'program:dashboard'] },
  { prefix: '/api/program/mentorship', tags: ['program-mentorship', 'program:dashboard'] },
  { prefix: '/api/program/financial-assistance', tags: ['financial-assistance', 'program:dashboard'] },
  { prefix: '/api/program/support-requests', tags: ['support-requests', 'program:dashboard'] },
  { prefix: '/api/live-sessions', tags: ['live-sessions', 'mentorship-sessions', 'program:dashboard'] },
  { prefix: '/api/collaborator-reports', tags: ['collaborator-reports', 'program:dashboard'] }
];

// Endpoints that must NEVER be cached (auth mutations, binary downloads, exports, diagnostics, AI)
const NON_CACHEABLE_PATTERNS = [
  /^\/api\/health\b/i,
  /^\/api\/auth\/login\b/i,
  /^\/api\/admin\/(backup|backups|email-status|cache-stats)/i,
  /^\/api\/program\/ai\//i,
  /\/download(\b|\/|\?)/i,
  /\/export(\b|\/|\?)/i,
  /\/attachment(\b|\/|\?)/i,
  /format=base64/i
];

// In-memory LRU Map: key -> { body, statusCode, contentType, tags, createdAt, expiresAt }
const cacheStore = new Map();
// Secondary inverted index: tag -> Set<key> for O(k) targeted invalidation
const tagIndex = new Map();

let ioRef = null;
let hooksRegistered = false;
let pendingBroadcastTags = new Set();
let pendingBroadcastMeta = { model: null, action: null };
let broadcastTimer = null;

const stats = {
  hits: 0,
  misses: 0,
  sets: 0,
  invalidations: 0,
  broadcasts: 0,
  startedAt: new Date().toISOString()
};

function resolveTagsForUrl(originalUrl = '') {
  const pathname = originalUrl.split('?')[0];
  for (const rule of ROUTE_TAG_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule.tags;
    }
  }
  return [];
}

function isCacheableGet(req) {
  if (req.method !== 'GET') return false;
  const fullUrl = req.originalUrl || req.url || '';
  if (NON_CACHEABLE_PATTERNS.some((re) => re.test(fullUrl))) return false;
  if (req.headers['x-bypass-cache'] === '1') return false;
  const cc = String(req.headers['cache-control'] || '').toLowerCase();
  if (cc.includes('no-cache') && req.headers['x-force-fresh'] === '1') return false;
  return resolveTagsForUrl(fullUrl).length > 0;
}

function extractAuthUser(req) {
  if (req.user?.id) return req.user;
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

function deleteEntry(key) {
  const existing = cacheStore.get(key);
  if (!existing) return;
  cacheStore.delete(key);
  for (const tag of existing.tags) {
    const bucket = tagIndex.get(tag);
    if (bucket) {
      bucket.delete(key);
      if (bucket.size === 0) tagIndex.delete(tag);
    }
  }
}

function setEntry(key, value) {
  if (cacheStore.has(key)) {
    deleteEntry(key);
  }
  // Evict oldest entry (LRU order) when at capacity
  while (cacheStore.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cacheStore.keys().next().value;
    if (!oldestKey) break;
    deleteEntry(oldestKey);
  }
  cacheStore.set(key, value);
  for (const tag of value.tags) {
    if (!tagIndex.has(tag)) tagIndex.set(tag, new Set());
    tagIndex.get(tag).add(key);
  }
  stats.sets += 1;
}

function scheduleRealtimeBroadcast(tags, meta = {}) {
  if (!ioRef || !tags?.length) return;
  tags.forEach((t) => pendingBroadcastTags.add(t));
  if (meta.model) pendingBroadcastMeta.model = meta.model;
  if (meta.action) pendingBroadcastMeta.action = meta.action;

  if (broadcastTimer) return;
  broadcastTimer = setTimeout(() => {
    const batch = [...pendingBroadcastTags];
    const payload = {
      tags: batch,
      model: pendingBroadcastMeta.model,
      action: pendingBroadcastMeta.action,
      timestamp: Date.now()
    };
    pendingBroadcastTags = new Set();
    pendingBroadcastMeta = { model: null, action: null };
    broadcastTimer = null;

    if (batch.length > 0 && ioRef) {
      stats.broadcasts += 1;
      ioRef.emit('db:changed', payload);
    }
  }, BROADCAST_COALESCE_MS);
}

/**
 * Synchronously evict all cached entries matching any of the given tags,
 * and broadcast a lightweight real-time `db:changed` event over Socket.IO.
 */
export function invalidateCacheTags(tags = [], meta = {}) {
  const uniqueTags = [...new Set((Array.isArray(tags) ? tags : [tags]).filter(Boolean))];
  if (!uniqueTags.length) return 0;

  let removed = 0;
  for (const tag of uniqueTags) {
    const bucket = tagIndex.get(tag);
    if (!bucket) continue;
    for (const key of [...bucket]) {
      deleteEntry(key);
      removed += 1;
    }
  }
  stats.invalidations += 1;
  if (meta.broadcast !== false) {
    scheduleRealtimeBroadcast(uniqueTags, meta);
  }
  return removed;
}

export function clearAllCache({ broadcast = true } = {}) {
  const cleared = cacheStore.size;
  cacheStore.clear();
  tagIndex.clear();
  stats.invalidations += 1;
  if (broadcast && ioRef) {
    stats.broadcasts += 1;
    ioRef.emit('db:changed', {
      tags: ['*'],
      model: 'All',
      action: 'clear',
      timestamp: Date.now()
    });
  }
  return cleared;
}

export function attachCacheSocketIO(io) {
  ioRef = io;
}

/**
 * Register automatic real-time invalidation hooks on every Sequelize model.
 * Any create, update, upsert, destroy, or bulk mutation immediately clears
 * affected cache tags and notifies connected real-time clients.
 */
export function registerModelCacheHooks(modelsMap) {
  if (hooksRegistered || !modelsMap) return;
  hooksRegistered = true;

  const hookActions = [
    ['afterCreate', 'create'],
    ['afterUpdate', 'update'],
    ['afterDestroy', 'destroy'],
    ['afterUpsert', 'upsert'],
    ['afterBulkCreate', 'bulkCreate'],
    ['afterBulkUpdate', 'bulkUpdate'],
    ['afterBulkDestroy', 'bulkDestroy']
  ];

  for (const [modelName, Model] of Object.entries(modelsMap)) {
    if (!Model || typeof Model.addHook !== 'function') continue;
    const tags = MODEL_TAG_MAP[modelName];
    if (!tags?.length) continue;

    for (const [hookName, action] of hookActions) {
      Model.addHook(hookName, `dbCache_${modelName}_${hookName}`, () => {
        invalidateCacheTags(tags, { model: modelName, action });
      });
    }
  }
}

export function getCacheStats() {
  const totalLookups = stats.hits + stats.misses;
  return {
    enabled: true,
    entries: cacheStore.size,
    maxEntries: MAX_CACHE_ENTRIES,
    ttlMs: DEFAULT_TTL_MS,
    activeTags: tagIndex.size,
    hits: stats.hits,
    misses: stats.misses,
    hitRate: totalLookups > 0 ? Number(((stats.hits / totalLookups) * 100).toFixed(1)) : 0,
    sets: stats.sets,
    invalidations: stats.invalidations,
    realtimeBroadcasts: stats.broadcasts,
    startedAt: stats.startedAt
  };
}

/**
 * Express middleware mounted on `/api`:
 * - Serves cached per-user/per-role JSON GET responses in sub-millisecond time
 * - Tags responses with `X-Cache: HIT | MISS`
 * - Immediately invalidates affected domain tags on successful mutations
 */
export function dbCacheMiddleware(req, res, next) {
  const fullUrl = req.originalUrl || req.url || '';

  // For mutating requests, invalidate matching route tags on completion as a belt-and-suspenders safeguard
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const mutationTags = resolveTagsForUrl(fullUrl);
    if (mutationTags.length > 0 && !/^\/api\/program\/ai\//i.test(fullUrl)) {
      res.on('finish', () => {
        if (res.statusCode >= 200 && res.statusCode < 400) {
          invalidateCacheTags(mutationTags, { action: req.method.toLowerCase() });
        }
      });
    }
    return next();
  }

  if (!isCacheableGet(req)) {
    return next();
  }

  const user = extractAuthUser(req);
  if (!user?.id) {
    return next();
  }

  const tags = resolveTagsForUrl(fullUrl);
  const cacheKey = `v1:${user.id}:${user.role || 'user'}:${fullUrl}`;
  const now = Date.now();
  const cached = cacheStore.get(cacheKey);

  if (cached && cached.expiresAt > now) {
    // Refresh LRU position
    cacheStore.delete(cacheKey);
    cacheStore.set(cacheKey, cached);
    stats.hits += 1;

    res.setHeader('X-Cache', 'HIT');
    res.setHeader('X-Cache-Age', String(now - cached.createdAt));
    res.setHeader('X-Cache-Tags', cached.tags.join(','));
    if (cached.contentType) {
      res.setHeader('Content-Type', cached.contentType);
    }
    return res.status(cached.statusCode).send(cached.body);
  }

  if (cached) {
    deleteEntry(cacheKey);
  }

  stats.misses += 1;
  res.setHeader('X-Cache', 'MISS');
  res.setHeader('X-Cache-Tags', tags.join(','));

  const originalJson = res.json.bind(res);
  res.json = (payload) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        const serialized = JSON.stringify(payload);
        // Avoid caching huge responses (>2MB)
        if (serialized.length <= 2 * 1024 * 1024) {
          const timestamp = Date.now();
          setEntry(cacheKey, {
            body: serialized,
            statusCode: res.statusCode,
            contentType: 'application/json; charset=utf-8',
            tags,
            createdAt: timestamp,
            expiresAt: timestamp + DEFAULT_TTL_MS
          });
        }
      } catch {
        // Non-serializable payload: skip caching silently
      }
    }
    return originalJson(payload);
  };

  return next();
}

export default {
  attachCacheSocketIO,
  registerModelCacheHooks,
  dbCacheMiddleware,
  invalidateCacheTags,
  clearAllCache,
  getCacheStats
};
