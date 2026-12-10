import { getSocketClient } from './socketClient';
import { friendlyStatusMessage, isTechnicalErrorMessage } from './friendlyError';

const CLIENT_TTL_MS = 45_000;
const MAX_CLIENT_ENTRIES = 200;
const STORAGE_PREFIX = 'rise_db_cache_v1:';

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
  { prefix: '/api/chat/history', tags: ['chat:history'] },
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

// In-memory LRU map: cacheKey -> { body, status, tags, expiresAt, createdAt }
const memoryCache = new Map();
// In-flight GET deduplication: cacheKey -> Promise<{ body, status, contentType }>
const inflightRequests = new Map();

let fetchInstalled = false;
let socketBound = false;
let hasConnectedOnce = false;
let originalFetch = null;

function tokenFingerprint() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') || '' : '';
  if (!token) return '';
  return token.slice(-16);
}

function normalizeApiUrl(input) {
  const raw = typeof input === 'string' ? input : input?.url || '';
  if (!raw) return null;
  if (raw.startsWith('/api/')) return raw;
  try {
    const parsed = new URL(raw, window.location.origin);
    if (parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/')) {
      return `${parsed.pathname}${parsed.search}`;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveTagsForUrl(urlPath = '') {
  const pathname = urlPath.split('?')[0];
  for (const rule of ROUTE_TAG_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)) {
      return rule.tags;
    }
  }
  return [];
}

function isCacheableUrl(urlPath) {
  if (!urlPath) return false;
  if (NON_CACHEABLE_PATTERNS.some((re) => re.test(urlPath))) return false;
  return resolveTagsForUrl(urlPath).length > 0;
}

function readFromSessionStorage(cacheKey) {
  try {
    const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${cacheKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.expiresAt <= Date.now()) {
      sessionStorage.removeItem(`${STORAGE_PREFIX}${cacheKey}`);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeToSessionStorage(cacheKey, entry) {
  try {
    // Only persist reasonably sized JSON snapshots (< 150 KB)
    if (entry.body.length > 150_000) return;
    sessionStorage.setItem(`${STORAGE_PREFIX}${cacheKey}`, JSON.stringify(entry));
  } catch {
    // Quota exceeded or private browsing — memory cache still works
  }
}

function setClientEntry(cacheKey, entry) {
  if (memoryCache.has(cacheKey)) {
    memoryCache.delete(cacheKey);
  }
  while (memoryCache.size >= MAX_CLIENT_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (!oldest) break;
    memoryCache.delete(oldest);
  }
  memoryCache.set(cacheKey, entry);
  writeToSessionStorage(cacheKey, entry);
}

export function invalidateClientCacheTags(tags = [], { notify = false, meta = {} } = {}) {
  const tagList = [...new Set((Array.isArray(tags) ? tags : [tags]).filter(Boolean))];
  if (!tagList.length) return;

  const clearAll = tagList.includes('*');
  const tagSet = new Set(tagList);

  for (const [key, entry] of [...memoryCache.entries()]) {
    if (clearAll || entry.tags.some((t) => tagSet.has(t))) {
      memoryCache.delete(key);
    }
  }

  // Clear matching sessionStorage snapshots as well
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const storageKey = sessionStorage.key(i);
      if (!storageKey || !storageKey.startsWith(STORAGE_PREFIX)) continue;
      if (clearAll) {
        sessionStorage.removeItem(storageKey);
        continue;
      }
      try {
        const parsed = JSON.parse(sessionStorage.getItem(storageKey) || 'null');
        if (!parsed || (Array.isArray(parsed.tags) && parsed.tags.some((t) => tagSet.has(t)))) {
          sessionStorage.removeItem(storageKey);
        }
      } catch {
        sessionStorage.removeItem(storageKey);
      }
    }
  } catch {
    // Ignore sessionStorage errors
  }

  if (notify && typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('rise:db-changed', {
        detail: { tags: tagList, ...meta, timestamp: Date.now() }
      })
    );
  }
}

export function resetRealtimeCache() {
  memoryCache.clear();
  inflightRequests.clear();
  socketBound = false;
  hasConnectedOnce = false;
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i -= 1) {
      const storageKey = sessionStorage.key(i);
      if (storageKey && storageKey.startsWith(STORAGE_PREFIX)) {
        sessionStorage.removeItem(storageKey);
      }
    }
  } catch {
    // Ignore storage errors
  }
}

