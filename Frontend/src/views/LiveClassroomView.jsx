import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  MonitorOff,
  Hand,
  Smile,
  MessageSquare,
  Users,
  PhoneOff,
  Maximize2,
  Minimize2,
  X,
  Send,
  UserX,
  Volume2,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  LoaderCircle,
  ShieldAlert,
  Download,
  Eye,
  Printer,
  Search,
  Calendar,
  UserCheck,
  UserMinus,
  Timer,
  BarChart3,
  BookOpen,
  FileText,
  Paperclip,
  Sparkles,
  AlertCircle,
  Radio,
  ArrowUpCircle,
  ArrowDownCircle,
  Tv
} from 'lucide-react';
import useLiveSession from '../hooks/useLiveSession';
import HlsBroadcastPlayer from '../components/live/HlsBroadcastPlayer';

const REACTION_EMOJIS = ['👍', '👏', '❤️', '😂', '🎉', '🔥', '🙌', '😮', '💡', '✅'];

function formatDuration(startIso, endIso) {
  if (!startIso || !endIso) return '—';
  const diffSec = Math.max(0, Math.floor((new Date(endIso) - new Date(startIso)) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function AvatarFallback({ name, avatarUrl, initials, large = false }) {
  return (
    <div
      className={`flex items-center justify-center rounded-full bg-blue-900 text-yellow-400 font-black border-2 border-white/20 shadow-lg overflow-hidden ${
        large ? 'h-24 w-24 text-2xl' : 'h-16 w-16 text-lg'
      }`}
    >
      {avatarUrl ? (
        <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
      ) : (
        initials || name?.slice(0, 2).toUpperCase() || 'U'
      )}
    </div>
  );
}

function LocalVideoTile({
  stream,
  currentUser,
  isAudioMuted,
  isVideoOff,
  isScreenSharing,
  isHandRaised,
  isHost,
  compact = false,
  contain = false
}) {
  const attachVideo = useCallback(
    (node) => {
      if (!node) return;
      if (node.srcObject !== stream) {
        node.srcObject = stream || null;
      }
      if (stream) {
        node.play().catch(() => {});
      }
    },
    [stream]
  );

  const hasLiveVideo = Boolean(
    stream &&
      stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled) &&
      (!isVideoOff || isScreenSharing)
  );

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-white/10 bg-[#13233b] flex items-center justify-center">
      {hasLiveVideo ? (
        <video
          ref={attachVideo}
          autoPlay
          playsInline
          muted
          className={`h-full w-full ${contain ? 'object-contain bg-black' : 'object-cover'} ${
            isScreenSharing ? '' : '-scale-x-100'
          }`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-4">
          <AvatarFallback
            name={currentUser?.name}
            avatarUrl={currentUser?.avatarUrl}
            initials={currentUser?.initials}
            large={!compact}
          />
          <span className="text-xs font-bold text-slate-300">Camera Off</span>
        </div>
      )}

      {isHandRaised && (
        <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-yellow-400 px-2.5 py-1 text-[11px] font-black text-blue-950 shadow">
          <Hand size={12} /> Hand Raised
        </div>
      )}

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm truncate">
          <span className="truncate">{currentUser?.name || 'You'} (You)</span>
          {isHost && <span className="rounded bg-yellow-400/20 px-1.5 py-0.5 text-[9px] text-yellow-300 uppercase">Host</span>}
        </span>
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            isAudioMuted ? 'bg-red-500/90 text-white' : 'bg-slate-950/75 text-emerald-400'
          }`}
        >
          {isAudioMuted ? <MicOff size={12} /> : <Mic size={12} />}
        </span>
      </div>
    </div>
  );
}

function RemoteVideoTile({ peer, compact = false, contain = false }) {
  const [audioBlocked, setAudioBlocked] = useState(false);
  const audioElRef = useRef(null);

  // Video element stays muted so dedicated <audio> plays voice cleanly with zero double-audio
  const attachVideo = useCallback(
    (node) => {
      if (!node) return;
      if (node.srcObject !== peer.stream) {
        node.srcObject = peer.stream || null;
      }
      if (peer.stream) {
        node.play().catch(() => {});
      }
    },
    [peer.stream]
  );

  const attachAudio = useCallback(
    (node) => {
      audioElRef.current = node;
      if (!node) return;
      if (node.srcObject !== peer.stream) {
        node.srcObject = peer.stream || null;
      }
      if (peer.stream) {
        node
          .play()
          .then(() => setAudioBlocked(false))
          .catch((err) => {
            if (err?.name === 'NotAllowedError') {
              setAudioBlocked(true);
            }
          });
      }
    },
    [peer.stream]
  );

  const handleEnableAudio = () => {
    if (!audioElRef.current) return;
    audioElRef.current
      .play()
      .then(() => setAudioBlocked(false))
      .catch(() => {});
  };

  const hasLiveVideo = Boolean(
    peer.stream &&
      peer.stream.getVideoTracks().some((t) => t.readyState === 'live') &&
      (!peer.isVideoOff || peer.isScreenSharing)
  );

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-2xl border bg-[#13233b] flex items-center justify-center ${
        peer.isHandRaised ? 'border-yellow-400 ring-2 ring-yellow-400/50' : 'border-white/10'
      }`}
    >
      {/* Dedicated audio sink (video is muted to prevent duplicate audio playback) */}
      <audio ref={attachAudio} autoPlay playsInline className="hidden" />

      {hasLiveVideo ? (
        <video
          ref={attachVideo}
          autoPlay
          playsInline
          muted
          className={`h-full w-full ${contain || peer.isScreenSharing ? 'object-contain bg-black' : 'object-cover'}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-4">
          <AvatarFallback
            name={peer.name}
            avatarUrl={peer.avatarUrl}
            initials={peer.initials}
            large={!compact}
          />
          <span className="text-xs font-bold text-slate-300">
            {peer.stream ? 'Camera Off' : 'Connecting…'}
          </span>
        </div>
      )}

      {peer.isHandRaised && (
        <div className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-yellow-400 px-2.5 py-1 text-[11px] font-black text-blue-950 shadow">
          <Hand size={12} /> Hand Raised
        </div>
      )}

      {audioBlocked && (
        <button
          type="button"
          onClick={handleEnableAudio}
          className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 px-3 py-1.5 text-[11px] font-black text-blue-950 shadow-lg transition"
        >
          <Volume2 size={13} /> Click to enable voice
        </button>
      )}

      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur-sm truncate">
          <span className="truncate">{peer.name}</span>
          {peer.isHost && <span className="rounded bg-yellow-400/20 px-1.5 py-0.5 text-[9px] text-yellow-300 uppercase">Host</span>}
          {peer.isScreenSharing && <span className="rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] text-emerald-300 uppercase">Presenting</span>}
        </span>
        <span
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ${
            peer.isAudioMuted ? 'bg-red-500/90 text-white' : 'bg-slate-950/75 text-emerald-400'
          }`}
        >
          {peer.isAudioMuted ? <MicOff size={12} /> : <Mic size={12} />}
        </span>
      </div>
    </div>
  );
}

function formatClockTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFullDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getDurationSeconds(startIso, endIso) {
  if (!startIso || !endIso) return 0;
  return Math.max(0, Math.floor((new Date(endIso) - new Date(startIso)) / 1000));
}

function formatSecondsCompact(sec) {
  if (!sec || sec <= 0) return '< 1m';
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${rem}s`;
  return `${rem}s`;
}

function AttendanceRing({ percentage = 0, label = 'Attended', tone = 'emerald' }) {
  const clamped = Math.max(0, Math.min(100, Number(percentage) || 0));
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clamped / 100) * circumference;
  const strokeColor =
    tone === 'amber' ? '#fbbf24' : tone === 'blue' ? '#60a5fa' : '#34d399';

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 96 96" aria-hidden="true">
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="8"
        />
        <circle
          cx="48"
          cy="48"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-xl font-black text-white tabular-nums leading-none">{clamped}%</span>
        <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-blue-200/80">{label}</span>
      </div>
    </div>
  );
}

function LiveSessionSummaryView({
  sessionId,
  session: initialSession,
  isHost,
  currentUser,
  chatMessages = [],
  onBack
}) {
  const [summarySession, setSummarySession] = useState(initialSession);
  const [refreshing, setRefreshing] = useState(false);
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'ATTENDED' | 'UNATTENDED' | 'REMOVED'
  const [searchQuery, setSearchQuery] = useState('');

  // Re-fetch finalized session data from backend so endedAt and participant leftAt timestamps are accurate
  useEffect(() => {
    setSummarySession(initialSession);
  }, [initialSession]);

  useEffect(() => {
    if (!sessionId) return undefined;
    let active = true;
    const fetchLatest = async () => {
      setRefreshing(true);
      try {
        const token = localStorage.getItem('token');
        const res = await fetch(`/api/live-sessions/${sessionId}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok) {
          const data = await res.json();
          if (active && data?.session) {
            setSummarySession(data.session);
          }
        }
      } catch {
        // Keep existing session state
      } finally {
        if (active) setRefreshing(false);
      }
    };
    fetchLatest();
    return () => {
      active = false;
    };
  }, [sessionId]);

  const session = summarySession || initialSession;
  const mentorship = session?.mentorship || null;
  const participants = session?.participants || [];
  const sessionTotalSec = getDurationSeconds(session?.startedAt, session?.endedAt);

  const enrichedParticipants = useMemo(() => {
    return participants.map((p) => {
      const attended = Boolean(p.joinedAt) && p.status !== 'REMOVED';
      const endRef = p.leftAt || session?.endedAt || null;
      const staySec = p.joinedAt && endRef ? getDurationSeconds(p.joinedAt, endRef) : 0;
      const attendancePct =
        sessionTotalSec > 0 && staySec > 0
          ? Math.min(100, Math.round((staySec / sessionTotalSec) * 100))
          : attended
          ? 100
          : 0;
      return {
        ...p,
        attended,
        staySec,
        attendancePct
      };
    });
  }, [participants, session?.endedAt, sessionTotalSec]);

  // Student personal participation record (never exposes other attendees)
  const myRecord = useMemo(() => {
    const raw =
      session?.myParticipation ||
      enrichedParticipants.find((p) => p.scholarId === currentUser?.id) ||
      enrichedParticipants[0] ||
      null;
    if (!raw) return null;
    const attended = Boolean(raw.joinedAt) && raw.status !== 'REMOVED';
    const endRef = raw.leftAt || session?.endedAt || null;
    const staySec = raw.joinedAt && endRef ? getDurationSeconds(raw.joinedAt, endRef) : 0;
    const attendancePct =
      sessionTotalSec > 0 && staySec > 0
        ? Math.min(100, Math.round((staySec / sessionTotalSec) * 100))
        : attended
        ? 100
        : 0;
    return { ...raw, attended, staySec, attendancePct };
  }, [session?.myParticipation, session?.endedAt, enrichedParticipants, currentUser?.id, sessionTotalSec]);

  const attendedList = enrichedParticipants.filter((p) => p.attended);
  const removedList = enrichedParticipants.filter((p) => p.status === 'REMOVED');
  const unattendedList = enrichedParticipants.filter((p) => !p.attended && p.status !== 'REMOVED');
  const eligibleCount = Math.max(participants.length - removedList.length, 0);
  const attendanceRate = eligibleCount > 0 ? Math.round((attendedList.length / eligibleCount) * 100) : 0;
  const avgStaySec = attendedList.length
    ? Math.round(attendedList.reduce((sum, p) => sum + p.staySec, 0) / attendedList.length)
    : 0;

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedParticipants
      .filter((p) => {
        if (statusFilter === 'ATTENDED' && !p.attended) return false;
        if (statusFilter === 'UNATTENDED' && (p.attended || p.status === 'REMOVED')) return false;
        if (statusFilter === 'REMOVED' && p.status !== 'REMOVED') return false;
        if (!q) return true;
        return (
          (p.name || '').toLowerCase().includes(q) ||
          (p.email || '').toLowerCase().includes(q) ||
          (p.university || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.attended) - Number(a.attended) || (a.name || '').localeCompare(b.name || ''));
  }, [enrichedParticipants, searchQuery, statusFilter]);

  const referenceMaterials = useMemo(
    () => (mentorship?.materials || []).filter((m) => m.category !== 'assignment_brief'),
    [mentorship?.materials]
  );

  const fetchMaterialBlob = async (material) => {
    const token = localStorage.getItem('token');
    const res = await fetch(
      `/api/program/mentorship-sessions/materials/${material.id}/download?format=base64`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: 'no-store'
      }
    );
    if (!res.ok) {
      throw new Error('Could not load material file.');
    }
    const payload = await res.json();
    if (!payload?.data) {
      throw new Error('Material file was empty.');
    }
    const binary = atob(payload.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: payload.contentType || 'application/octet-stream' });
  };

  const handleReadMaterial = async (material) => {
    try {
      const blob = await fetchMaterialBlob(material);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      // Ignore silently
    }
  };

  const handleDownloadMaterial = async (material) => {
    try {
      const blob = await fetchMaterialBlob(material);
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = material.fileName || 'material';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch {
      // Ignore download failure silently
    }
  };

  const handleExportCsv = () => {
    const headers = ['Scholar Name', 'Email', 'University', 'Status', 'Joined At', 'Left At', 'Time in Class'];
    const rows = enrichedParticipants.map((p) => [
      p.name || '',
      p.email || '',
      p.university || '',
      p.status === 'REMOVED' ? 'Removed' : p.attended ? 'Attended' : 'Unattended',
      p.joinedAt ? new Date(p.joinedAt).toISOString() : '',
      p.leftAt ? new Date(p.leftAt).toISOString() : '',
      p.attended ? formatSecondsCompact(p.staySec) : '0s'
    ]);
    const escapeCell = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [headers, ...rows].map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const safeTitle = (session?.title || 'live-session').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    link.download = `${safeTitle}-attendance-summary.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // STUDENT / SCHOLAR PERSONAL CLASS SUMMARY (Privacy-first: NO attendee list)
  // =========================================================================
  if (!isHost) {
    const studentAttended = Boolean(myRecord?.attended);
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-100 via-[#f4f6fa] to-slate-100 dark:from-[#081120] dark:via-[#0b1628] dark:to-[#081120] text-slate-900 dark:text-slate-100">
        {/* Top Action Bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0e1b30]/90 backdrop-blur-md print:hidden">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-yellow-400/70 bg-white p-1.5 shadow-sm">
                <img src="/rise-logo.png" alt="Rise Her" className="h-full w-full object-contain logo-sharp" />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
                  Rise Her · My Class Summary
                </p>
                <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                  {session?.title || (currentUser?.role === 'mentor' ? 'Online Mentorship Class' : 'Online Course Class')}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-300 transition"
              >
                <Printer size={14} />
                <span>Print Summary</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2 text-xs font-black text-white dark:text-blue-950 shadow-sm transition"
              >
                <ArrowLeft size={14} />
                <span>{currentUser?.role === 'mentor' ? 'Back to Mentorship' : 'Back to Courses'}</span>
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-5xl space-y-6 px-4 py-7 sm:px-6 sm:py-10 lg:px-8">
          {/* Student Hero Banner with Personal Attendance Ring */}
          <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1a365f] via-[#13294b] to-[#0a1830] p-6 sm:p-9 text-white shadow-2xl border border-white/10">
            <div className="h-1 w-full absolute top-0 left-0 bg-gradient-to-r from-[#f74f22] via-[#fdc306] to-emerald-400" />
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-yellow-400/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />

            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-black uppercase tracking-widest ${
                      studentAttended
                        ? 'border-emerald-400/40 bg-emerald-500/20 text-emerald-200'
                        : 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    {studentAttended ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />}
                    {studentAttended ? 'You Attended This Class' : 'You Did Not Join Live'}
                  </span>
                  {mentorship?.programName && (
                    <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold text-blue-100">
                      {mentorship.programName}
                    </span>
                  )}
                  {refreshing && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-200/80">
                      <LoaderCircle size={11} className="animate-spin" /> Syncing…
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
                  {session?.title || (currentUser?.role === 'mentor' ? 'Online Mentorship Session' : 'Online Course Session')}
                </h1>

                <p className="text-sm text-blue-100/85 leading-relaxed">
                  {mentorship?.goal || session?.topic || 'Thank you for being part of the Rise Her learning community.'}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-blue-100/90">
                  <span className="inline-flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-yellow-400 text-[10px] font-black text-blue-950">
                      {session?.hostInitials || session?.hostName?.slice(0, 2).toUpperCase() || 'H'}
                    </span>
                    <span className="font-bold">Facilitator: {session?.hostName || 'Instructor'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-blue-200/85">
                    <Clock size={13} />
                    <span>Duration: {formatDuration(session?.startedAt, session?.endedAt)}</span>
                  </span>
                </div>
              </div>

              {/* Personal Attendance Status Card */}
              <div className="flex items-center gap-5 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md shrink-0">
                <AttendanceRing
                  percentage={studentAttended ? myRecord.attendancePct : 0}
                  label={studentAttended ? 'Present' : 'Missed'}
                  tone={studentAttended ? 'emerald' : 'amber'}
                />
                <div className="space-y-1.5 text-xs">
                  <p className="text-[10px] font-black uppercase tracking-wider text-blue-200/80">
                    My Participation
                  </p>
                  <p className="text-base font-black text-white">
                    {studentAttended ? 'Attendance Verified' : 'Unattended'}
                  </p>
                  {studentAttended ? (
                    <div className="space-y-0.5 text-[11px] text-blue-100/90">
                      <p>Joined: <span className="font-bold">{formatClockTime(myRecord.joinedAt)}</span></p>
                      <p>Left: <span className="font-bold">{formatClockTime(myRecord.leftAt || session?.endedAt)}</span></p>
                      <p>Time in class: <span className="font-bold text-yellow-300">{formatSecondsCompact(myRecord.staySec)}</span></p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-amber-100/90 max-w-[170px] leading-snug">
                      Review the class overview, materials, and assignments below to stay caught up.
                    </p>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 3 Clean Student Stat Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-[#1a365f] dark:border-t-yellow-400">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Class Duration</span>
                <Clock size={16} className="text-blue-900 dark:text-yellow-400" />
              </div>
              <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {formatDuration(session?.startedAt, session?.endedAt)}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatClockTime(session?.startedAt)} – {formatClockTime(session?.endedAt)}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-emerald-500">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">My Attendance</span>
                {studentAttended ? (
                  <UserCheck size={16} className="text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <AlertCircle size={16} className="text-amber-500" />
                )}
              </div>
              <p className={`mt-2.5 text-2xl font-black ${studentAttended ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                {studentAttended ? 'Attended' : 'Not Attended'}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {studentAttended
                  ? `Stayed ${formatSecondsCompact(myRecord.staySec)} · Synced automatically`
                  : 'Marked absent for this live session'}
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-indigo-500">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Class Resources</span>
                <BookOpen size={16} className="text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {referenceMaterials.length}
                <span className="text-sm font-bold text-slate-400"> file{referenceMaterials.length === 1 ? '' : 's'}</span>
              </p>
              <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                {mentorship?.hasAssignment ? 'Includes follow-up assignment' : 'Reference notes & materials'}
              </p>
            </div>
          </section>

          {/* Student Main Content Grid */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns: Class Summary, Reference Materials & Assignment */}
            <div className="lg:col-span-2 space-y-6">
              {/* Class Overview & Notes */}
              <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-6 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/70 text-blue-900 dark:text-yellow-400">
                    <Sparkles size={17} />
                  </span>
                  <div>
                    <h2 className="text-base font-black text-slate-900 dark:text-white">Class Summary &amp; Objectives</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">What was covered in this session</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800 p-4 space-y-2.5">
                  <p className="text-xs font-black uppercase tracking-wider text-slate-400">Learning Goal</p>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                    {mentorship?.goal || session?.topic || 'Session objectives are available in your Mentorship workspace.'}
                  </p>
                  {mentorship?.notes && (
                    <div className="border-t border-slate-200/70 dark:border-slate-800 pt-3 mt-3">
                      <p className="text-xs font-black uppercase tracking-wider text-slate-400 mb-1">Facilitator Notes</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {mentorship.notes}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Reference Materials */}
              <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-6 shadow-sm space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
                      <Paperclip size={17} />
                    </span>
                    <div>
                      <h2 className="text-base font-black text-slate-900 dark:text-white">Reference Materials</h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">Download slides, readings, and lesson handouts</p>
                    </div>
                  </div>
                </div>

                {referenceMaterials.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-400">
                    No files were attached to this class yet. Check back in Mentorship if your facilitator uploads follow-up slides.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {referenceMaterials.map((mat) => (
                      <div
                        key={mat.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 p-3.5"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText size={16} className="text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate">{mat.fileName}</p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleReadMaterial(mat)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-blue-300 shrink-0 transition"
                          >
                            <Eye size={13} /> Read
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadMaterial(mat)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-[11px] font-bold text-blue-900 dark:text-yellow-400 hover:border-blue-300 shrink-0 transition"
                          >
                            <Download size={13} /> Download
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Linked Assignment Card (if present) */}
              {mentorship?.hasAssignment && (
                <div className="rounded-3xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-br from-amber-50/80 via-white to-orange-50/50 dark:from-amber-950/30 dark:via-[#12223a] dark:to-slate-900 p-6 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-800 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-amber-800 dark:text-amber-300">
                      <FileText size={12} /> Follow-Up Assignment
                    </span>
                    {mentorship.assignmentDueDate && (
                      <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                        Due: {formatFullDateTime(mentorship.assignmentDueDate)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {mentorship.assignmentTitle || 'Session Assignment'}
                  </h3>
                  {mentorship.assignmentInstructions && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {mentorship.assignmentInstructions}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={onBack}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2 text-xs font-black text-white dark:text-blue-950 transition"
                  >
                    <span>Open Mentorship to Submit</span>
                  </button>
                </div>
              )}
            </div>

            {/* Right Column: Personal Timeline & Next Steps */}
            <div className="space-y-6">
              <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-6 shadow-sm space-y-4">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">My Session Timeline</h3>
                <ol className="space-y-4 border-l-2 border-slate-100 dark:border-slate-800 pl-4 text-xs">
                  <li className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-blue-500 ring-4 ring-white dark:ring-[#12223a]" />
                    <p className="font-bold text-slate-800 dark:text-white">Class Started</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFullDateTime(session?.startedAt)}</p>
                  </li>
                  <li className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-[#12223a] ${
                        studentAttended ? 'bg-emerald-500' : 'bg-amber-400'
                      }`}
                    />
                    <p className="font-bold text-slate-800 dark:text-white">
                      {studentAttended ? 'You Joined Live' : 'Did Not Join Live'}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {studentAttended
                        ? `${formatClockTime(myRecord.joinedAt)} – ${formatClockTime(myRecord.leftAt || session?.endedAt)}`
                        : 'No live attendance recorded'}
                    </p>
                  </li>
                  <li className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-slate-400 ring-4 ring-white dark:ring-[#12223a]" />
                    <p className="font-bold text-slate-800 dark:text-white">Class Ended</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFullDateTime(session?.endedAt)}</p>
                  </li>
                </ol>
              </div>

              {chatMessages.length > 0 && (
                <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-6 shadow-sm space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                      Live Chat Recap ({chatMessages.length})
                    </h3>
                    <MessageSquare size={14} className="text-slate-400" />
                  </div>
                  <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                    {chatMessages.slice(-8).map((msg) => (
                      <div key={msg.id} className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2 text-[10px]">
                          <span className="font-black text-blue-900 dark:text-yellow-400 truncate">{msg.senderName}</span>
                          <span className="text-slate-400 shrink-0">{formatClockTime(msg.timestamp)}</span>
                        </div>
                        <p className="mt-1 text-slate-700 dark:text-slate-200 break-words">{msg.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-3xl border border-blue-200/70 dark:border-blue-900/60 bg-gradient-to-br from-blue-50 to-indigo-50/70 dark:from-blue-950/50 dark:to-indigo-950/40 p-6 space-y-3 print:hidden">
                <div className="flex items-center gap-2 text-blue-900 dark:text-yellow-400">
                  <Calendar size={16} />
                  <h3 className="text-xs font-black uppercase tracking-wider">Continue Learning</h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Open your Mentorship workspace to review materials, view feedback, and submit any follow-up assignment.
                </p>
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2.5 text-xs font-black text-white dark:text-blue-950 shadow-sm transition"
                >
                  <ArrowLeft size={14} />
                  <span>Go to Mentorship</span>
                </button>
              </div>
            </div>
          </section>
        </main>
      </div>
    );
  }

  // =========================================================================
  // HOST / TEACHER / ADMIN EXECUTIVE CLASS & ATTENDANCE SUMMARY
  // =========================================================================
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 via-[#f4f6fa] to-slate-100 dark:from-[#081120] dark:via-[#0b1628] dark:to-[#081120] text-slate-900 dark:text-slate-100">
      {/* Top Action Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/90 dark:bg-[#0e1b30]/90 backdrop-blur-md print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-yellow-400/70 bg-white p-1.5 shadow-sm">
              <img src="/rise-logo.png" alt="Rise Her" className="h-full w-full object-contain logo-sharp" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-black uppercase tracking-[0.16em] text-slate-400">
                Rise Her · Facilitator Live Report
              </p>
              <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                {session?.title || 'Live Classroom Summary'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {participants.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-300 hover:text-blue-900 dark:hover:text-yellow-400 transition"
              >
                <Download size={14} />
                <span>Export CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-300 hover:text-blue-900 dark:hover:text-yellow-400 transition"
            >
              <Printer size={14} />
              <span>Print Report</span>
            </button>
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2 text-xs font-black text-white dark:text-blue-950 shadow-sm transition"
            >
              <ArrowLeft size={14} />
              <span>Back to Mentorship</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Executive Report Container */}
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-6 sm:py-9 lg:px-8">
        {/* Executive Hero Banner with Circular Attendance Ring */}
        <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1a365f] via-[#13294b] to-[#0a1830] p-6 sm:p-9 text-white shadow-2xl border border-white/10">
          <div className="h-1 w-full absolute top-0 left-0 bg-gradient-to-r from-[#f74f22] via-[#fdc306] to-emerald-400" />
          <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-yellow-400/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 left-1/3 h-56 w-56 rounded-full bg-emerald-400/10 blur-3xl" />

          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-3.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-emerald-200">
                  <CheckCircle2 size={12} /> Session Completed
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                  <Video size={11} /> {session?.type === 'ONE_ON_ONE' ? '1-on-1 Live Session' : 'Group Live Classroom'}
                </span>
                {mentorship?.programName && (
                  <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold text-blue-100">
                    {mentorship.programName}
                  </span>
                )}
                {session?.cohortName && (
                  <span className="inline-flex items-center rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1 text-[10px] font-bold text-yellow-200">
                    {session.cohortName}
                  </span>
                )}
                {refreshing && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-blue-200/80">
                    <LoaderCircle size={11} className="animate-spin" /> Syncing final log…
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black tracking-tight text-white">
                {session?.title || 'Live Classroom'}
              </h1>

              {(mentorship?.goal || session?.topic) && (
                <p className="text-sm text-blue-100/85 leading-relaxed">
                  {mentorship?.goal || session?.topic}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-blue-100/90">
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-yellow-400 text-[10px] font-black text-blue-950 overflow-hidden">
                    {session?.hostAvatarUrl ? (
                      <img src={session.hostAvatarUrl} alt={session.hostName} className="h-full w-full object-cover" />
                    ) : (
                      session?.hostInitials || session?.hostName?.slice(0, 2).toUpperCase() || 'H'
                    )}
                  </span>
                  <span className="font-bold">{session?.hostName || 'Instructor'}</span>
                </span>
                <span className="text-blue-200/80">
                  {formatFullDateTime(session?.startedAt)} → {formatClockTime(session?.endedAt)}
                </span>
              </div>
            </div>

            {/* Executive Attendance Ring Widget */}
            <div className="flex items-center gap-5 rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md shrink-0">
              <AttendanceRing percentage={attendanceRate} label="Attended" tone="emerald" />
              <div className="space-y-1.5 text-xs">
                <p className="text-[10px] font-black uppercase tracking-wider text-blue-200/80">
                  Class Turnout
                </p>
                <p className="text-lg font-black text-white tabular-nums">
                  {attendedList.length} / {eligibleCount} Scholars
                </p>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" /> {attendedList.length} Attended
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-200 font-bold">
                    <span className="h-2 w-2 rounded-full bg-amber-300" /> {unattendedList.length} Unattended
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Executive KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-[#1a365f] dark:border-t-yellow-400">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Duration</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400">
                <Clock size={16} />
              </span>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
              {formatDuration(session?.startedAt, session?.endedAt)}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {formatClockTime(session?.startedAt)} – {formatClockTime(session?.endedAt)}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-emerald-500">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Attended</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                <UserCheck size={16} />
              </span>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {attendedList.length}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {attendanceRate}% of invited scholars
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-amber-500">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Unattended</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                <UserMinus size={16} />
              </span>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
              {unattendedList.length}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {removedList.length ? `${removedList.length} removed from room` : 'Did not join live session'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 shadow-sm border-t-4 border-t-indigo-500">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Avg. Time Attended</span>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                <Timer size={16} />
              </span>
            </div>
            <p className="mt-3 text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tabular-nums">
              {attendedList.length ? formatSecondsCompact(avgStaySec) : '—'}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              {chatMessages.length > 0 ? `${chatMessages.length} chat message${chatMessages.length === 1 ? '' : 's'}` : 'Synced to Mentorship'}
            </p>
          </div>
        </section>

        {/* Detailed Two-Column Content */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left 2 Columns: Full Attendance & Participation Roster */}
          <div className="lg:col-span-2 rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] shadow-sm overflow-hidden flex flex-col">
            <div className="border-b border-slate-100 dark:border-slate-800 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Attendance &amp; Participation Roster
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Complete breakdown of attended and unattended scholars with live join &amp; departure logs.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 dark:bg-slate-800 px-3 py-1 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <Users size={13} /> {participants.length} Invited
                </span>
              </div>

              {/* Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-1">
                  {[
                    { id: 'ALL', label: `All (${participants.length})` },
                    { id: 'ATTENDED', label: `Attended (${attendedList.length})` },
                    { id: 'UNATTENDED', label: `Unattended (${unattendedList.length})` },
                    ...(removedList.length > 0 ? [{ id: 'REMOVED', label: `Removed (${removedList.length})` }] : [])
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                        statusFilter === tab.id
                          ? 'bg-[#1a365f] text-white dark:bg-yellow-400 dark:text-blue-950 shadow-sm'
                          : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="relative sm:w-56">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search scholar..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              {filteredParticipants.length === 0 ? (
                <div className="py-12 px-6 text-center">
                  <UserMinus size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="mt-2 text-sm font-bold text-slate-600 dark:text-slate-300">
                    No scholars match this filter
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    Try switching the attendance tab or clearing the search box.
                  </p>
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      <th className="px-5 py-3.5">Scholar</th>
                      <th className="px-4 py-3.5">Joined</th>
                      <th className="px-4 py-3.5">Left</th>
                      <th className="px-4 py-3.5">Time in Class</th>
                      <th className="px-5 py-3.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredParticipants.map((p) => (
                      <tr
                        key={p.id || p.scholarId}
                        className="hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-blue-950 text-[11px] font-black text-blue-900 dark:text-yellow-400 overflow-hidden">
                              {p.avatarUrl ? (
                                <img src={p.avatarUrl} alt={p.name} className="h-full w-full object-cover" />
                              ) : (
                                p.initials || p.name?.slice(0, 2).toUpperCase() || 'S'
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{p.name}</p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {p.university || p.email || 'Rise Her Scholar'}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatClockTime(p.joinedAt)}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                          {formatClockTime(p.leftAt || (p.attended ? session?.endedAt : null))}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          {p.attended ? (
                            <div className="space-y-1 min-w-[90px]">
                              <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                                {formatSecondsCompact(p.staySec)}
                              </span>
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                                <div
                                  className="h-full rounded-full bg-blue-600 dark:bg-yellow-400"
                                  style={{ width: `${p.attendancePct}%` }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                              p.status === 'REMOVED'
                                ? 'bg-red-50 text-red-700 border border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-900'
                                : p.attended
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900'
                                : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                            }`}
                          >
                            {p.status === 'REMOVED' ? 'Removed' : p.attended ? 'Attended' : 'Unattended'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Right Column: Insights, Timeline & Next Steps */}
          <div className="space-y-6">
            {/* Visual Attendance Breakdown */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                  Attendance Distribution
                </h3>
                <BarChart3 size={14} className="text-slate-400" />
              </div>
              <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 flex">
                {participants.length > 0 && (
                  <>
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${(attendedList.length / participants.length) * 100}%` }}
                    />
                    <div
                      className="h-full bg-amber-400 dark:bg-amber-500/80 transition-all"
                      style={{ width: `${(unattendedList.length / participants.length) * 100}%` }}
                    />
                    {removedList.length > 0 && (
                      <div
                        className="h-full bg-red-500 transition-all"
                        style={{ width: `${(removedList.length / participants.length) * 100}%` }}
                      />
                    )}
                  </>
                )}
              </div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" /> Attended
                  </span>
                  <span className="font-black text-slate-900 dark:text-white tabular-nums">
                    {attendedList.length} ({participants.length ? Math.round((attendedList.length / participants.length) * 100) : 0}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" /> Unattended
                  </span>
                  <span className="font-black text-slate-900 dark:text-white tabular-nums">
                    {unattendedList.length} ({participants.length ? Math.round((unattendedList.length / participants.length) * 100) : 0}%)
                  </span>
                </div>
                {removedList.length > 0 && (
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 font-semibold text-slate-600 dark:text-slate-300">
                      <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Removed
                    </span>
                    <span className="font-black text-slate-900 dark:text-white tabular-nums">
                      {removedList.length}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Session Timeline */}
            <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 sm:p-6 shadow-sm space-y-4">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Session Timeline
              </h3>
              <ol className="space-y-3.5 border-l-2 border-slate-100 dark:border-slate-800 pl-4 text-xs">
                {session?.scheduledAt && (
                  <li className="relative">
                    <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-blue-500 ring-4 ring-white dark:ring-[#12223a]" />
                    <p className="font-bold text-slate-800 dark:text-white">Scheduled Time</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFullDateTime(session.scheduledAt)}</p>
                  </li>
                )}
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-4 ring-white dark:ring-[#12223a]" />
                  <p className="font-bold text-slate-800 dark:text-white">Live Class Started</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFullDateTime(session?.startedAt)}</p>
                </li>
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-amber-500 ring-4 ring-white dark:ring-[#12223a]" />
                  <p className="font-bold text-slate-800 dark:text-white">Live Class Ended</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{formatFullDateTime(session?.endedAt)}</p>
                </li>
                <li className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-indigo-500 ring-4 ring-white dark:ring-[#12223a]" />
                  <p className="font-bold text-slate-800 dark:text-white">Attendance Synced</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Recorded in Mentorship attendance automatically.
                  </p>
                </li>
              </ol>
            </div>

            {/* In-Session Chat Highlights (if available) */}
            {chatMessages.length > 0 && (
              <div className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#12223a] p-5 sm:p-6 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider text-slate-400">
                    Session Chat ({chatMessages.length})
                  </h3>
                  <MessageSquare size={14} className="text-slate-400" />
                </div>
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                  {chatMessages.slice(-8).map((msg) => (
                    <div key={msg.id} className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-black text-blue-900 dark:text-yellow-400 truncate">{msg.senderName}</span>
                        <span className="text-slate-400 shrink-0">{formatClockTime(msg.timestamp)}</span>
                      </div>
                      <p className="mt-1 text-slate-700 dark:text-slate-200 break-words">{msg.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Next Steps Callout */}
            <div className="rounded-3xl border border-blue-200/70 dark:border-blue-900/60 bg-gradient-to-br from-blue-50 to-indigo-50/70 dark:from-blue-950/50 dark:to-indigo-950/40 p-5 sm:p-6 space-y-3 print:hidden">
              <div className="flex items-center gap-2 text-blue-900 dark:text-yellow-400">
                <Calendar size={16} />
                <h3 className="text-xs font-black uppercase tracking-wider">Next Steps</h3>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                Return to {currentUser?.role === 'mentor' ? 'Mentorship' : 'Courses'} to upload follow-up notes, review scholar assignments, or update manual attendance remarks.
              </p>
              <button
                type="button"
                onClick={onBack}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2.5 text-xs font-black text-white dark:text-blue-950 shadow-sm transition"
              >
                <ArrowLeft size={14} />
                <span>{currentUser?.role === 'mentor' ? 'Return to Mentorship Workspace' : 'Return to Courses Workspace'}</span>
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

export default function LiveClassroomView({ sessionId, currentUser, onExit }) {
  const {
    session,
    isHost,
    isLoading,
    error,
    mediaWarning,
    setMediaWarning,
    isEnded,
    isKicked,
    transport,
    broadcastMode,
    hlsPlaybackUrl,
    canPublish,
    sfuConfigured,
    localStream,
    screenStream,
    isAudioMuted,
    isVideoOff,
    isScreenSharing,
    isHandRaised,
    peers,
    chatMessages,
    reactions,
    toggleAudio,
    toggleVideo,
    toggleScreenShare,
    updateBroadcastMode,
    setStageSpeaker,
    sendChatMessage,
    sendReaction,
    toggleHand,
    kickParticipant,
    endSession,
    leaveSession
  } = useLiveSession(sessionId, currentUser);

  const [activeDrawer, setActiveDrawer] = useState(null); // null | 'chat' | 'participants'
  const [showReactions, setShowReactions] = useState(false);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [showBroadcastModal, setShowBroadcastModal] = useState(false);
  const [draftMode, setDraftMode] = useState('INTERACTIVE');
  const [draftHlsUrl, setDraftHlsUrl] = useState('');
  const [savingBroadcast, setSavingBroadcast] = useState(false);
  const [broadcastErr, setBroadcastErr] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [unreadChat, setUnreadChat] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const containerRef = useRef(null);
  const prevChatCountRef = useRef(0);

  // Track elapsed timer
  useEffect(() => {
    if (!session?.startedAt || isEnded) return undefined;
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - new Date(session.startedAt).getTime()) / 1000)));
    };
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [session?.startedAt, isEnded]);

  // Track unread chat messages when drawer is closed
  useEffect(() => {
    if (chatMessages.length > prevChatCountRef.current) {
      if (activeDrawer !== 'chat') {
        setUnreadChat((c) => c + (chatMessages.length - prevChatCountRef.current));
      }
      prevChatCountRef.current = chatMessages.length;
    }
  }, [chatMessages.length, activeDrawer]);

  useEffect(() => {
    if (activeDrawer === 'chat') setUnreadChat(0);
  }, [activeDrawer]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      containerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const formatTimer = (sec) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
  };

  // Sort remote peers so raised hands appear first
  const sortedPeers = useMemo(
    () => [...peers].sort((a, b) => Number(Boolean(b.isHandRaised)) - Number(Boolean(a.isHandRaised))),
    [peers]
  );

  const activeRemotePresenter = useMemo(
    () => sortedPeers.find((p) => p.isScreenSharing) || null,
    [sortedPeers]
  );

  const isPresentationMode = Boolean(isScreenSharing || activeRemotePresenter);
  const totalParticipants = 1 + peers.length;
  const raisedHandsCount = (isHandRaised ? 1 : 0) + peers.filter((p) => p.isHandRaised).length;
  const isWebinarOrHls = broadcastMode === 'WEBINAR' || broadcastMode === 'HLS';
  const stagePeers = useMemo(
    () => (isWebinarOrHls ? sortedPeers.filter((p) => p.isHost || p.onStage) : sortedPeers),
    [isWebinarOrHls, sortedPeers]
  );
  const audienceCount = isWebinarOrHls
    ? sortedPeers.filter((p) => !p.isHost && !p.onStage).length + (canPublish ? 0 : 1)
    : 0;
  const visibleStageTiles = stagePeers.length + (canPublish ? 1 : 0);
  const transportBadgeLabel =
    transport === 'HLS'
      ? 'HLS Broadcast'
      : transport === 'LIVEKIT_SFU'
        ? (broadcastMode === 'WEBINAR' ? 'SFU · Webinar' : broadcastMode === 'HLS' ? 'SFU · HLS Stage' : 'SFU · LiveKit')
        : broadcastMode === 'WEBINAR'
          ? 'Webinar · Star'
          : broadcastMode === 'HLS'
            ? 'HLS · Stage'
            : 'P2P Adaptive';

  // --- 4-Stage Guards ---
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#0b1628] text-white flex flex-col items-center justify-center gap-3 p-6">
        <LoaderCircle size={32} className="animate-spin text-yellow-400" />
        <p className="text-sm font-bold text-slate-300">Connecting to Rise Her Live Classroom…</p>
      </div>
    );
  }

  if (isKicked) {
    return (
      <div className="min-h-screen bg-[#0b1628] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-red-500/30 bg-[#12223a] p-8 text-center space-y-4 shadow-2xl">
          <ShieldAlert size={40} className="mx-auto text-red-400" />
          <h1 className="text-xl font-black">Removed From Classroom</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            You were removed from this live classroom session by the host.
          </p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-xs font-black uppercase text-blue-950"
          >
            <ArrowLeft size={14} /> Return to Portal
          </button>
        </div>
      </div>
    );
  }

  if (isEnded) {
    return (
      <LiveSessionSummaryView
        sessionId={sessionId}
        session={session}
        isHost={isHost}
        currentUser={currentUser}
        chatMessages={chatMessages}
        onBack={onExit}
      />
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0b1628] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-[#12223a] p-8 text-center space-y-4 shadow-2xl">
          <AlertTriangle size={36} className="mx-auto text-amber-400" />
          <h1 className="text-xl font-black">Unable to Join Classroom</h1>
          <p className="text-xs text-slate-300">{error}</p>
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 px-5 py-2.5 text-xs font-black uppercase text-blue-950"
          >
            <ArrowLeft size={14} /> {currentUser?.role === 'mentor' ? 'Back to Mentorship' : 'Back to Courses'}
          </button>
        </div>
      </div>
    );
  }

  // Adaptive Group Grid classes (uses visibleStageTiles so Webinar audiences don't flood the grid)
  const groupGridClass =
    visibleStageTiles <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : visibleStageTiles === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : visibleStageTiles <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : visibleStageTiles <= 6
      ? 'grid-cols-2 lg:grid-cols-3'
      : 'grid-cols-2 lg:grid-cols-4';

  const handleSendChat = (e) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    sendChatMessage(chatInput);
    setChatInput('');
  };

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col bg-[#081222] text-white overflow-hidden select-none"
    >
      {/* Floating Emoji Reactions Layer */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden">
        {reactions.map((item) => (
          <div
            key={item.id}
            style={{ left: `${item.left}%` }}
            className="live-float-reaction absolute bottom-24 flex flex-col items-center"
          >
            <span className="text-4xl drop-shadow-lg">{item.reaction}</span>
            <span className="mt-1 rounded-full bg-slate-950/70 px-2 py-0.5 text-[10px] font-bold text-white">
              {item.senderName}
            </span>
          </div>
        ))}
      </div>

      {/* Top Classroom Bar */}
      <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0d1c33]/95 px-4 py-2.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/10 p-1">
            <img src="/rise-logo.png" alt="Rise Her" className="h-full w-full object-contain" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-red-500/20 border border-red-500/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-red-300">
                <span className="h-1.5 w-1.5 rounded-full bg-red-400 animate-ping" />
                Live
              </span>
              <h1 className="truncate text-sm font-black">{session?.title || 'Live Classroom'}</h1>
            </div>
            {session?.topic && (
              <p className="hidden sm:block truncate text-[11px] text-slate-400">{session.topic}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`hidden md:inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-black ${
              transport === 'LIVEKIT_SFU'
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                : transport === 'HLS'
                  ? 'bg-rose-500/15 border-rose-400/35 text-rose-300'
                  : 'bg-white/5 border-white/10 text-slate-300'
            }`}
          >
            <Radio size={11} />
            {transportBadgeLabel}
          </span>
          {isHost && (
            <button
              type="button"
              onClick={() => {
                setDraftMode(broadcastMode);
                setDraftHlsUrl(hlsPlaybackUrl || '');
                setBroadcastErr('');
                setShowBroadcastModal(true);
              }}
              title="Switch Classroom / Webinar / HLS Broadcast mode"
              className="inline-flex items-center gap-1.5 rounded-xl bg-yellow-400/15 hover:bg-yellow-400/25 border border-yellow-400/35 px-2.5 py-1 text-[11px] font-black text-yellow-300 transition"
            >
              <Tv size={12} />
              <span className="hidden sm:inline">Mode</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/10 px-2.5 py-1 text-xs font-bold text-slate-200 tabular-nums">
            <Clock size={12} className="text-yellow-400" />
            {formatTimer(elapsedSec)}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-white/5 border border-white/10 px-2.5 py-1 text-xs font-bold text-slate-200">
            <Users size={12} className="text-emerald-400" />
            {totalParticipants}
          </span>
          <button
            type="button"
            onClick={toggleFullscreen}
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 p-2 text-slate-200 transition"
          >
            {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
          </button>
        </div>
      </header>

      {/* Media Warning Banner */}
      {mediaWarning && (
        <div className="flex items-center justify-between gap-2 bg-amber-500/15 border-b border-amber-400/30 px-4 py-2 text-xs text-amber-200 shrink-0">
          <span className="inline-flex items-center gap-2">
            <AlertTriangle size={14} className="shrink-0" />
            <span>{mediaWarning}</span>
          </span>
          <button type="button" onClick={() => setMediaWarning('')} className="p-1 hover:text-white">
            <X size={13} />
          </button>
        </div>
      )}

      {/* Main Stage + Optional Side Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div className="flex-1 min-w-0 p-3 sm:p-4 overflow-hidden flex flex-col">
          {transport === 'HLS' ? (
            /* Layout 0: Ultra-Scale HLS Broadcast Player (500–1,000+ viewers) */
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <div className="flex-1 min-h-0">
                <HlsBroadcastPlayer
                  src={hlsPlaybackUrl}
                  title={session?.title || 'Live Broadcast'}
                  hostName={session?.hostName || ''}
                />
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-[11px] text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-bold">
                  <Radio size={12} className="text-rose-400" />
                  Watching HLS Broadcast · {totalParticipants} in room
                </span>
                <span className="text-slate-400 hidden sm:inline">
                  Raise your hand if you want the host to invite you on stage.
                </span>
              </div>
            </div>
          ) : isPresentationMode ? (
            /* Layout 1: Screen-Share Presentation Stage */
            <div className="flex-1 flex flex-col lg:flex-row gap-3 min-h-0">
              <div className="flex-1 min-h-0">
                {isScreenSharing ? (
                  <LocalVideoTile
                    stream={screenStream}
                    currentUser={currentUser}
                    isAudioMuted={isAudioMuted}
                    isVideoOff={false}
                    isScreenSharing={true}
                    isHandRaised={isHandRaised}
                    isHost={isHost}
                    contain={true}
                  />
                ) : (
                  <RemoteVideoTile peer={activeRemotePresenter} contain={true} />
                )}
              </div>

              {/* Strip / Sidebar of Participants */}
              <div className="flex lg:flex-col gap-2.5 overflow-x-auto lg:overflow-y-auto lg:w-64 shrink-0 h-32 lg:h-full">
                {!isScreenSharing && (
                  <div className="w-44 lg:w-full h-full lg:h-36 shrink-0">
                    <LocalVideoTile
                      stream={localStream}
                      currentUser={currentUser}
                      isAudioMuted={isAudioMuted}
                      isVideoOff={isVideoOff}
                      isScreenSharing={false}
                      isHandRaised={isHandRaised}
                      isHost={isHost}
                      compact={true}
                    />
                  </div>
                )}
                {sortedPeers
                  .filter((p) => p.socketId !== activeRemotePresenter?.socketId)
                  .map((peer) => (
                    <div key={peer.socketId} className="w-44 lg:w-full h-full lg:h-36 shrink-0">
                      <RemoteVideoTile peer={peer} compact={true} />
                    </div>
                  ))}
              </div>
            </div>
          ) : session?.type === 'ONE_ON_ONE' && sortedPeers.length === 1 ? (
            /* Layout 2: 1-on-1 Mode (Mobile PiP, Desktop 2-Column Split) */
            <div className="relative flex-1 min-h-0 md:grid md:grid-cols-2 md:gap-4">
              <div className="h-full w-full">
                <RemoteVideoTile peer={sortedPeers[0]} />
              </div>
              <div className="absolute bottom-3 right-3 h-36 w-28 z-20 shadow-2xl md:static md:h-full md:w-full md:shadow-none">
                <LocalVideoTile
                  stream={localStream}
                  currentUser={currentUser}
                  isAudioMuted={isAudioMuted}
                  isVideoOff={isVideoOff}
                  isScreenSharing={false}
                  isHandRaised={isHandRaised}
                  isHost={isHost}
                  compact={true}
                />
              </div>
            </div>
          ) : (
            /* Layout 3: Adaptive Group Grid (Stage speakers only in Webinar/HLS mode) */
            <div className="flex-1 min-h-0 flex flex-col gap-2">
              <div className={`grid flex-1 min-h-0 gap-3 auto-rows-fr ${groupGridClass}`}>
                {stagePeers.map((peer) => (
                  <RemoteVideoTile key={peer.socketId} peer={peer} />
                ))}
                {canPublish && (
                  <LocalVideoTile
                    stream={localStream}
                    currentUser={currentUser}
                    isAudioMuted={isAudioMuted}
                    isVideoOff={isVideoOff}
                    isScreenSharing={false}
                    isHandRaised={isHandRaised}
                    isHost={isHost}
                  />
                )}
                {!canPublish && stagePeers.length === 0 && (
                  <div className="h-full w-full rounded-2xl border border-white/10 bg-[#13233b] flex flex-col items-center justify-center gap-2 p-6 text-center">
                    <Radio size={32} className="text-yellow-400" />
                    <p className="text-sm font-black text-white">Waiting for host to join the stage…</p>
                    <p className="text-xs text-slate-400">You are connected to the webinar audience.</p>
                  </div>
                )}
              </div>
              {isWebinarOrHls && (
                <div className="flex items-center justify-between gap-2 rounded-xl bg-white/5 border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 shrink-0">
                  <span className="font-bold">
                    {broadcastMode === 'HLS' ? 'HLS Broadcast Stage' : 'Webinar Stage'} · {visibleStageTiles} on stage · {audienceCount} audience
                  </span>
                  {!canPublish && (
                    <span className="text-yellow-300 font-bold">Audience mode · Raise hand to speak</span>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Drawer: Chat or Participants */}
        {activeDrawer && (
          <aside className="fixed inset-y-0 right-0 z-30 w-80 max-w-[90vw] lg:static flex flex-col border-l border-white/10 bg-[#0d1c33] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-yellow-400">
                {activeDrawer === 'chat' ? 'Classroom Chat' : `Participants (${totalParticipants})`}
              </h2>
              <button
                type="button"
                onClick={() => setActiveDrawer(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {activeDrawer === 'chat' ? (
              <>
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 select-text">
                  {chatMessages.length === 0 ? (
                    <p className="text-center text-xs text-slate-400 py-8">
                      Messages are live for this session only. Say hello!
                    </p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className={`rounded-2xl p-3 text-xs ${
                          msg.isSelf
                            ? 'ml-6 bg-blue-900/90 text-white'
                            : 'mr-6 bg-white/10 text-slate-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-black text-[11px] text-yellow-300">
                            {msg.senderName}
                            {msg.isHost ? ' · Host' : ''}
                          </span>
                          <span className="text-[9px] text-slate-400">
                            {new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        <p className="whitespace-pre-wrap break-words leading-relaxed">{msg.message}</p>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="border-t border-white/10 p-3 flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Type a message..."
                    className="flex-1 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs text-white placeholder:text-slate-400 outline-none focus:border-yellow-400"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-yellow-400 hover:bg-yellow-300 p-2 text-blue-950 transition"
                    aria-label="Send message"
                  >
                    <Send size={15} />
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {/* Self row */}
                <div className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">
                      {currentUser?.name} (You)
                    </p>
                    <p className="text-[10px] text-slate-400">{isHost ? 'Host' : 'Scholar'}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {isHandRaised && <Hand size={13} className="text-yellow-400" />}
                    {isAudioMuted ? <MicOff size={13} className="text-red-400" /> : <Mic size={13} className="text-emerald-400" />}
                  </div>
                </div>

                {/* Remote peers */}
                {sortedPeers.map((peer) => (
                  <div
                    key={peer.socketId}
                    className="flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{peer.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {peer.isHost
                          ? 'Host'
                          : isWebinarOrHls
                            ? (peer.onStage ? 'On Stage · Speaker' : 'Audience')
                            : 'Scholar'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {isHost && !peer.isHost && isWebinarOrHls && (
                        <button
                          type="button"
                          onClick={() => setStageSpeaker(peer.userId, !peer.onStage)}
                          title={peer.onStage ? 'Move back to audience' : 'Invite to stage to speak'}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                            peer.onStage
                              ? 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                              : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                          }`}
                        >
                          {peer.onStage ? (
                            <><ArrowDownCircle size={12} /> Off Stage</>
                          ) : (
                            <><ArrowUpCircle size={12} /> Stage</>
                          )}
                        </button>
                      )}
                      {peer.isHandRaised && (
                        isHost ? (
                          <button
                            type="button"
                            onClick={() => toggleHand(peer.userId, false)}
                            title="Lower scholar's hand"
                            className="rounded-lg bg-yellow-400/20 px-2 py-1 text-[10px] font-bold text-yellow-300 hover:bg-yellow-400/30"
                          >
                            Lower Hand
                          </button>
                        ) : (
                          <Hand size={13} className="text-yellow-400" />
                        )
                      )}
                      {peer.isAudioMuted ? (
                        <MicOff size={13} className="text-red-400" />
                      ) : (
                        <Mic size={13} className="text-emerald-400" />
                      )}
                      {isHost && !peer.isHost && (
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Remove ${peer.name} from this live classroom?`)) {
                              kickParticipant(peer.userId);
                            }
                          }}
                          title="Remove from classroom"
                          className="rounded-lg p-1 text-red-400 hover:bg-red-500/20 transition"
                        >
                          <UserX size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Interactive Controls Dock */}
      <footer className="relative border-t border-white/10 bg-[#0d1c33]/95 px-3 py-3 shrink-0">
        {/* Emoji Reaction Picker Popover */}
        {showReactions && (
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 flex items-center gap-1 rounded-2xl border border-white/15 bg-[#122645] p-2 shadow-2xl">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  sendReaction(emoji);
                  setShowReactions(false);
                }}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-xl hover:bg-white/15 hover:scale-110 transition"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-2 sm:gap-3">
          {canPublish ? (
            <>
              <button
                type="button"
                onClick={toggleAudio}
                title={isAudioMuted ? 'Unmute microphone' : 'Mute microphone'}
                className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
                  isAudioMuted
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {isAudioMuted ? <MicOff size={19} /> : <Mic size={19} />}
              </button>

              <button
                type="button"
                onClick={toggleVideo}
                title={isVideoOff ? 'Turn camera on' : 'Turn camera off'}
                className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
                  isVideoOff
                    ? 'bg-red-500 text-white hover:bg-red-600'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {isVideoOff ? <VideoOff size={19} /> : <Video size={19} />}
              </button>

              <button
                type="button"
                onClick={toggleScreenShare}
                title={isScreenSharing ? 'Stop sharing screen' : 'Share screen'}
                className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
                  isScreenSharing
                    ? 'bg-emerald-500 text-white hover:bg-emerald-600'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {isScreenSharing ? <MonitorOff size={19} /> : <MonitorUp size={19} />}
              </button>
            </>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-2xl bg-white/5 border border-white/10 px-3 py-2.5 text-[11px] font-bold text-slate-300">
              <Radio size={13} className="text-yellow-400" />
              Audience View
            </span>
          )}

          <button
            type="button"
            onClick={() => toggleHand()}
            title={isHandRaised ? 'Lower hand' : 'Raise hand'}
            className={`relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
              isHandRaised
                ? 'bg-yellow-400 text-blue-950'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Hand size={19} />
            {raisedHandsCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#f74f22] px-1 text-[9px] font-black text-white">
                {raisedHandsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowReactions((v) => !v)}
            title="Send reaction"
            className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
              showReactions
                ? 'bg-yellow-400 text-blue-950'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Smile size={19} />
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'participants' ? null : 'participants'))}
            title="Participants"
            className={`relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
              activeDrawer === 'participants'
                ? 'bg-blue-700 text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Users size={19} />
            <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-white/20 px-1 text-[9px] font-black text-white">
              {totalParticipants}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveDrawer((d) => (d === 'chat' ? null : 'chat'))}
            title="Live chat"
            className={`relative flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-2xl transition ${
              activeDrawer === 'chat'
                ? 'bg-blue-700 text-white'
                : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <MessageSquare size={19} />
            {unreadChat > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500 px-1 text-[9px] font-black text-white">
                {unreadChat}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowLeaveModal(true)}
            title={isHost ? 'Leave or end class' : 'Leave class'}
            className="inline-flex h-11 sm:h-12 items-center gap-2 rounded-2xl bg-red-600 hover:bg-red-700 px-4 text-xs font-black uppercase tracking-wider text-white shadow-lg transition"
          >
            <PhoneOff size={17} />
            <span className="hidden sm:inline">{isHost ? 'Leave / End' : 'Leave'}</span>
          </button>
        </div>
      </footer>

      {/* Host Broadcast Mode Modal (SFU Interactive / Webinar Stage / HLS Broadcast) */}
      {showBroadcastModal && isHost && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
          onClick={() => setShowBroadcastModal(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-white/15 bg-[#12223a] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black text-white flex items-center gap-2">
                <Radio size={17} className="text-yellow-400" />
                Classroom &amp; Broadcast Mode
              </h3>
              <button
                type="button"
                onClick={() => setShowBroadcastModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-[11px] text-slate-300">
              Media engine:{' '}
              <strong className={sfuConfigured ? 'text-emerald-300' : 'text-yellow-300'}>
                {sfuConfigured ? 'LiveKit SFU Active (50–500+ scale)' : 'Adaptive P2P Fallback (set LIVEKIT_* env for 150+ SFU)'}
              </strong>
            </div>

            <div className="space-y-2">
              {[
                {
                  id: 'INTERACTIVE',
                  title: 'Interactive Classroom',
                  desc: sfuConfigured
                    ? 'All participants can share mic & camera via LiveKit SFU (50–150+ users).'
                    : 'All participants can share mic & camera with adaptive bitrate.'
                },
                {
                  id: 'WEBINAR',
                  title: 'Webinar Stage Mode',
                  desc: 'Only Host & invited Stage speakers publish video/audio. Audience watches, chats & raises hands (150–500+ users).'
                },
                {
                  id: 'HLS',
                  title: 'Ultra-Scale HLS Broadcast',
                  desc: 'Audience watches via HLS (.m3u8) CDN stream with live chat & stage promotion (500–1,000+ viewers).'
                }
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDraftMode(opt.id)}
                  className={`w-full text-left rounded-2xl border p-3 transition ${
                    draftMode === opt.id
                      ? 'border-yellow-400 bg-yellow-400/10'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <p className="text-xs font-black text-white">{opt.title}</p>
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">{opt.desc}</p>
                </button>
              ))}
            </div>

            {draftMode === 'HLS' && (
              <div className="space-y-1.5">
                <label className="text-[11px] font-bold text-slate-300 block">
                  HLS Playback URL (.m3u8)
                </label>
                <input
                  type="url"
                  value={draftHlsUrl}
                  onChange={(e) => setDraftHlsUrl(e.target.value)}
                  placeholder="https://stream.example.com/live/index.m3u8"
                  className="w-full rounded-xl border border-white/15 bg-slate-950/60 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none focus:border-yellow-400"
                />
                <p className="text-[10.5px] text-slate-400">
                  Leave empty to fall back to Webinar Stage until an HLS stream URL is attached.
                </p>
              </div>
            )}

            {broadcastErr && (
              <p className="text-xs font-bold text-rose-400">{broadcastErr}</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowBroadcastModal(false)}
                className="rounded-xl px-4 py-2 text-xs font-bold text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={savingBroadcast}
                onClick={async () => {
                  setSavingBroadcast(true);
                  setBroadcastErr('');
                  const result = await updateBroadcastMode({
                    broadcastMode: draftMode,
                    hlsPlaybackUrl: draftMode === 'HLS' ? draftHlsUrl.trim() : null
                  });
                  setSavingBroadcast(false);
                  if (!result?.ok) {
                    setBroadcastErr(result?.error || 'Could not update broadcast mode.');
                  } else {
                    setShowBroadcastModal(false);
                  }
                }}
                className="rounded-xl bg-yellow-400 hover:bg-yellow-300 px-4 py-2 text-xs font-black text-blue-950 disabled:opacity-50"
              >
                {savingBroadcast ? 'Applying…' : 'Apply Mode'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Leave / End Session Confirmation Modal */}
      {showLeaveModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#12223a] p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-black text-white">
              {isHost ? 'Leave or End Classroom?' : 'Leave Live Classroom?'}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              {isHost
                ? 'You can end this session for all scholars and generate the attendance summary, or leave while keeping the room open.'
                : 'You can rejoin anytime while this live classroom is still running.'}
            </p>
            <div className="flex flex-col gap-2 pt-2">
              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLeaveModal(false);
                    endSession();
                  }}
                  className="w-full rounded-xl bg-red-600 hover:bg-red-700 py-2.5 text-xs font-black uppercase tracking-wider text-white transition"
                >
                  End Class For Everyone
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowLeaveModal(false);
                  leaveSession();
                  onExit();
                }}
                className="w-full rounded-xl bg-white/10 hover:bg-white/20 py-2.5 text-xs font-bold text-white transition"
              >
                {isHost ? 'Leave Room (Keep Running)' : 'Leave Classroom'}
              </button>
              <button
                type="button"
                onClick={() => setShowLeaveModal(false)}
                className="w-full rounded-xl py-2 text-xs font-bold text-slate-400 hover:text-white transition"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
