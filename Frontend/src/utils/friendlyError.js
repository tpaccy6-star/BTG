const TECHNICAL_ERROR_PATTERNS = [
  /unexpected end of json input/i,
  /failed to execute ['"]?json['"]? on ['"]?response['"]?/i,
  /unexpected token\s*['"]?<['"]?/i,
  /unexpected non-whitespace character after json/i,
  /json\.parse/i,
  /is not valid json/i,
  /failed to fetch/i,
  /networkerror/i,
  /network request failed/i,
  /load failed/i,
  /econnrefused/i,
  /econnreset/i,
  /etimedout/i,
  /socket hang up/i,
  /bad gateway/i,
  /gateway timeout/i,
  /service unavailable/i,
  /proxy error/i,
  /^syntaxerror\b/i,
  /^typeerror\b/i
];

export function friendlyStatusMessage(status) {
  if (status === 401) {
    return 'Your session has expired or your credentials are incorrect. Please try signing in again.';
  }
  if (status === 403) {
    return 'You do not have permission to perform this action.';
  }
  if (status === 404) {
    return 'We could not find what you requested. Please refresh and try again.';
  }
  if (status === 408 || status === 504) {
    return 'The request took too long to respond. Please check your connection and try again.';
  }
  if (status === 413) {
    return 'The file you tried to upload is too large. Please choose a smaller file.';
  }
  if (status === 429) {
    return 'Too many attempts right now. Please wait a moment and try again.';
  }
  if (status === 502 || status === 503) {
    return 'We are having trouble reaching the server right now. Please wait a moment and try again.';
  }
  if (status >= 500) {
    return 'The service is temporarily unavailable. Please try again in a moment.';
  }
  return 'Something went wrong. Please try again.';
}

export function isTechnicalErrorMessage(message = '') {
  const text = String(message || '').trim();
  if (!text) return false;
  return TECHNICAL_ERROR_PATTERNS.some((pattern) => pattern.test(text));
}

export function toFriendlyErrorMessage(
  errOrMessage,
  fallback = 'Something went wrong. Please try again in a moment.'
) {
  const raw =
    typeof errOrMessage === 'string'
      ? errOrMessage
      : errOrMessage?.message || errOrMessage?.error || errOrMessage?.detail || '';
  const cleaned = String(raw || '').trim();

  if (!cleaned) return fallback;

  if (/failed to fetch|networkerror|network request failed|load failed|econnrefused|econnreset/i.test(cleaned)) {
    return 'Unable to connect to the server right now. Please check your connection and try again.';
  }

  if (isTechnicalErrorMessage(cleaned)) {
    return fallback;
  }

  return cleaned;
}

export async function safeReadJson(response) {
  if (!response) {
    return {
      ok: false,
      status: 503,
      data: { error: friendlyStatusMessage(503) }
    };
  }

  let text = '';
  try {
    text = await response.text();
  } catch {
    return {
      ok: false,
      status: response.status || 503,
      data: { error: friendlyStatusMessage(response.status || 503) }
    };
  }

  if (!text || !text.trim()) {
    return {
      ok: response.ok,
      status: response.status,
      data: response.ok ? {} : { error: friendlyStatusMessage(response.status) }
    };
  }

  try {
    const parsed = JSON.parse(text);
    if (!response.ok && parsed && typeof parsed === 'object') {
      const msg = parsed.error || parsed.detail || parsed.message;
      if (msg && isTechnicalErrorMessage(msg)) {
        return {
          ok: false,
          status: response.status,
          data: { ...parsed, error: friendlyStatusMessage(response.status) }
        };
      }
    }
    return { ok: response.ok, status: response.status, data: parsed };
  } catch {
    return {
      ok: false,
      status: response.status || 503,
      data: { error: friendlyStatusMessage(response.status || 503) }
    };
  }
}
