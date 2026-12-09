import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Bus,
  Database,
  GraduationCap,
  HeartHandshake,
  Home,
  Laptop,
  Layers,
  LoaderCircle,
  Megaphone,
  Radio,
  Settings,
  Shield,
  Sparkles,
  Users,
  Video,
  Wallet
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getSocketClient } from '../utils/socketClient';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function ActivityStatus({ value }) {
  const tone =
    value === 'Reviewed' ||
    value === 'Confirmed' ||
    value === 'Disbursed' ||
    value === 'Resolved' ||
    value === 'Viewed' ||
    value === 'Completed'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : value === 'Cancelled'
      ? 'bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300'
      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
  return (
    <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black ${tone}`}>
      {value || 'Active'}
    </span>
  );
}

export default function AdminDashboard({
  currentUser,
  setCurrentView,
  onSelectSettingsTab,
  onJoinLiveSession
}) {
  const [dashboard, setDashboard] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [mentorshipSessions, setMentorshipSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const headers = { Authorization: `Bearer ${token}` };
      const [dashRes, usersRes, sessionsRes] = await Promise.all([
        fetch('/api/program/dashboard', { headers }),
        fetch('/api/users', { headers }).catch(() => null),
        fetch('/api/program/mentorship-sessions', { headers }).catch(() => null)
      ]);
      if (dashRes.ok) {
        setDashboard(await dashRes.json());
      }
      if (usersRes && usersRes.ok) {
        const uData = await usersRes.json();
        setUsersList(Array.isArray(uData) ? uData : []);
      }
      if (sessionsRes && sessionsRes.ok) {
        const sData = await sessionsRes.json();
        setMentorshipSessions(Array.isArray(sData) ? sData : []);
      }
    } catch (err) {
      console.error('Failed to load admin dashboard:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [currentUser?.id, loadAll]);

  useRealtimeRefresh(
    ['program:dashboard', 'users', 'cohorts', 'mentorship-sessions', 'live-sessions', 'financial-assistance', 'support-requests', 'academic-results', 'collaborator-reports'],
    () => loadAll({ silent: true })
  );

  // Real-time live class status updates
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

  const navigate = (view, hash, settingsTab = null) => {
    if (settingsTab && onSelectSettingsTab) onSelectSettingsTab(settingsTab);
    setCurrentView(view);
    window.location.hash = hash || `#/${view}`;
  };

  const stats = dashboard?.stats || {};
  const financial = dashboard?.financial || {};
  const activities = dashboard?.activities || [];

  const roleCounts = useMemo(() => {
    const counts = { scholar: 0, mentor: 0, teacher: 0, collaborator: 0, ceo: 0, admin: 0 };
    usersList.forEach((u) => {
      if (counts[u.role] !== undefined) counts[u.role] += 1;
    });
    return counts;
  }, [usersList]);

  const unassignedScholarsCount = useMemo(
    () => usersList.filter((u) => u.role === 'scholar' && !u.assignedMentorId && !u.mentor).length,
    [usersList]
  );

  const liveClasses = useMemo(
    () => mentorshipSessions.filter((s) => s.delivery_mode === 'online' && s.live_room_status === 'LIVE' && s.live_session_id),
    [mentorshipSessions]
  );

  const supportBreakdown = [
    { label: 'Transport', value: financial.transport || 0, icon: Bus },
    { label: 'Accommodation', value: financial.accommodation || 0, icon: Home },
    { label: 'Stipend', value: financial.stipend || 0, icon: Wallet },
    { label: 'Computer', value: financial.computer || 0, icon: Laptop },
    { label: 'Special & Other', value: financial.special || 0, icon: Sparkles }
  ];

  const pendingRequests = stats.pending_support_requests_count ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="space-y-6"
    >
      {/* Top Executive Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Platform Operations
          </h1>
          <p className="hidden sm:block text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
            Live program metrics, scholar support tracking, courses oversight, and account management.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto">
          <button
            type="button"
            onClick={() => navigate('settings', '#/settings/users', 'users')}
            className="rise-btn-primary px-4 py-2.5 rounded-xl font-bold flex items-center gap-1.5 text-[11px] uppercase tracking-wider"
          >
            <Users size={14} /> Manage Users
          </button>
          <button
            type="button"
            onClick={() => navigate('settings', '#/settings/general', 'general')}
            className="rise-btn-gold px-4 py-2.5 rounded-xl font-bold flex items-center gap-1.5 text-[11px] uppercase tracking-wider"
          >
            <Database size={14} /> Backups &amp; System
          </button>
        </div>
      </div>

      {/* Live Online Classes Monitor Banner */}
      {liveClasses.length > 0 && (
        <div className="rounded-2xl border-2 border-emerald-400/70 dark:border-emerald-700 bg-gradient-to-r from-emerald-50 via-white to-indigo-50 dark:from-emerald-950/50 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
            <Radio size={14} />
            <span>Live Online Class In Progress ({liveClasses.length})</span>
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
                    {live.live_active_scholars?.length ? ` · ${live.live_active_scholars.length} student(s) live` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onJoinLiveSession
                      ? onJoinLiveSession(live.live_session_id)
                      : (window.location.hash = `#/live/${live.live_session_id}`)
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-sm shrink-0 transition"
                >
                  <Video size={14} /> Join Live Room
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 6 Clickable Executive KPI Cards */}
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
            {stats.cohorts_count ?? 0} cohort{stats.cohorts_count === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('settings', '#/settings/users', 'users')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Accounts</span>
            <Users size={14} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : usersList.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {roleCounts.mentor}M · {roleCounts.teacher}T · {roleCounts.collaborator}C · {roleCounts.admin}A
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
            {liveClasses.length > 0 ? `${liveClasses.length} live now` : 'Online & offline'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('academic-results', '#/academic-results')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Results</span>
            <BookOpen size={14} className="text-purple-600 dark:text-purple-400" />
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.academic_results_count ?? 0}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {stats.average_academic_score != null ? `Avg ${stats.average_academic_score}%` : 'Transcripts'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('assistance', '#/assistance')}
          className="text-left bg-white dark:bg-slate-900 p-4 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition"
        >
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Disbursed</span>
            <Wallet size={14} className="text-blue-900 dark:text-yellow-400" />
          </div>
          <p className="mt-2 text-base sm:text-lg font-black text-blue-900 dark:text-yellow-400 tabular-nums truncate">
            {loading ? '—' : `${(financial.total_all || 0).toLocaleString()} RWF`}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {financial.record_count || 0} record{financial.record_count === 1 ? '' : 's'}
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
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">Pending</span>
            <HeartHandshake size={14} className={pendingRequests > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'} />
          </div>
          <p className={`mt-2 text-xl sm:text-2xl font-black tabular-nums ${pendingRequests > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>
            {loading ? '—' : pendingRequests}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {stats.support_requests_count ?? 0} total reqs
          </p>
        </button>
      </div>

      {/* Main Operations Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Columns: Financial Breakdown + Recent Activity */}
        <div className="lg:col-span-2 space-y-6">
          {/* Support Disbursement Summary */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Support Disbursements by Category
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Total program financial support across all registered scholars.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('assistance', '#/assistance')}
                className="rise-link-pill group"
              >
                <span>Open Ledger</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {supportBreakdown.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate('assistance', '#/assistance')}
                    className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-3 text-left hover:border-blue-300 dark:hover:border-slate-700 transition"
                  >
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                      <Icon size={13} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                      <span className="text-[10px] font-bold uppercase tracking-wider truncate">{item.label}</span>
                    </div>
                    <p className="mt-1.5 text-xs sm:text-sm font-black text-slate-900 dark:text-white tabular-nums truncate">
                      {loading ? '—' : `${item.value.toLocaleString()} RWF`}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Recent Activity Feed */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">Recent Activity</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Data
              </span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-400">
                <LoaderCircle size={16} className="animate-spin" /> Loading recent activity…
              </div>
            ) : activities.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                No program activity recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.slice(0, 8).map((act, i) => (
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
                    <ActivityStatus value={act.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Account Roster Summary + Quick Access Controls */}
        <div className="space-y-6">
          {/* Role & Assignment Snapshot */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                People Overview
              </h2>
              <button
                type="button"
                onClick={() => navigate('settings', '#/settings/users', 'users')}
                className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
              >
                Manage →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              {[
                { label: 'Scholars', count: roleCounts.scholar, tone: 'text-blue-900 dark:text-blue-300 bg-blue-50/70 dark:bg-blue-950/40' },
                { label: 'Mentors', count: roleCounts.mentor, tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40' },
                { label: 'Teachers', count: roleCounts.teacher, tone: 'text-orange-700 dark:text-orange-300 bg-orange-50/70 dark:bg-orange-950/40' },
                { label: 'Admins', count: roleCounts.admin, tone: 'text-purple-700 dark:text-purple-300 bg-purple-50/70 dark:bg-purple-950/40' },
                { label: 'Collaborators', count: roleCounts.collaborator, tone: 'text-teal-700 dark:text-teal-300 bg-teal-50/70 dark:bg-teal-950/40' },
                { label: 'CEO', count: roleCounts.ceo, tone: 'text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40' }
              ].map((role) => (
                <div key={role.label} className={`rounded-xl px-3.5 py-2.5 flex items-center justify-between ${role.tone}`}>
                  <span className="font-bold">{role.label}</span>
                  <span className="text-sm font-black tabular-nums">{loading ? '—' : role.count}</span>
                </div>
              ))}
            </div>
            {unassignedScholarsCount > 0 && (
              <button
                type="button"
                onClick={() => navigate('settings', '#/settings/users', 'users')}
                className="w-full rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 px-3.5 py-2.5 text-left text-xs font-bold text-amber-800 dark:text-amber-300 flex items-center justify-between hover:border-amber-400 transition"
              >
                <span>{unassignedScholarsCount} scholar{unassignedScholarsCount === 1 ? '' : 's'} without a mentor</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>

          {/* Quick Access Operations */}
          <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-[22px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">Quick Controls</h2>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Operations</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: 'Manage Users', icon: Users, view: 'settings', hash: '#/settings/users', tab: 'users' },
                { label: 'Cohorts', icon: Layers, view: 'cohorts', hash: '#/cohorts' },
                { label: 'School Reports', icon: Building2, view: 'school-reports', hash: '#/school-reports' },
                { label: 'Courses & Live', icon: Video, view: 'courses', hash: '#/courses' },
                { label: 'Academic Results', icon: BookOpen, view: 'academic-results', hash: '#/academic-results' },
                { label: 'Friendly Weeks', icon: Sparkles, view: 'friendly-weeks', hash: '#/friendly-weeks' },
                { label: 'Support & Funds', icon: HeartHandshake, view: 'assistance', hash: '#/assistance' },
                { label: 'Broadcasts', icon: Megaphone, view: 'announcements', hash: '#/announcements' },
                { label: 'System & Backups', icon: Settings, view: 'settings', hash: '#/settings/general', tab: 'general', span: 'col-span-2' }
              ].map((c) => (
                <button
                  key={c.label}
                  type="button"
                  onClick={() => navigate(c.view, c.hash, c.tab)}
                  className={`rise-card-interactive flex flex-col items-center justify-center p-4 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/70 dark:border-slate-800 hover:border-[#f74f22]/50 dark:hover:border-yellow-400 transition-all group ${c.span || ''}`}
                >
                  <span className="w-10 h-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center mb-2 shadow-sm">
                    <c.icon size={18} className="text-blue-900 dark:text-yellow-400 group-hover:scale-105 transition-transform" />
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
