import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Bus,
  Crown,
  Eye,
  GraduationCap,
  HeartHandshake,
  Home,
  Laptop,
  Layers,
  LoaderCircle,
  Megaphone,
  MessageCircle,
  Radio,
  Sparkles,
  Users,
  Video,
  Wallet
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function StatusPill({ value }) {
  const tone =
    value === 'Reviewed' ||
    value === 'Confirmed' ||
    value === 'Disbursed' ||
    value === 'Resolved' ||
    value === 'Viewed' ||
    value === 'Completed' ||
    value === 'Excelling'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : value === 'Cancelled' || value === 'Follow-up' || value === 'Needs Attention'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
      : 'bg-blue-50 text-blue-900 dark:bg-blue-950/50 dark:text-blue-300';
  return (
    <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${tone}`}>
      {value || 'Active'}
    </span>
  );
}

export default function CeoDashboard({ currentUser, setCurrentView }) {
  const [dashboard, setDashboard] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [schoolReports, setSchoolReports] = useState([]);
  const [mentorshipSessions, setMentorshipSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      const [dashRes, usersRes, cohortsRes, reportsRes, sessionsRes] = await Promise.all([
        fetch('/api/program/dashboard', { headers }).catch(() => null),
        fetch('/api/users', { headers }).catch(() => null),
        fetch('/api/cohorts', { headers }).catch(() => null),
        fetch('/api/collaborator-reports', { headers }).catch(() => null),
        fetch('/api/program/mentorship-sessions', { headers }).catch(() => null)
      ]);
      if (dashRes?.ok) setDashboard(await dashRes.json());
      if (usersRes?.ok) {
        const u = await usersRes.json();
        setUsersList(Array.isArray(u) ? u : []);
      }
      if (cohortsRes?.ok) {
        const c = await cohortsRes.json();
        setCohorts(Array.isArray(c) ? c : []);
      }
      if (reportsRes?.ok) {
        const r = await reportsRes.json();
        setSchoolReports(Array.isArray(r) ? r : []);
      }
      if (sessionsRes?.ok) {
        const s = await sessionsRes.json();
        setMentorshipSessions(Array.isArray(s) ? s : []);
      }
    } catch (err) {
      console.error('Failed to load CEO executive dashboard:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [currentUser?.id, loadAll]);

  useRealtimeRefresh(
    ['program:dashboard', 'users', 'cohorts', 'collaborator-reports', 'mentorship-sessions', 'live-sessions', 'financial-assistance', 'support-requests', 'academic-results'],
    () => loadAll({ silent: true })
  );

  const navigate = (view, hash) => {
    setCurrentView(view);
    window.location.hash = hash || `#/${view}`;
  };

  const stats = dashboard?.stats || {};
  const financial = dashboard?.financial || {};
  const activities = dashboard?.activities || [];

  const roleCounts = useMemo(() => {
    const counts = { scholar: 0, mentor: 0, teacher: 0, collaborator: 0, admin: 0, ceo: 0 };
    usersList.forEach((u) => {
      if (counts[u.role] !== undefined) counts[u.role] += 1;
    });
    return counts;
  }, [usersList]);

  const partnerSchoolsCount = useMemo(() => {
    const set = new Set();
    schoolReports.forEach((r) => {
      if (r.school_name) set.add(r.school_name.trim().toLowerCase());
    });
    usersList.forEach((u) => {
      if (u.role === 'collaborator' && u.university) set.add(u.university.trim().toLowerCase());
    });
    return set.size;
  }, [schoolReports, usersList]);

  const liveClasses = useMemo(
    () => mentorshipSessions.filter((s) => s.delivery_mode === 'online' && s.live_room_status === 'LIVE'),
    [mentorshipSessions]
  );

  const supportBreakdown = [
    { label: 'Transport', value: financial.transport || 0, icon: Bus },
    { label: 'Accommodation', value: financial.accommodation || 0, icon: Home },
    { label: 'Stipend', value: financial.stipend || 0, icon: Wallet },
    { label: 'Computer', value: financial.computer || 0, icon: Laptop },
    { label: 'Special & Other', value: financial.special || 0, icon: Sparkles }
  ];

  const totalDisbursed = financial.total_all || 0;
  const pendingRequests = stats.pending_support_requests_count ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="space-y-6"
    >
      {/* Executive Hero Banner */}
      <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#0f2447] via-[#1a365f] to-[#0a162e] p-6 sm:p-8 text-white shadow-lg border border-blue-900/40">
        <div className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-yellow-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-1/3 h-48 w-48 rounded-full bg-amber-300/10 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1 text-[10px] font-black uppercase tracking-[0.16em] text-yellow-300">
              <Crown size={12} />
              <span>Chief Executive Office</span>
              <span className="opacity-50">•</span>
              <span className="inline-flex items-center gap-1 text-blue-100">
                <Eye size={11} /> Executive Oversight &amp; Approvals
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Welcome, {currentUser?.name || 'CEO'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/80 max-w-2xl font-medium leading-relaxed">
              Organization-wide visibility into scholar impact, financial disbursements, cohorts, courses, and partner school volunteering reports.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('announcements', '#/announcements')}
              className="inline-flex items-center gap-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 px-4 py-2.5 text-xs font-black uppercase tracking-wider text-slate-950 shadow-sm transition"
            >
              <Megaphone size={14} /> Executive Broadcast
            </button>
            <button
              type="button"
              onClick={() => navigate('chat', '#/chat')}
              className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm transition"
            >
              <MessageCircle size={14} /> Leadership Chat
            </button>
          </div>
        </div>
      </div>

      {/* Pending Payment Orders Alert for CEO Approval */}
      {(financial.pending_approval_count || 0) > 0 && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-slate-950">
              <Wallet size={16} />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wider text-amber-900 dark:text-amber-300">
                {financial.pending_approval_count} Payment Order{financial.pending_approval_count === 1 ? '' : 's'} Awaiting Your Approval
              </p>
              <p className="text-xs text-amber-800 dark:text-amber-200/90 truncate">
                Total pending: {(financial.pending_approval_amount || 0).toLocaleString()} RWF across Scholars, Teachers, Mentors &amp; Staff
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('assistance', '#/assistance')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2 text-xs font-black text-slate-950 shadow-sm transition shrink-0"
          >
            Review &amp; Approve <ArrowRight size={13} />
          </button>
        </div>
      )}

      {/* Live Online Sessions Indicator (Monitor-only) */}
      {liveClasses.length > 0 && (
        <div className="rounded-2xl border border-emerald-300/70 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <Radio size={16} className="animate-pulse" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                {liveClasses.length} Live Online Session{liveClasses.length === 1 ? '' : 's'} Active Now
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300 truncate">
                {liveClasses.map((s) => `${s.title} (${s.mentor_name})`).join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => navigate('courses', '#/courses')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-xs font-bold text-emerald-800 dark:text-emerald-300 hover:border-emerald-400 transition shrink-0"
          >
            View Courses <ArrowRight size={13} />
          </button>
        </div>
      )}

      {/* 6 Executive KPI Cards */}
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
            {loading ? '—' : stats.beneficiaries_count ?? roleCounts.scholar}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {cohorts.length || stats.cohorts_count || 0} active cohort{(cohorts.length || stats.cohorts_count || 0) === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('assistance', '#/assistance')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Disbursed</span>
            <Wallet size={14} className="text-emerald-600 dark:text-emerald-400" />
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
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Support Reqs</span>
            <HeartHandshake size={14} className={pendingRequests > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'} />
          </div>
          <p className={`mt-2 text-xl sm:text-2xl font-black tabular-nums ${pendingRequests > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
            {loading ? '—' : pendingRequests}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            Pending · {stats.support_requests_count ?? 0} total
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('academic-results', '#/academic-results')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Academics</span>
            <BookOpen size={14} className="text-purple-600 dark:text-purple-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.average_academic_score != null ? `${stats.average_academic_score}%` : stats.academic_results_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {stats.academic_results_count ?? 0} transcript{(stats.academic_results_count ?? 0) === 1 ? '' : 's'}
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
            {liveClasses.length > 0 ? `${liveClasses.length} live now` : 'Scheduled & completed'}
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
            {partnerSchoolsCount} partner school{partnerSchoolsCount === 1 ? '' : 's'}
          </p>
        </button>
      </div>

      {/* Main Executive Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns */}
        <div className="lg:col-span-2 space-y-6">
          {/* Financial Support Breakdown */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Financial Support Allocation
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Read-only financial disbursement summary across scholar support categories.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('assistance', '#/assistance')}
                className="rise-link-pill group"
              >
                <span>Inspect Ledger</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {supportBreakdown.map((item) => {
                const Icon = item.icon;
                const pct = totalDisbursed > 0 ? Math.round((item.value / totalDisbursed) * 100) : 0;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate('assistance', '#/assistance')}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 text-left hover:border-blue-300 dark:hover:border-slate-700 transition"
                  >
                    <div className="flex items-center justify-between gap-1 text-slate-500 dark:text-slate-400">
                      <Icon size={13} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                      <span className="text-[10px] font-black text-slate-400 tabular-nums">{pct}%</span>
                    </div>
                    <p className="mt-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 truncate">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums truncate">
                      {loading ? '—' : `${item.value.toLocaleString()} RWF`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Partner School Volunteering Reports */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Partner School Meeting Reports
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Latest field updates from volunteering program school collaborators.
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
                No school meeting reports submitted yet.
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

          {/* Live Program Activity Feed */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Recent Program Activity
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Oversight
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <LoaderCircle size={16} className="animate-spin" /> Loading activity…
              </div>
            ) : activities.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No program activity recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.slice(0, 6).map((act, i) => (
                  <div key={`${act.detail}-${i}`} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 dark:text-slate-200 text-xs leading-tight truncate">
                        {act.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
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

        {/* Right Column */}
        <div className="space-y-6">
          {/* Organization Snapshot */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Organization Team
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {usersList.length} Total
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { label: 'Scholars', count: roleCounts.scholar, tone: 'text-blue-900 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/40' },
                { label: 'Mentors', count: roleCounts.mentor, tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40' },
                { label: 'Teachers', count: roleCounts.teacher, tone: 'text-orange-700 dark:text-orange-300 bg-orange-50/70 dark:bg-orange-950/40' },
                { label: 'Admins', count: roleCounts.admin, tone: 'text-purple-700 dark:text-purple-300 bg-purple-50/70 dark:bg-purple-950/40' },
                { label: 'School Collaborators', count: roleCounts.collaborator, tone: 'text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40 col-span-2' }
              ].map((role) => (
                <div key={role.label} className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${role.tone}`}>
                  <span className="font-bold">{role.label}</span>
                  <span className="text-sm font-black tabular-nums">{loading ? '—' : role.count}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Cohort Health Summary */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Cohort Progress
              </h2>
              <button
                type="button"
                onClick={() => navigate('cohorts', '#/cohorts')}
                className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
              >
                Explore →
              </button>
            </div>
            {cohorts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No cohorts configured yet.</p>
            ) : (
              <div className="space-y-3">
                {cohorts.slice(0, 4).map((c) => {
                  const pct = Math.max(0, Math.min(100, Number(c.progress) || 0));
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => navigate('cohorts', '#/cohorts')}
                      className="w-full text-left space-y-1.5 group"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-800 dark:text-slate-100 truncate group-hover:text-blue-900 dark:group-hover:text-yellow-400">
                          {c.name}
                        </span>
                        <span className="font-black text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#1a365f] to-[#fdc306] transition-all duration-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Executive Quick Oversight Links */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                Executive Oversight
              </h2>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Quick Views</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Cohorts', icon: Layers, view: 'cohorts', hash: '#/cohorts' },
                { label: 'School Reports', icon: Building2, view: 'school-reports', hash: '#/school-reports' },
                { label: 'Financial Support', icon: Wallet, view: 'assistance', hash: '#/assistance' },
                { label: 'Academic Results', icon: BookOpen, view: 'academic-results', hash: '#/academic-results' },
                { label: 'Courses', icon: Video, view: 'courses', hash: '#/courses' },
                { label: 'Friendly Weeks', icon: Users, view: 'friendly-weeks', hash: '#/friendly-weeks' },
                { label: 'Broadcasts', icon: Megaphone, view: 'announcements', hash: '#/announcements' },
                { label: 'Leadership Chat', icon: MessageCircle, view: 'chat', hash: '#/chat' }
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => navigate(c.view, c.hash)}
                  className="rise-card-interactive flex flex-col items-center justify-center p-3.5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-[#f74f22]/50 dark:hover:border-yellow-400 transition-all group"
                >
                  <span className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center mb-1.5 shadow-sm">
                    <c.icon size={16} className="text-blue-900 dark:text-yellow-400 group-hover:scale-105 transition-transform" />
                  </span>
                  <span className="font-bold text-[10px] text-slate-700 dark:text-slate-300 group-hover:text-blue-900 dark:group-hover:text-white uppercase tracking-wider text-center leading-tight">
                    {c.label}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
