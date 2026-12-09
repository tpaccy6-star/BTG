import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { AlertTriangle, LoaderCircle, RotateCcw, Volume2, VolumeX, Radio } from 'lucide-react';

/**
 * HLS Broadcast Player for ultra-scale webinars (500–1,000+ viewers).
 * Uses hls.js low-latency mode, falls back to native HLS on Safari/iOS.
 */
export default function HlsBroadcastPlayer({ src, title = 'Live Broadcast', hostName = '' }) {
  const videoRef = useRef(null);
  const hlsRef = useRef(null);
  const [status, setStatus] = useState('loading'); // loading | playing | buffering | error
  const [errorMsg, setErrorMsg] = useState('');
  const [isMuted, setIsMuted] = useState(true);
  const [needsTap, setNeedsTap] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const [latencySec, setLatencySec] = useState(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return undefined;
    setStatus('loading');
    setErrorMsg('');

    const tryPlay = () => {
      video
        .play()
        .then(() => setNeedsTap(false))
        .catch(() => setNeedsTap(true));
    };

    const onPlaying = () => setStatus('playing');
    const onWaiting = () => setStatus('buffering');
    video.addEventListener('playing', onPlaying);
    video.addEventListener('waiting', onWaiting);

    let latencyTimer = null;

    if (Hls.isSupported()) {
      const hls = new Hls({
        lowLatencyMode: true,
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 8,
        backBufferLength: 30,
        enableWorker: true
      });
      hlsRef.current = hls;
      hls.loadSource(src);
      hls.attachMedia(video);
      hls.on(Hls.Events.MANIFEST_PARSED, tryPlay);
      hls.on(Hls.Events.ERROR, (_evt, data) => {
        if (!data?.fatal) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          setStatus('buffering');
          setTimeout(() => hls.startLoad(), 2500);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls.recoverMediaError();
        } else {
          setStatus('error');
          setErrorMsg('The broadcast stream could not be played.');
          hls.destroy();
        }
      });
      latencyTimer = setInterval(() => {
        if (typeof hls.latency === 'number' && Number.isFinite(hls.latency)) {
          setLatencySec(Math.max(0, Math.round(hls.latency)));
        }
      }, 3000);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
      video.addEventListener('loadedmetadata', tryPlay, { once: true });
    } else {
      setStatus('error');
      setErrorMsg('This browser does not support HLS playback.');
    }

    return () => {
      if (latencyTimer) clearInterval(latencyTimer);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('waiting', onWaiting);
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
      video.removeAttribute('src');
      video.load();
    };
  }, [src, retryKey]);

  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
    if (video.paused) video.play().catch(() => {});
  };

  const handleTapToPlay = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = false;
    setIsMuted(false);
    video.play().then(() => setNeedsTap(false)).catch(() => {});
  };

  const jumpToLive = () => {
    const hls = hlsRef.current;
    const video = videoRef.current;
    if (hls && typeof hls.liveSyncPosition === 'number') {
      video.currentTime = hls.liveSyncPosition;
    } else if (video?.seekable?.length) {
      video.currentTime = video.seekable.end(video.seekable.length - 1);
    }
  };

  if (!src) {
    return (
      <div className="h-full w-full rounded-2xl border border-white/10 bg-[#13233b] flex flex-col items-center justify-center gap-3 p-6 text-center">
        <Radio size={34} className="text-yellow-400" />
        <p className="text-sm font-black text-white">Waiting for the broadcast to begin…</p>
        <p className="text-xs text-slate-400 max-w-sm">
          The host will start the HLS broadcast shortly. Chat, reactions, and hand-raise are already live.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-black">
      <video
        ref={videoRef}
        playsInline
        muted={isMuted}
        controls={false}
        className="h-full w-full object-contain bg-black"
        aria-label={`${title} live broadcast`}
      />

      {/* Top overlay */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-white shadow">
          <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
          HLS Live
          {latencySec !== null && <span className="opacity-80 normal-case font-bold">· ~{latencySec}s delay</span>}
        </span>
        {hostName && (
          <span className="truncate rounded-lg bg-slate-950/70 px-2.5 py-1 text-[11px] font-bold text-white">
            {hostName}
          </span>
        )}
      </div>

      {/* Bottom controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-2">
        <button
          type="button"
          onClick={jumpToLive}
          className="rounded-xl bg-slate-950/75 hover:bg-slate-950 px-3 py-2 text-[11px] font-black text-white border border-white/15"
        >
          Go Live
        </button>
        <button
          type="button"
          onClick={toggleMute}
          aria-label={isMuted ? 'Unmute broadcast' : 'Mute broadcast'}
          className="rounded-xl bg-slate-950/75 hover:bg-slate-950 p-2 text-white border border-white/15"
        >
          {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      </div>

      {(status === 'loading' || status === 'buffering') && !needsTap && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 pointer-events-none">
          <LoaderCircle size={30} className="animate-spin text-yellow-400" />
          <p className="text-xs font-bold text-slate-200">
            {status === 'loading' ? 'Connecting to broadcast…' : 'Buffering…'}
          </p>
        </div>
      )}

      {needsTap && status !== 'error' && (
        <button
          type="button"
          onClick={handleTapToPlay}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/55 text-white"
        >
          <Volume2 size={34} className="text-yellow-400" />
          <span className="text-sm font-black">Tap to watch with sound</span>
        </button>
      )}

      {status === 'error' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/75 p-6 text-center">
          <AlertTriangle size={30} className="text-amber-400" />
          <p className="text-sm font-bold text-white">{errorMsg}</p>
          <button
            type="button"
            onClick={() => setRetryKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 px-4 py-2 text-xs font-black text-blue-950"
          >
            <RotateCcw size={13} /> Retry
          </button>
        </div>
      )}
    </div>
  );
}