function makeSyntheticJsonResponse(entry) {
  return new Response(entry.body, {
    status: entry.status || 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Client-Cache': 'HIT',
      'X-Client-Cache-Age': String(Math.max(0, Date.now() - (entry.createdAt || Date.now())))
    }
  });
}

function getHeaderValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return String(v || '');
  }
  return '';
}

function makeFriendlyErrorResponse(status = 503, message) {
  const safeStatus = Number.isInteger(status) && status >= 400 && status <= 599 ? status : 503;
  return new Response(
    JSON.stringify({ error: message || friendlyStatusMessage(safeStatus) }),
    {
      status: safeStatus,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    }
  );
}

async function normalizeApiResponse(response) {
  if (!response) {
    return makeFriendlyErrorResponse(503);
  }
  if (response.status === 204) {
    return response;
  }

  const contentType = (response.headers.get('content-type') || '').toLowerCase();

  // Leave successful non-JSON responses (PDFs, images, downloads, streams) untouched
  if (response.ok && !contentType.includes('application/json')) {
    return response;
  }

  // For error responses (or JSON responses), ensure callers calling .json() never crash on empty/HTML bodies
  if (!response.ok) {
    let rawText = '';
    try {
      rawText = await response.clone().text();
    } catch {
      return makeFriendlyErrorResponse(response.status);
    }

    if (!rawText || !rawText.trim()) {
      return makeFriendlyErrorResponse(response.status);
    }

    try {
      const parsed = JSON.parse(rawText);
      if (parsed && typeof parsed === 'object') {
        const errMsg = parsed.error || parsed.detail || parsed.message;
        if (errMsg && isTechnicalErrorMessage(errMsg)) {
          return makeFriendlyErrorResponse(response.status);
        }
        return response;
      }
      return makeFriendlyErrorResponse(response.status);
    } catch {
      // Non-JSON error body (e.g., HTML 502/503/504 page or proxy error text)
      return makeFriendlyErrorResponse(response.status);
    }
  }

  return response;
}

async function safeOriginalFetch(input, init) {
  try {
    const res = await originalFetch(input, init);
    return await normalizeApiResponse(res);
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw err;
    }
    return makeFriendlyErrorResponse(
      503,
      'Unable to connect to the server right now. Please wait a moment and try again.'
    );
  }
}

/**
 * Installs a transparent, user-scoped instant cache over `window.fetch` for GET `/api/*`
 * JSON endpoints, with automatic invalidation on local mutations and real-time Socket.IO events.
 * Also guarantees all `/api/*` failures return clean, user-friendly JSON instead of empty/HTML proxy errors.
 */
