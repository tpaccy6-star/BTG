 import React, { useEffect, useRef, useState } from 'react';
import { Lock, Mic, Pause, Play, SendHorizontal, Trash2, Unlock } from 'lucide-react';
import { formatDuration, triggerHaptic } from './chatUtils';

// Point 40: Voice note recording with live timer, Pause/Resume + preview playback, cancel, and hands-free lock
export default function VoiceRecorderBar({ onComplete, onCancel, onError, palette = 'whatsapp' }) {
  const [elapsedSec, setElapsedSec] = useState(0);
  const [locked, setLocked] = useState(true);
  const [recordingReady, setRecordingReady] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const mimeTypeRef = useRef('audio/webm');
  const cancelledRef = useRef(false);
  const segmentStartRef = useRef(null);
  const accumulatedMsRef = useRef(0);
  const isPausedRef = useRef(false);
  const previewAudioRef = useRef(null);
  const previewUrlRef = useRef(null);
  const touchStartRef = useRef(null);

  const revokePreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.currentTime = 0;
    }
    setIsPlayingPreview(false);
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  };

  const getActiveRecordedMs = () => {
    if (isPausedRef.current || !segmentStartRef.current) {
      return accumulatedMsRef.current;
    }
    return accumulatedMsRef.current + (Date.now() - segmentStartRef.current);
  };

  useEffect(() => {
    let active = true;
    let timerId = null;

    const startRecording = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Voice recording is not supported in this browser.');
        }
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeCandidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
        const chosenMime = mimeCandidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) || '';
        const recorder = new MediaRecorder(stream, chosenMime ? { mimeType: chosenMime } : undefined);
        mediaRecorderRef.current = recorder;
        mimeTypeRef.current = recorder.mimeType || chosenMime || 'audio/webm';
        chunksRef.current = [];
        accumulatedMsRef.current = 0;
        segmentStartRef.current = Date.now();
        isPausedRef.current = false;

        recorder.ondataavailable = (evt) => {
          if (evt.data && evt.data.size > 0) {
            chunksRef.current.push(evt.data);
          }
        };

        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          revokePreview();
          if (cancelledRef.current) return;
          const totalMs = getActiveRecordedMs();
          const durationSec = Math.max(1, Math.round(totalMs / 1000));
          const mimeType = recorder.mimeType || mimeTypeRef.current || 'audio/webm';
          const ext = mimeType.includes('ogg') ? 'ogg' : mimeType.includes('mp4') ? 'm4a' : 'webm';
          const blob = new Blob(chunksRef.current, { type: mimeType });
          if (blob.size < 200) {
            onCancel?.();
            return;
          }
          const file = new File([blob], `voice-note-${Date.now()}.${ext}`, { type: mimeType });
          onComplete?.(file, durationSec);
        };

        recorder.start(200);
        setRecordingReady(true);
        triggerHaptic(15);

        timerId = setInterval(() => {
          setElapsedSec(Math.floor(getActiveRecordedMs() / 1000));
        }, 200);
      } catch (err) {
        onError?.(err?.message || 'Microphone access was denied.');
        onCancel?.();
      }
    };

    startRecording();

    return () => {
      active = false;
      if (timerId) clearInterval(timerId);
      revokePreview();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        cancelledRef.current = true;
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleTogglePause = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    if (recorder.state === 'recording') {
      try {
        if (typeof recorder.requestData === 'function') recorder.requestData();
        recorder.pause();
      } catch {
        onError?.('Pause is not supported in this browser.');
        return;
      }
      if (segmentStartRef.current) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = null;
      }
      isPausedRef.current = true;
      setIsPaused(true);
      setElapsedSec(Math.floor(accumulatedMsRef.current / 1000));
      triggerHaptic(12);

      // Build quick audio preview from chunks recorded so far
      setTimeout(() => {
        if (!isPausedRef.current || chunksRef.current.length === 0) return;
        const blob = new Blob(chunksRef.current, { type: mimeTypeRef.current });
        if (blob.size > 0) {
          const url = URL.createObjectURL(blob);
          previewUrlRef.current = url;
          setPreviewUrl(url);
        }
      }, 120);
    } else if (recorder.state === 'paused') {
      revokePreview();
      try {
        recorder.resume();
      } catch {
        return;
      }
      segmentStartRef.current = Date.now();
      isPausedRef.current = false;
      setIsPaused(false);
      triggerHaptic(12);
    }
  };

  const handleTogglePreviewPlay = async () => {
    const audio = previewAudioRef.current;
    if (!audio || !previewUrl) return;
    if (isPlayingPreview) {
      audio.pause();
      setIsPlayingPreview(false);
    } else {
      try {
        await audio.play();
        setIsPlayingPreview(true);
      } catch {
        setIsPlayingPreview(false);
      }
    }
  };

  const handleCancel = () => {
    cancelledRef.current = true;
    revokePreview();
    triggerHaptic([10, 30, 10]);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    onCancel?.();
  };

  const handleSend = () => {
    cancelledRef.current = false;
    revokePreview();
    triggerHaptic(15);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      if (!isPausedRef.current && segmentStartRef.current) {
        accumulatedMsRef.current += Date.now() - segmentStartRef.current;
        segmentStartRef.current = null;
      }
      mediaRecorderRef.current.stop();
    }
  };

  const handleTouchStart = (e) => {
    const touch = e.touches?.[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchMove = (e) => {
    const touch = e.touches?.[0];
    if (!touch || !touchStartRef.current) return;
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    if (dx < -70) {
      touchStartRef.current = null;
      handleCancel();
    } else if (dy < -50 && !locked) {
      setLocked(true);
      triggerHaptic(12);
    }
  };

  const accentBtn = palette === 'riseher'
    ? 'bg-[#1a365f] hover:bg-[#142a4a] text-[#fdc306]'
    : 'bg-[#00a884] hover:bg-[#008f72] text-white';

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      className={`flex items-center gap-1.5 sm:gap-2 w-full px-2 sm:px-3 py-1.5 sm:py-2 rounded-full bg-white dark:bg-[#2a3942] border shadow-md transition-colors ${
        isPaused
          ? 'border-amber-300 dark:border-amber-500/45'
          : 'border-rose-300 dark:border-rose-500/40'
      }`}
      role="region"
      aria-label={isPaused ? 'Voice note paused' : 'Recording voice note'}
    >
      {previewUrl && (
        <audio
          ref={previewAudioRef}
          src={previewUrl}
          onEnded={() => setIsPlayingPreview(false)}
          className="hidden"
        />
      )}

      {/* Discard */}
      <button
        type="button"
        onClick={handleCancel}
        aria-label="Discard voice recording"
        title="Discard recording"
        className="w-10 h-10 rounded-full flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors shrink-0"
      >
        <Trash2 className="w-5 h-5" />
      </button>

      {/* Preview playback button when paused */}
      {isPaused && previewUrl && (
        <button
          type="button"
          onClick={handleTogglePreviewPlay}
          aria-label={isPlayingPreview ? 'Pause preview' : 'Play recorded preview'}
          title={isPlayingPreview ? 'Pause preview' : 'Listen before sending'}
          className="w-9 h-9 rounded-full bg-slate-100 dark:bg-[#202c33] hover:bg-slate-200 dark:hover:bg-[#374248] text-slate-800 dark:text-slate-100 flex items-center justify-center shrink-0 transition-colors"
        >
          {isPlayingPreview ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
        </button>
      )}

      {/* Status dot, timer, waveform & status text */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <span
          className={`w-2.5 h-2.5 rounded-full shrink-0 ${
            isPaused ? 'bg-amber-500' : 'bg-rose-500 animate-pulse'
          }`}
        />
        <span className="text-xs sm:text-sm font-bold tabular-nums text-slate-800 dark:text-slate-100 shrink-0">
          {formatDuration(elapsedSec)}
        </span>
        <div className="flex items-center gap-0.5 flex-1 max-w-[110px] sm:max-w-[130px] h-5" aria-hidden="true">
          {[40, 75, 55, 95, 65, 85, 45, 90, 60, 80, 50, 70].map((h, idx) => (
            <span
              key={idx}
              className={`w-1 rounded-full transition-all ${
                isPaused
                  ? 'bg-amber-400/75 dark:bg-amber-400/60'
                  : 'bg-rose-400/80 dark:bg-rose-400/70'
              }`}
              style={{
                height: `${
                  !recordingReady
                    ? 20
                    : isPaused
                      ? Math.max(20, Math.round(h * 0.55))
                      : ((h + ((elapsedSec * 19 + idx * 17) % 40)) % 85) + 15
                }%`
              }}
            />
          ))}
        </div>
        <span className="hidden md:inline text-xs text-slate-500 dark:text-slate-400 truncate">
          {isPaused
            ? 'Paused · Tap mic to resume or send'
            : locked
              ? 'Recording · Tap pause or send'
              : 'Slide left to cancel · Slide up to lock'}
        </span>
      </div>

      {/* Pause / Resume button */}
      <button
        type="button"
        onClick={handleTogglePause}
        disabled={!recordingReady}
        aria-label={isPaused ? 'Resume recording' : 'Pause recording'}
        title={isPaused ? 'Resume recording' : 'Pause recording'}
        className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 disabled:opacity-40 ${
          isPaused
            ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-sm'
            : 'border-2 border-rose-500 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
        }`}
      >
        {isPaused ? <Mic className="w-4 h-4" /> : <Pause className="w-4 h-4 fill-current" />}
      </button>

      {/* Hands-free lock */}
      <button
        type="button"
        onClick={() => setLocked((prev) => !prev)}
        aria-label={locked ? 'Unlock hands-free recording' : 'Lock hands-free recording'}
        title={locked ? 'Hands-free locked' : 'Lock hands-free'}
        className={`hidden sm:flex w-9 h-9 rounded-full items-center justify-center transition-colors shrink-0 ${
          locked
            ? 'bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300'
            : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-[#374248]'
        }`}
      >
        {locked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
      </button>

      {/* Send */}
      <button
        type="button"
        onClick={handleSend}
        disabled={!recordingReady}
        aria-label="Send voice note"
        title="Send voice note"
        className={`w-11 h-11 rounded-full flex items-center justify-center shadow-sm transition-all shrink-0 disabled:opacity-50 ${accentBtn}`}
      >
        <SendHorizontal className="w-5 h-5" />
      </button>
    </div>
  );
}
