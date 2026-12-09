import React, { useEffect, useState } from 'react';
import { Video, X, Radio } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { getSocketClient } from '../../utils/socketClient';

function playLiveStartChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    // Two-tone pleasant chime: D5 (587.33 Hz) -> A5 (880 Hz)
    const playTone = (freq, startOffset, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);
      gain.gain.setValueAtTime(0.0001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration);
    };

    playTone(587.33, 0, 0.24);
    playTone(880, 0.16, 0.34);

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 800);
  } catch {
    // Autoplay audio may be blocked before user interaction
  }
}

export default function LiveClassAlertListener({ isSuppressed = false, onJoinSession }) {
  const [alertData, setAlertData] = useState(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return undefined;

    const socket = getSocketClient();

    const triggerAlert = (payload) => {
      if (isSuppressed || !payload?.sessionId) return;
      playLiveStartChime();
      setAlertData({
        sessionId: payload.sessionId,
        title: payload.title || 'Live Classroom',
        hostName: payload.hostName || 'Instructor',
        topic: payload.topic || ''
      });
    };

    const handleSessionStarted = (data) => {
      triggerAlert(data);
    };

    const handleNotificationNew = (notif) => {
      if (notif?.type !== 'live_session') return;
      const match = String(notif.link || '').match(/#\/live\/([^/]+)/);
      const sessionId = notif.sessionId || (match ? match[1] : null);
      if (!sessionId) return;
      triggerAlert({
        sessionId,
        title: notif.title?.replace(/^Live Class.*?:\s*/i, '') || 'Live Classroom',
        hostName: 'Generation Rise',
        topic: notif.message || ''
      });
    };

    const handleSessionEnded = (data) => {
      setAlertData((prev) => {
        if (!prev) return null;
        if (!data?.sessionId || String(prev.sessionId) === String(data.sessionId)) {
          return null;
        }
        return prev;
      });
    };

    socket.on('live:session-started', handleSessionStarted);
    socket.on('live:session-ended', handleSessionEnded);
    socket.on('notification:new', handleNotificationNew);

    return () => {
      socket.off('live:session-started', handleSessionStarted);
      socket.off('live:session-ended', handleSessionEnded);
      socket.off('notification:new', handleNotificationNew);
    };
  }, [isSuppressed]);

  useEffect(() => {
    if (isSuppressed && alertData) {
      setAlertData(null);
    }
  }, [isSuppressed, alertData]);

  return (
    <AnimatePresence>
      {alertData && !isSuppressed && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          role="alert"
          className="fixed bottom-20 right-4 lg:bottom-6 lg:right-6 z-[110] w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-emerald-400/50 bg-[#10284b] text-white p-4 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <Radio size={18} className="animate-pulse" />
              </span>
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-emerald-300">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  Live Classroom Started
                </span>
                <h4 className="mt-0.5 text-sm font-black truncate">{alertData.title}</h4>
                <p className="mt-0.5 text-xs text-blue-200 truncate">
                  Host: {alertData.hostName}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAlertData(null)}
              aria-label="Dismiss live class alert"
              className="rounded-lg p-1 text-blue-200 hover:bg-white/10 hover:text-white transition"
            >
              <X size={15} />
            </button>
          </div>

          <div className="mt-3.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const sid = alertData.sessionId;
                setAlertData(null);
                if (onJoinSession) onJoinSession(sid);
              }}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-blue-950 transition"
            >
              <Video size={14} />
              <span>Join Class Now</span>
            </button>
            <button
              type="button"
              onClick={() => setAlertData(null)}
              className="rounded-xl border border-white/20 px-3 py-2 text-xs font-bold text-blue-100 hover:bg-white/10 transition"
            >
              Later
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