export function installRealtimeCacheFetch() {
  if (fetchInstalled || typeof window === 'undefined' || typeof window.fetch !== 'function') {
    return;
  }
  fetchInstalled = true;
  originalFetch = window.fetch.bind(window);

  window.fetch = async (input, init = {}) => {
    const method = String(init?.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
    const apiUrl = normalizeApiUrl(input);

    if (!apiUrl) {
      return originalFetch(input, init);
    }

    // Mutating API calls: perform network call and immediately invalidate affected client tags
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      const response = await safeOriginalFetch(input, init);
      if (response.ok) {
        const tags = resolveTagsForUrl(apiUrl);
        if (tags.length > 0 && !/^\/api\/program\/ai\//i.test(apiUrl)) {
          invalidateClientCacheTags(tags, { notify: true, meta: { action: method.toLowerCase(), source: 'local' } });
        }
      }
      return response;
    }

    // Only cache eligible authenticated GET endpoints
    if (method !== 'GET' || !isCacheableUrl(apiUrl)) {
      return safeOriginalFetch(input, init);
    }

    const bypass =
      getHeaderValue(init?.headers, 'x-bypass-cache') === '1' ||
      init?.cache === 'reload';

    const fp = tokenFingerprint();
    if (!fp) {
      return safeOriginalFetch(input, init);
    }

    const cacheKey = `${fp}:${apiUrl}`;
    const now = Date.now();

    if (!bypass) {
      let cached = memoryCache.get(cacheKey);
      if (!cached) {
        cached = readFromSessionStorage(cacheKey);
        if (cached) {
          memoryCache.set(cacheKey, cached);
        }
      }
      if (cached && cached.expiresAt > now) {
        return makeSyntheticJsonResponse(cached);
      }
      if (cached) {
        memoryCache.delete(cacheKey);
      }
    }

    // Deduplicate concurrent identical GET requests
    if (!bypass && inflightRequests.has(cacheKey)) {
      const shared = await inflightRequests.get(cacheKey);
      return new Response(shared.body, {
        status: shared.status,
        headers: { 'Content-Type': shared.contentType }
      });
    }

    const networkPromise = (async () => {
      const response = await safeOriginalFetch(input, init);
      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.includes('application/json')) {
        const text = await response.text();
        if (text && text.trim()) {
          const tags = resolveTagsForUrl(apiUrl);
          const timestamp = Date.now();
          setClientEntry(cacheKey, {
            body: text,
            status: response.status,
            tags,
            createdAt: timestamp,
            expiresAt: timestamp + CLIENT_TTL_MS
          });
          return {
            body: text,
            status: response.status,
            contentType,
            headers: response.headers
          };
        }
      }
      return { rawResponse: response };
    })();

    const wrappedPromise = networkPromise.then((result) => {
      inflightRequests.delete(cacheKey);
      return result;
    }, (err) => {
      inflightRequests.delete(cacheKey);
      throw err;
    });

    if (!bypass) {
      inflightRequests.set(
        cacheKey,
        wrappedPromise.then((res) => {
          if (res.rawResponse) {
            return res.rawResponse.clone().text().then((body) => ({
              body,
              status: res.rawResponse.status,
              contentType: res.rawResponse.headers.get('content-type') || 'application/json'
            }));
          }
          return res;
        })
      );
    }

    const result = await wrappedPromise;
    if (result.rawResponse) return result.rawResponse;

    const clonedHeaders = new Headers(result.headers);
    clonedHeaders.set('X-Client-Cache', 'MISS');
    return new Response(result.body, {
      status: result.status,
      headers: clonedHeaders
    });
  };
}

/**
 * Connects the authenticated Socket.IO singleton to real-time `db:changed` broadcasts
 * from the backend so all open views stay live without manual page refreshes.
 */
export function startRealtimeCacheSync() {
  if (typeof window === 'undefined' || !localStorage.getItem('token')) return () => {};
  const socket = getSocketClient();
  if (socketBound) return () => {};
  socketBound = true;

  const handleDbChanged = (payload = {}) => {
    const tags = Array.isArray(payload.tags) ? payload.tags : ['*'];
    invalidateClientCacheTags(tags, {
      notify: true,
      meta: { model: payload.model, action: payload.action, source: 'socket' }
    });
  };

  const handleConnect = () => {
    if (hasConnectedOnce) {
      // Reconnected after a drop: evict cache and ask active views to refresh cleanly
      invalidateClientCacheTags(['*'], {
        notify: true,
        meta: { action: 'reconnect', source: 'socket' }
      });
    }
    hasConnectedOnce = true;
  };

  socket.on('db:changed', handleDbChanged);
  socket.on('connect', handleConnect);

  return () => {
    socket.off('db:changed', handleDbChanged);
    socket.off('connect', handleConnect);
    socketBound = false;
  };
}
