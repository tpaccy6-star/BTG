import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Bus,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  GraduationCap,
  HeartHandshake,
  Home,
  Laptop,
  Layers,
  LoaderCircle,
  MapPin,
  Megaphone,
  MessageCircle,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  Video,
  Wallet
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getSocketClient } from '../utils/socketClient';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function StatusPill({ value }) {
  const normalized = String(value || 'Active').toLowerCase();
  const tone =
    ['reviewed', 'confirmed', 'disbursed', 'resolved', 'viewed', 'completed', 'excelling', 'graded'].includes(normalized)
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : ['cancelled', 'needs attention', 'rejected'].includes(normalized)
      ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
      : ['pending', 'follow-up', 'in review', 'submitted'].includes(normalized)
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
      : 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-300';

  return (
    <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${tone}`}>
      {value || 'Active'}
    </span>
  );
}

function formatSessionDate(value) {
  if (!value) return 'Schedule TBA';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return String(value);
  return parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function TeacherDashboard({ currentUser, setCurrentView, onJoinLiveSession }) {
  const [cohortList, setCohortList] = useState([]);
  const [dashboard, setDashboard] = useState(null);
  const [mentorshipSessions, setMentorshipSessions] = useState([]);
  const [schoolReports, setSchoolReports] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  const [cohortQuery, setCohortQuery] = useState('');
  const [cohortStatusFilter, setCohortStatusFilter] = useState('All');
  const [mentorshipTab, setMentorshipTab] = useState('upcoming'); // 'upcoming' | 'recent' | 'reviews'

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };

      const [cohortsRes, dashRes, sessionsRes, reportsRes, noticesRes] = await Promise.all([
        fetch('/api/cohorts', { headers }).catch(() => null),
        fetch('/api/program/dashboard', { headers }).catch(() => null),
        fetch('/api/program/mentorship-sessions', { headers }).catch(() => null),
        fetch('/api/collaborator-reports', { headers }).catch(() => null),
        fetch('/api/announcements', { headers }).catch(() => null)
      ]);

      if (cohortsRes?.ok) {
        const data = await cohortsRes.json();
        setCohortList(Array.isArray(data) ? data : []);
      } else if (!cohortsRes || cohortsRes.status >= 500) {
        setError('Unable to load live cohorts right now.');
      }

      if (dashRes?.ok) {
        setDashboard(await dashRes.json());
      }

      if (sessionsRes?.ok) {
        const sData = await sessionsRes.json();
        setMentorshipSessions(Array.isArray(sData) ? sData : []);
      }

      if (reportsRes?.ok) {
        const rData = await reportsRes.json();
        setSchoolReports(Array.isArray(rData) ? rData : []);
      }

      if (noticesRes?.ok) {
        const nData = await noticesRes.json();
        setAnnouncements(Array.isArray(nData) ? nData : []);
      }
    } catch (err) {
      console.error('Error loading Teacher Global Hub:', err);
      setError(err.message || 'Unable to fetch Global Hub data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [currentUser?.id, loadAll]);

  useRealtimeRefresh(
    ['cohorts', 'program:dashboard', 'mentorship-sessions', 'live-sessions', 'collaborator-reports', 'announcements', 'financial-assistance'],
    () => loadAll({ silent: true })
  );

  // Real-time live classroom status updates
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    const socket = getSocketClient();
    const refreshLive = () => {
      fetch('/api/program/mentorship-sessions', {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((list) => {
          if (Array.isArray(list)) setMentorshipSessions(list);
        })
        .catch(() => {});
    };
    socket.on('live:session-started', refreshLive);
    socket.on('live:session-ended', refreshLive);
    socket.on('live:session-status-changed', refreshLive);
    return () => {
      socket.off('live:session-started', refreshLive);
      socket.off('live:session-ended', refreshLive);
      socket.off('live:session-status-changed', refreshLive);
    };
  }, []);

  const navigate = (view, hash) => {
    setCurrentView(view);
    window.location.hash = hash || `#/${view}`;
  };

  const openCohort = (cohortId) => {
    sessionStorage.setItem('teacherSelectedCohortId', String(cohortId));
    navigate('cohorts', '#/cohorts');
  };

  const joinLiveRoom = (liveSessionId) => {
    if (!liveSessionId) return;
    if (onJoinLiveSession) {
      onJoinLiveSession(liveSessionId);
    } else {
      window.location.hash = `#/live/${liveSessionId}`;
    }
  };

  const stats = dashboard?.stats || {};
  const financial = dashboard?.financial || {};
  const activities = dashboard?.activities || [];

  const liveClasses = useMemo(
    () =>
      mentorshipSessions.filter(
        (s) => s.delivery_mode === 'online' && s.live_room_status === 'LIVE' && s.live_session_id
      ),
    [mentorshipSessions]
  );

  const upcomingSessions = useMemo(() => {
    const now = Date.now();
    return mentorshipSessions
      .filter((s) => {
        if (s.live_room_status === 'LIVE') return true;
        if (['Completed', 'Cancelled'].includes(s.status)) return false;
        if (!s.scheduled_at) return true;
        const ts = new Date(s.scheduled_at).valueOf();
        return Number.isNaN(ts) || ts >= now - 6 * 60 * 60 * 1000;
      })
      .sort((a, b) => {
        if (a.live_room_status === 'LIVE' && b.live_room_status !== 'LIVE') return -1;
        if (b.live_room_status === 'LIVE' && a.live_room_status !== 'LIVE') return 1;
        return new Date(a.scheduled_at || a.created_at) - new Date(b.scheduled_at || b.created_at);
      });
  }, [mentorshipSessions]);

  const pendingSubmissions = useMemo(() => {
    const queue = [];
    mentorshipSessions.forEach((session) => {
      (session.submissions || []).forEach((sub) => {
        const status = String(sub.status || '').toLowerCase();
        const isReviewed = Boolean(sub.reviewed_at) || status === 'reviewed' || status === 'graded';
        if (!isReviewed) {
          queue.push({
            ...sub,
            session_id: session.id,
            session_title: session.title,
            assignment_title: session.assignment_title || session.title,
            program_name: session.program_name
          });
        }
      });
    });
    return queue.sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0));
  }, [mentorshipSessions]);

  const totalSubmissionsCount = useMemo(
    () => mentorshipSessions.reduce((sum, s) => sum + (s.submission_count || s.submissions?.length || 0), 0),
    [mentorshipSessions]
  );

  const totalScholarsFromCohorts = useMemo(
    () => cohortList.reduce((sum, c) => sum + (Number(c.scholars) || 0), 0),
    [cohortList]
  );

  const totalScholars = stats.beneficiaries_count ?? totalScholarsFromCohorts;
  const totalDisbursed = financial.total_all || 0;
  const pendingRequests = stats.pending_support_requests_count ?? 0;

  const partnerSchoolsCount = useMemo(() => {
    const set = new Set();
    schoolReports.forEach((r) => {
      if (r.school_name) set.add(r.school_name.trim().toLowerCase());
    });
    return set.size;
  }, [schoolReports]);

  const unreviewedReportsCount = useMemo(
    () => schoolReports.filter((r) => String(r.status || '').toLowerCase() !== 'reviewed').length,
    [schoolReports]
  );

  const filteredCohorts = useMemo(() => {
    const q = cohortQuery.trim().toLowerCase();
    return cohortList.filter((c) => {
      const statusVal = c.status || 'Active';
      if (cohortStatusFilter !== 'All' && statusVal !== cohortStatusFilter) return false;
      if (!q) return true;
      return [c.name, c.university, statusVal, `c${c.id}`]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q));
    });
  }, [cohortList, cohortQuery, cohortStatusFilter]);

  const supportBreakdown = [
    { label: 'Transport', value: financial.transport || 0, icon: Bus },
    { label: 'Accommodation', value: financial.accommodation || 0, icon: Home },
    { label: 'Stipend', value: financial.stipend || 0, icon: Wallet },
    { label: 'Computer', value: financial.computer || 0, icon: Laptop },
    { label: 'Special & Other', value: financial.special || 0, icon: Sparkles }
  ];

  const workspaceTiles = [
    { label: 'Courses', icon: Video, view: 'courses', hash: '#/courses' },
    { label: 'Cohorts', icon: Layers, view: 'cohorts', hash: '#/cohorts' },
    { label: 'Allowance', icon: Wallet, view: 'assistance', hash: '#/assistance' },
    { label: 'School Reports', icon: Building2, view: 'school-reports', hash: '#/school-reports' },
    { label: 'Broadcasts', icon: Megaphone, view: 'announcements', hash: '#/announcements' },
    { label: 'Messages', icon: MessageCircle, view: 'chat', hash: '#/chat' }
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="space-y-6"
    >
      {/* Teacher Global Hub Hero */}
      <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#0f2447] via-[#1a365f] to-[#0a162e] p-6 sm:p-8 text-white shadow-lg border border-blue-900/40">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-yellow-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-[#f74f22]/15 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-yellow-300">
              <GraduationCap size={12} />
              <span>Teacher Global Hub</span>
              <span className="opacity-50">•</span>
              <span className="text-blue-100">Academic &amp; Courses Oversight</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Welcome, {currentUser?.name || 'Teacher'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/80 max-w-2xl font-medium leading-relaxed">
              {loading
                ? 'Syncing live cohorts, courses, your personal allowance, and partner school reports…'
                : `Monitoring ${totalScholars} scholar${totalScholars === 1 ? '' : 's'} across ${cohortList.length} cohort${cohortList.length === 1 ? '' : 's'} · ${upcomingSessions.length} upcoming course${upcomingSessions.length === 1 ? '' : 's'}${pendingSubmissions.length > 0 ? ` · ${pendingSubmissions.length} submission${pendingSubmissions.length === 1 ? '' : 's'} awaiting feedback` : ''}.`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('courses', '#/courses')}
              className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-sm transition"
            >
              <Video size={14} /> Plan Courses
            </button>
            <button
              type="button"
              onClick={() => navigate('announcements', '#/announcements')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm transition"
            >
              <Megaphone size={14} /> Global Broadcast
            </button>
            <button
              type="button"
              onClick={() => loadAll({ silent: true })}
              disabled={refreshing || loading}
              aria-label="Refresh Global Hub data"
              title="Refresh live data"
              className="inline-flex items-center justify-center rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 p-2.5 text-white backdrop-blur-sm transition disabled:opacity-50"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* Live Online Classroom Monitor Banner */}
      {liveClasses.length > 0 && (
        <div className="rounded-2xl border-2 border-emerald-400/70 dark:border-emerald-700 bg-gradient-to-r from-emerald-50 via-white to-indigo-50 dark:from-emerald-950/50 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
            <Radio size={14} />
            <span>Live Online Classroom In Progress ({liveClasses.length})</span>
          </div>
          <div className="space-y-2">
            {liveClasses.map((live) => (
              <div
                key={live.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white/95 dark:bg-slate-900/90 p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900 dark:text-white truncate">{live.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {live.program_name} · Host: {live.mentor_name}
                    {live.live_active_scholars?.length ? ` · ${live.live_active_scholars.length} scholar(s) live` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => joinLiveRoom(live.live_session_id)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-sm shrink-0 transition"
                >
                  <Video size={14} /> Join Live Room
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Clickable Global Hub KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => navigate('cohorts', '#/cohorts')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Scholars</span>
            <GraduationCap size={14} className="text-blue-900 dark:text-yellow-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : totalScholars}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {cohortList.length} active cohort{cohortList.length === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('courses', '#/courses')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Courses</span>
            <Video size={14} className="text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : mentorshipSessions.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {liveClasses.length > 0 ? `${liveClasses.length} live now` : `${upcomingSessions.length} upcoming`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setMentorshipTab('reviews');
            navigate('courses', '#/courses');
          }}
          className={`text-left p-4 rounded-[20px] border shadow-sm transition ${
            pendingSubmissions.length > 0
              ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 hover:border-amber-400'
              : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Reviews
            </span>
            <ClipboardCheck
              size={14}
              className={pendingSubmissions.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}
            />
          </div>
          <p
            className={`mt-2 text-xl sm:text-2xl font-black tabular-nums ${
              pendingSubmissions.length > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'
            }`}
          >
            {loading ? '—' : pendingSubmissions.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {pendingSubmissions.length > 0
              ? `Pending · ${totalSubmissionsCount} total`
              : `${totalSubmissionsCount} submission${totalSubmissionsCount === 1 ? '' : 's'}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('assistance', '#/assistance')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">My Allowance</span>
            <Wallet size={14} className="text-blue-900 dark:text-yellow-400" />
          </div>
          <p className="mt-2 text-base sm:text-lg font-black text-blue-900 dark:text-yellow-400 tabular-nums truncate">
            {loading ? '—' : `${totalDisbursed.toLocaleString()} RWF`}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {financial.record_count || 0} disbursement{(financial.record_count || 0) === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('assistance', '#/assistance')}
          className={`text-left p-4 rounded-[20px] border shadow-sm transition ${
            pendingRequests > 0
              ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 hover:border-amber-400'
              : 'bg-white dark:bg-slate-900 border-slate-100 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Support Reqs
            </span>
            <HeartHandshake size={14} className={pendingRequests > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'} />
          </div>
          <p
            className={`mt-2 text-xl sm:text-2xl font-black tabular-nums ${
              pendingRequests > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'
            }`}
          >
            {loading ? '—' : pendingRequests}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            Pending · {stats.support_requests_count ?? 0} total
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('school-reports', '#/school-reports')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-teal-400 dark:hover:border-teal-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">School Reports</span>
            <Building2 size={14} className="text-teal-600 dark:text-teal-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : schoolReports.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {unreviewedReportsCount > 0
              ? `${unreviewedReportsCount} to review`
              : `${partnerSchoolsCount} partner school${partnerSchoolsCount === 1 ? '' : 's'}`}
          </p>
        </button>
      </div>

      {/* Main Operations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Cohort Directory & Lifecycle */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Cohort Oversight Directory
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Select any cohort to inspect enrolled scholars, academic performance, and cohort progress.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('cohorts', '#/cohorts')}
                className="rise-link-pill group self-start sm:self-auto"
              >
                <span>All Cohorts</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {cohortList.length > 0 && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={cohortQuery}
                    onChange={(e) => setCohortQuery(e.target.value)}
                    placeholder="Filter cohorts by name, code, or university..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 pl-9 pr-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {['All', 'Active', 'Excelling', 'Needs Attention'].map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setCohortStatusFilter(status)}
                      className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                        cohortStatusFilter === status
                          ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="flex items-center justify-between gap-3 p-3.5 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 rounded-xl border border-red-200/70 dark:border-red-900/40 text-xs font-semibold">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => loadAll()}
                  className="shrink-0 rounded-lg bg-red-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-red-700 transition"
                >
                  Retry
                </button>
              </div>
            )}

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-5 animate-pulse space-y-3"
                  >
                    <div className="flex justify-between items-start">
                      <div className="w-10 h-10 rounded-xl bg-slate-200/70 dark:bg-slate-800" />
                      <div className="w-16 h-5 rounded-full bg-slate-200/70 dark:bg-slate-800" />
                    </div>
                    <div className="h-4 w-36 bg-slate-200/70 dark:bg-slate-800 rounded" />
                    <div className="h-3 w-24 bg-slate-200/70 dark:bg-slate-800 rounded" />
                    <div className="h-2 w-full bg-slate-200/70 dark:bg-slate-800 rounded-full" />
                  </div>
                ))}
              </div>
            ) : cohortList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 font-medium rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                No active cohorts currently registered in the system.
              </div>
            ) : filteredCohorts.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 font-medium rounded-2xl border border-dashed border-slate-200 dark:border-slate-800">
                No cohorts match your filter.{' '}
                <button
                  type="button"
                  onClick={() => {
                    setCohortQuery('');
                    setCohortStatusFilter('All');
                  }}
                  className="font-bold text-blue-900 dark:text-yellow-400 hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCohorts.map((c) => {
                  const progressPct = Math.max(0, Math.min(100, Number(c.progress) || 0));
                  const attendancePct = c.attendance != null ? Math.max(0, Math.min(100, Number(c.attendance))) : null;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openCohort(c.id)}
                      className="rise-card-interactive text-left bg-slate-50/70 dark:bg-slate-950/40 p-5 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-blue-300 dark:hover:border-slate-700 transition-all group"
                    >
                      <div className="flex justify-between items-start gap-2 mb-3">
                        <div className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 flex items-center justify-center font-black text-blue-900 dark:text-yellow-400 border border-slate-200/70 dark:border-slate-700 text-xs tabular-nums shadow-sm">
                          C{c.id}
                        </div>
                        <StatusPill value={c.status || 'Active'} />
                      </div>

                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate group-hover:text-blue-900 dark:group-hover:text-yellow-400 transition-colors">
                        {c.name}
                      </h3>
                      {c.university && (
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">
                          {c.university}
                        </p>
                      )}

                      <div className="mt-3 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users size={12} className="text-blue-900 dark:text-yellow-400" />
                          {c.scholars ?? 0} Scholar{(c.scholars ?? 0) === 1 ? '' : 's'}
                        </span>
                        <span>
                          {attendancePct != null ? `${attendancePct}% attend.` : `${progressPct}% progress`}
                        </span>
                      </div>

                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1a365f] to-[#fdc306] transition-all duration-500"
                          style={{ width: `${progressPct}%` }}
                        />
                      </div>

                      <div className="flex items-center justify-between mt-3.5 pt-3 border-t border-slate-200/70 dark:border-slate-800 text-[11px] font-bold text-blue-900 dark:text-yellow-400">
                        <span>View members &amp; analysis</span>
                        <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Courses Schedule & Submissions Queue */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Courses &amp; Feedback Queue
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Track upcoming online &amp; face-to-face courses, attendance, and scholar assignment submissions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('courses', '#/courses')}
                className="rise-link-pill group"
              >
                <span>Open Courses</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-100 dark:border-slate-800 pb-3">
              {[
                { id: 'upcoming', label: 'Upcoming & Live', count: upcomingSessions.length },
                { id: 'recent', label: 'All Courses', count: mentorshipSessions.length },
                { id: 'reviews', label: 'Needs Feedback', count: pendingSubmissions.length }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMentorshipTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    mentorshipTab === tab.id
                      ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                      mentorshipTab === tab.id
                        ? 'bg-white/20 text-white dark:bg-slate-950/20 dark:text-slate-950'
                        : tab.id === 'reviews' && tab.count > 0
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                        : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <LoaderCircle size={16} className="animate-spin" /> Loading courses schedule…
              </div>
            ) : mentorshipTab === 'reviews' ? (
              pendingSubmissions.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-1.5 py-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  <CheckCircle2 size={20} className="text-emerald-500" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">All scholar submissions reviewed</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    New assignment submissions will appear here for quick feedback.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pendingSubmissions.slice(0, 5).map((sub) => (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => navigate('courses', '#/courses')}
                      className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-85 transition"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                          {sub.scholar_name} · <span className="font-bold text-blue-900 dark:text-yellow-400">{sub.assignment_title}</span>
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {sub.program_name}
                          {sub.file_name ? ` · File: ${sub.file_name}` : ''}
                          {sub.submitted_at ? ` · Submitted ${new Date(sub.submitted_at).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                      <StatusPill value="Pending" />
                    </button>
                  ))}
                </div>
              )
            ) : (mentorshipTab === 'upcoming' ? upcomingSessions : mentorshipSessions).length === 0 ? (
              <div className="py-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 space-y-2">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  {mentorshipTab === 'upcoming'
                    ? 'No upcoming courses scheduled.'
                    : 'No courses recorded yet.'}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('courses', '#/courses')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 px-3.5 py-2 text-xs font-bold text-white transition"
                >
                  <Calendar size={13} /> Schedule a Course
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(mentorshipTab === 'upcoming' ? upcomingSessions : mentorshipSessions).slice(0, 5).map((session) => {
                  const isLive = session.delivery_mode === 'online' && session.live_room_status === 'LIVE' && session.live_session_id;
                  const att = session.attendance_summary || {};
                  return (
                    <div
                      key={session.id}
                      className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-black uppercase ${
                              session.delivery_mode === 'online'
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300'
                                : 'bg-orange-50 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300'
                            }`}
                          >
                            {session.delivery_mode === 'online' ? <Video size={10} /> : <MapPin size={10} />}
                            {session.delivery_mode === 'online' ? 'Online' : 'In-Person'}
                          </span>
                          {isLive && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[10px] font-black uppercase text-white">
                              <span className="h-1.5 w-1.5 rounded-full bg-white animate-ping" />
                              LIVE
                            </span>
                          )}
                          <span className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {session.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock size={11} /> {formatSessionDate(session.scheduled_at)}
                          </span>
                          {session.venue && <span>· {session.venue}</span>}
                          <span>· {session.scholar_count ?? 0} scholars</span>
                          {att.marked > 0 && (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              · {att.present}/{att.total_scholars || att.marked} present
                            </span>
                          )}
                          {session.has_assignment && (
                            <span>· {session.submission_count || 0} submissions</span>
                          )}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {isLive ? (
                          <button
                            type="button"
                            onClick={() => joinLiveRoom(session.live_session_id)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-[11px] font-black text-white transition"
                          >
                            <Video size={12} /> Join Live
                          </button>
                        ) : (
                          <>
                            <StatusPill value={session.status} />
                            <button
                              type="button"
                              onClick={() => navigate('courses', '#/courses')}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition"
                            >
                              Manage <ArrowRight size={11} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Partner School Meeting Reports */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Partner School Meeting Reports
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Field updates submitted by school collaborators across partner institutions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('school-reports', '#/school-reports')}
                className="rise-link-pill group"
              >
                <span>All Reports</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <LoaderCircle size={15} className="animate-spin" /> Loading school reports…
              </div>
            ) : schoolReports.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                No partner school meeting reports submitted yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {schoolReports.slice(0, 4).map((rep) => (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => navigate('school-reports', '#/school-reports')}
                    className="w-full py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-left hover:opacity-85 transition"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 dark:bg-teal-950/40 px-2 py-0.5 text-[10px] font-black text-teal-700 dark:text-teal-300">
                          <Building2 size={10} /> {rep.school_name}
                        </span>
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                          {rep.meeting_title}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {rep.collaborator_name} · {rep.meeting_date} · {rep.attendees_count ?? 0} attendees
                      </p>
                    </div>
                    <StatusPill value={rep.status} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Teacher Workspace Quick Controls */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Teacher Toolbox
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quick Access</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {workspaceTiles.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => navigate(tile.view, tile.hash)}
                  className="rise-card-interactive flex flex-col items-center justify-center p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-[#f74f22]/50 dark:hover:border-yellow-400 transition-all group"
                >
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center mb-1.5 shadow-sm">
                    <tile.icon size={16} className="text-blue-900 dark:text-yellow-400 group-hover:scale-105 transition-transform" />
                  </span>
                  <span className="font-bold text-[10px] text-slate-700 dark:text-slate-300 group-hover:text-blue-900 dark:group-hover:text-white uppercase tracking-wider text-center leading-tight">
                    {tile.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Allowance Snapshot */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  My Allowance Overview
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Your personal allowance disbursements by category.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('assistance', '#/assistance')}
                className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline shrink-0"
              >
                Open →
              </button>
            </div>

            <div className="space-y-2.5">
              {supportBreakdown.map((item) => {
                const Icon = item.icon;
                const pct = totalDisbursed > 0 ? Math.round((item.value / totalDisbursed) * 100) : 0;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate('assistance', '#/assistance')}
                    className="w-full text-left space-y-1 group"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200 group-hover:text-blue-900 dark:group-hover:text-yellow-400 truncate">
                        <Icon size={12} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                        {item.label}
                      </span>
                      <span className="font-black text-slate-800 dark:text-slate-100 tabular-nums shrink-0">
                        {loading ? '—' : `${item.value.toLocaleString()} RWF`}
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#1a365f] to-[#fdc306] transition-all duration-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Broadcasts */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Recent Broadcasts
              </h2>
              <button
                type="button"
                onClick={() => navigate('announcements', '#/announcements')}
                className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
              >
                New →
              </button>
            </div>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
                <LoaderCircle size={14} className="animate-spin" /> Loading broadcasts…
              </div>
            ) : announcements.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No announcements published yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.slice(0, 3).map((notice) => (
                  <button
                    key={notice.id}
                    type="button"
                    onClick={() => navigate('announcements', '#/announcements')}
                    className="w-full py-2.5 first:pt-0 last:pb-0 text-left hover:opacity-85 transition"
                  >
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                      {notice.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {notice.author || 'Staff'}
                      {notice.date || notice.createdAt
                        ? ` · ${new Date(notice.date || notice.createdAt).toLocaleDateString()}`
                        : ''}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Program Activity */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Recent Activity
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Data
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <LoaderCircle size={15} className="animate-spin" /> Loading activity…
              </div>
            ) : activities.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                No program activity recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.slice(0, 6).map((act, i) => (
                  <div key={`${act.detail}-${i}`} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-200 text-xs leading-tight truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate">
                        {act.detail}
                        {act.created_at ? ` · ${new Date(act.created_at).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <StatusPill value={act.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
