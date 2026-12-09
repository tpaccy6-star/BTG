import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, Pause, Play } from 'lucide-react';
import { formatDuration } from './chatUtils';

const SPEEDS = [1, 1.5, 2];
let activeVoiceAudio = null;

// Point 41: Voice note playback with waveform, play/pause, scrubbing, and 1x / 1.5x / 2x speed
export default function VoiceMessagePlayer({ attachment, isMine = false, palette = 'whatsapp' }) {
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(Number(attachment?.durationSec) || 0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const waveformBars = useMemo(() => {
    const seedStr = String(attachment?.url || attachment?.name || 'voice');
    let seed = 0;
    for (let i = 0; i < seedStr.length; i += 1) {
      seed = (seed * 31 + seedStr.charCodeAt(i)) % 997;
    }
    return Array.from({ length: 24 }, (_, idx) => {
      const val = ((seed + idx * 53) % 72) + 22;
      return val;
    });
  }, [attachment?.url, attachment?.name]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration);
      }
    };
    const onPause = () => setIsPlaying(false);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
      if (activeVoiceAudio === audio) activeVoiceAudio = null;
    };
  }, []);

  const togglePlay = async (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        if (activeVoiceAudio && activeVoiceAudio !== audio) {
          activeVoiceAudio.pause();
        }
        activeVoiceAudio = audio;
        audio.playbackRate = SPEEDS[speedIdx];
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
      }
    }
  };

  const cycleSpeed = (e) => {
    e.stopPropagation();
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  };

  const handleScrub = (e) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * duration;
    setCurrentTime(audio.currentTime);
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;
  const playBtnClass = palette === 'riseher'
    ? (isMine ? 'bg-[#fdc306] text-[#10284b]' : 'bg-[#1a365f] text-white')
    : 'bg-[#00a884] text-white';

  return (
    <div className="flex items-center gap-2 sm:gap-2.5 w-full min-w-[180px] sm:min-w-[220px] max-w-[290px] py-1">
      <audio ref={audioRef} src={attachment?.url} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
        className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 shadow-sm transition-transform active:scale-95 ${playBtnClass}`}
      >
        {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
      </button>

      <div className="flex-1 min-w-0">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Voice note progress"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={handleScrub}
          className="flex items-center gap-[2px] h-7 cursor-pointer select-none"
        >
          {waveformBars.map((heightPct, idx) => {
            const barRatio = (idx + 1) / waveformBars.length;
            const played = barRatio <= progress;
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-colors ${
                  played
                    ? palette === 'riseher'
                      ? (isMine ? 'bg-[#fdc306]' : 'bg-[#1a365f] dark:bg-[#fdc306]')
                      : 'bg-[#00a884] dark:bg-[#25d366]'
                    : 'bg-slate-400/50 dark:bg-slate-500/50'
                }`}
                style={{ height: `${heightPct}%` }}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] font-semibold opacity-75 mt-0.5 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Mic className="w-3 h-3" />
            {formatDuration(isPlaying || currentTime > 0 ? currentTime : duration)}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`Playback speed ${SPEEDS[speedIdx]}x`}
            className="px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/10 hover:bg-black/20 dark:hover:bg-white/20 text-[10px] font-bold transition-colors"
          >
            {SPEEDS[speedIdx]}x
          </button>
        </div>
      </div>
    </div>
  );
}
