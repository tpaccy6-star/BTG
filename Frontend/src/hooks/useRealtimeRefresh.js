import { useEffect, useRef } from 'react';

/**
 * Subscribes a React view/component to real-time `rise:db-changed` invalidation
 * events (emitted by Socket.IO `db:changed` broadcasts and local mutations).
 * Automatically debounces bursts and defers refreshes while the tab is hidden.
 */
export function useRealtimeRefresh(tags = [], onRefresh, { enabled = true, debounceMs = 220 } = {}) {
  const callbackRef = useRef(onRefresh);
  const timerRef = useRef(null);
  const pendingWhenHiddenRef = useRef(false);
  const tagsKey = Array.isArray(tags) ? tags.join('|') : String(tags || '');

  useEffect(() => {
    callbackRef.current = onRefresh;
  }, [onRefresh]);

  useEffect(() => {
    if (!enabled || !tagsKey) return undefined;
    const watched = new Set(tagsKey.split('|').filter(Boolean));

    const trigger = () => {
      if (document.hidden) {
        pendingWhenHiddenRef.current = true;
        return;
      }
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        if (typeof callbackRef.current === 'function') {
          callbackRef.current();
        }
      }, debounceMs);
    };

    const handleDbChanged = (event) => {
      const incoming = event?.detail?.tags || [];
      if (!Array.isArray(incoming) || incoming.length === 0) return;
      if (incoming.includes('*') || watched.has('*') || incoming.some((t) => watched.has(t))) {
        trigger();
      }
    };

    const handleVisibility = () => {
      if (!document.hidden && pendingWhenHiddenRef.current) {
        pendingWhenHiddenRef.current = false;
        trigger();
      }
    };

    window.addEventListener('rise:db-changed', handleDbChanged);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.removeEventListener('rise:db-changed', handleDbChanged);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, tagsKey, debounceMs]);
}

export default useRealtimeRefresh;
