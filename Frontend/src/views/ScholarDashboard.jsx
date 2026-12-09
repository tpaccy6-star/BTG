import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Bus,
  GraduationCap,
  HeartHandshake,
  Home,
  Laptop,
  LoaderCircle,
  MessageCircle,
  Radio,
  Sparkles,
  Users,
  Video,
  Wallet
} from 'lucide-react';
import { motion } from 'framer-motion';
import { getSocketClient } from '../utils/socketClient';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function StatusBadge({ value }) {
  const tone =
    value === 'Reviewed' || value === 'Completed' || value === 'Confirmed' || value === 'Disbursed' || value === 'Resolved' || value === 'Viewed'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : value === 'Pending' || value === 'In Review'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';

  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black ${tone}`}>
      {value || 'Active'}
    </span>
  );
}

export default function ScholarDashboard({ currentUser, setCurrentView, onJoinLiveSession }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [liveClasses, setLiveClasses] = useState([]);

  const loadLiveClasses = useCallback(async () => {
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const res = await fetch('/api/program/mentorship-sessions', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const list = await res.json();
        const active = (Array.isArray(list) ? list : []).filter(
          (s) => s.delivery_mode === 'online' && s.live_room_status === 'LIVE' && s.live_session_id
        );
        setLiveClasses(active);
      }
    } catch (err) {
      console.error('Failed to check live classes:', err);
    }
  }, []);

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      if (!token) return;
      const res = await fetch('/api/program/dashboard', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setDashboard(data);
      }
    } catch (err) {
      console.error('Failed to load scholar dashboard:', err);
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    loadLiveClasses();
  }, [currentUser?.id, loadDashboard, loadLiveClasses]);

  useRealtimeRefresh(
    ['program:dashboard', 'academic-results', 'friendly-weeks', 'financial-assistance', 'support-requests', 'mentorship-sessions', 'live-sessions'],
    () => {
      loadDashboard({ silent: true });
      loadLiveClasses();
    }
  );

  // Real-time updates when a lecturer starts or ends an online class
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    const socket = getSocketClient();
    const refreshLive = () => {
      loadLiveClasses();
    };
    socket.on('live:session-started', refreshLive);
    socket.on('live:session-ended', refreshLive);
    socket.on('live:session-status-changed', refreshLive);
    return () => {
      socket.off('live:session-started', refreshLive);
      socket.off('live:session-ended', refreshLive);
      socket.off('live:session-status-changed', refreshLive);
    };
  }, [loadLiveClasses]);

  const joinLiveClass = (liveSessionId) => {
    if (!liveSessionId) return;
    if (onJoinLiveSession) {
      onJoinLiveSession(liveSessionId);
    } else {
      window.location.hash = `#/live/${liveSessionId}`;
    }
  };

  const navigate = (viewId) => {
    setCurrentView(viewId);
    window.location.hash = `#/${viewId}`;
  };

  const stats = dashboard?.stats || {};
  const financial = dashboard?.financial || {};
  const latestAcademic = dashboard?.latest_academic || null;
  const latestFriendlyWeek = dashboard?.latest_friendly_week || null;
  const activities = dashboard?.activities || [];

  const partnerName = latestFriendlyWeek
    ? latestFriendlyWeek.beneficiary_one_id === currentUser?.id
      ? latestFriendlyWeek.beneficiary_two_name
      : latestFriendlyWeek.beneficiary_one_name
    : null;

  const financialRows = [
    { label: 'Transport Fees', value: financial.transport || 0, icon: Bus },
    { label: 'Accommodation', value: financial.accommodation || 0, icon: Home },
    { label: 'Stipend', value: financial.stipend || 0, icon: Wallet },
    { label: 'Computer', value: financial.computer || 0, icon: Laptop },
    { label: 'Special & Other', value: financial.special || 0, icon: Sparkles }
  ];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="space-y-7"
    >
      {/* Welcome Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
            Welcome Back, {currentUser?.name}!
          </h1>
          <p className="hidden sm:block text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
            {currentUser?.university || 'Rise Her Scholar Program'}
            {currentUser?.yearLevel ? ` · ${currentUser.yearLevel}` : ''}
          </p>
        </div>
        <div className="hidden sm:flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => navigate('academic-results')}
            className="rise-btn-primary px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5"
          >
            <GraduationCap size={15} /> My Academic Results
          </button>
          <button
            type="button"
            onClick={() => navigate('assistance')}
            className="rise-link-pill !py-2.5 !px-4"
          >
            <HeartHandshake size={14} /> Support &amp; Assistance
          </button>
        </div>
      </div>

      {/* Live Class Started Join Banner */}
      {liveClasses.length > 0 && (
        <div className="rounded-2xl border-2 border-emerald-400/80 dark:border-emerald-700 bg-gradient-to-r from-emerald-50 via-white to-indigo-50 dark:from-emerald-950/60 dark:via-slate-900 dark:to-indigo-950/50 p-4 sm:p-5 shadow-md space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
            <Radio size={14} />
            <span>Your Live Class Has Started — Join Now</span>
          </div>
          <div className="space-y-2.5">
            {liveClasses.map((liveClass) => (
              <div
                key={liveClass.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-white/95 dark:bg-slate-900/90 p-3.5"
              >
                <div className="min-w-0">
                  <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                    {liveClass.title}
                  </p>
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate">
                    {liveClass.mentor_name} started {liveClass.program_name}. Click to join the live classroom.
                  </p>
                </div>
                <a
                  href={`#/live/${liveClass.live_session_id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    joinLiveClass(liveClass.live_session_id);
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-2.5 text-xs font-black text-white shadow-sm shrink-0 transition"
                >
                  <Video size={15} />
                  <span>Join Live Class</span>
                  <ArrowRight size={14} />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => navigate('assistance')}
          className="text-left bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-1.5 sm:gap-2"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            <span className="sm:hidden">Support</span>
            <span className="hidden sm:inline">Received (Excl. Computer)</span>
          </span>
          <p className="text-lg sm:text-2xl font-black text-blue-900 dark:text-yellow-400 tabular-nums">
            {loading ? '—' : `${(financial.total_excl_computer || 0).toLocaleString()} RWF`}
          </p>
          <p className="hidden sm:block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {financial.record_count || 0} support record{financial.record_count === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('academic-results')}
          className="text-left bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-1.5 sm:gap-2"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Academic Avg
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.reviewed_average != null ? `${stats.reviewed_average}%` : '—'}
          </p>
          <p className="hidden sm:block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {stats.academic_results_count || 0} transcript{stats.academic_results_count === 1 ? '' : 's'} submitted
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('friendly-weeks')}
          className="text-left bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-1.5 sm:gap-2"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Friendly Weeks
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.friendly_weeks_count ?? 0}
          </p>
          <p className="hidden sm:block text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {partnerName ? `Latest: ${partnerName}` : 'Cohort peer pairings'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => navigate('assistance')}
          className="text-left bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition flex flex-col justify-between gap-1.5 sm:gap-2"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Requests
          </span>
          <p className="text-lg sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.support_requests_count ?? 0}
          </p>
          <p className="hidden sm:block text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {stats.pending_support_requests_count || 0} pending review
          </p>
        </button>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-7">
        {/* Left Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Live Support & Assistance Summary */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-[24px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Support &amp; Assistance
                </h2>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live totals across your support categories.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('assistance')}
                className="rise-link-pill group"
              >
                <span>Open Details</span>
                <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {financialRows.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => navigate('assistance')}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-left transition hover:border-blue-300 dark:border-slate-800 dark:bg-slate-950/40"
                  >
                    <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                      <Icon size={14} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                      <span className="text-[10px] font-bold uppercase tracking-wider truncate">
                        {item.label}
                      </span>
                    </div>
                    <p className="mt-2 text-sm font-black text-slate-900 dark:text-white tabular-nums">
                      {item.value.toLocaleString()} RWF
                    </p>
                  </button>
                );
              })}
            </div>

            {financial.latest && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-950/50">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                    Latest Disbursement
                  </span>
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    {financial.latest.support_type} · {financial.latest.support_date}
                  </span>
                </div>
                <span className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {Number(financial.latest.amount || 0).toLocaleString()} {financial.latest.currency || 'RWF'}
                </span>
              </div>
            )}
          </div>

          {/* Recent Program Activity (replaces removed Program Suite Overview) */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-[24px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
              Recent Activity
            </h2>
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-400">
                <LoaderCircle size={16} className="animate-spin" /> Loading activity…
              </div>
            ) : activities.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
                Your recent academic results, Friendly Weeks, and support records will appear here.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.map((activity, idx) => (
                  <div
                    key={`${activity.detail}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {activity.title || activity.detail}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activity.detail}
                        {activity.created_at ? ` · ${new Date(activity.created_at).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                    <StatusBadge value={activity.status} />
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column */}
        <div className="space-y-6">
          {/* Academic Results Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-[24px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Academic Results
                </h2>
                <p className="hidden sm:block text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                  Marks Out of 100
                </p>
              </div>
              <span className="p-2 rounded-xl bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-yellow-400">
                <BookOpen size={16} />
              </span>
            </div>

            {latestAcademic ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 p-4 space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-800 dark:text-white">
                    {latestAcademic.term} · {latestAcademic.academic_year}
                  </span>
                  <StatusBadge value={latestAcademic.status} />
                </div>
                <p className="text-lg font-black text-blue-900 dark:text-yellow-400 tabular-nums">
                  {Number(latestAcademic.average_score ?? 0).toFixed(2)}%
                  {latestAcademic.overall_aggregate ? ` (${latestAcademic.overall_aggregate})` : ''}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {latestAcademic.total_credits ?? 0} credits · {latestAcademic.verdict || 'Submitted'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Submit your semester modules, credits, and marks out of 100 to track your averages.
              </p>
            )}

            <button
              type="button"
              onClick={() => navigate('academic-results')}
              className="rise-link-pill w-full py-2.5 justify-center group"
            >
              <span>Enter / View My Marks</span>
              <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {/* Friendly Weeks Card */}
          <div className="bg-white dark:bg-slate-900 p-6 rounded-[24px] border border-slate-100 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white tracking-tight">
                  Friendly Weeks
                </h2>
                <p className="hidden sm:block text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-0.5">
                  Cohort Peer Pairings
                </p>
              </div>
              <span className="p-2 rounded-xl bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-yellow-400">
                <Users size={16} />
              </span>
            </div>

            {latestFriendlyWeek ? (
              <div className="rounded-2xl bg-slate-50 dark:bg-slate-950/50 border border-slate-100 dark:border-slate-800 p-4 text-xs space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Latest Peer Partner
                </span>
                <p className="text-sm font-black text-slate-900 dark:text-white">{partnerName}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Week of {latestFriendlyWeek.week_start}
                  {latestFriendlyWeek.cohort_name ? ` · ${latestFriendlyWeek.cohort_name}` : ''}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Your upcoming cohort Friendly Week peer pairings will appear here once scheduled.
              </p>
            )}

            <button
              type="button"
              onClick={() => navigate('friendly-weeks')}
              className="rise-link-pill w-full py-2.5 justify-center group"
            >
              <span>View Friendly Weeks</span>
              <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>

          {/* Courses & Live Online Classes Card */}
          <div className="bg-gradient-to-br from-blue-900 to-blue-950 dark:from-slate-900 dark:to-slate-950 p-6 rounded-[24px] text-white border border-transparent dark:border-slate-800 shadow-md space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-black">Courses &amp; Live Classes</h3>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-emerald-300 border border-emerald-400/30">
                Live Ready
              </span>
            </div>
            <p className="hidden sm:block text-blue-200 dark:text-slate-300 text-xs font-medium leading-relaxed">
              Join scheduled online live classrooms, access reference materials, and submit assignments directly in your Courses workspace.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('courses')}
                className="rise-btn-gold px-4 py-2.5 font-bold rounded-xl text-[11px] uppercase tracking-widest inline-flex items-center gap-1.5"
              >
                <ArrowRight size={14} /> Open Courses
              </button>
              <button
                type="button"
                onClick={() => navigate('chat')}
                className="px-4 py-2.5 font-bold rounded-xl text-[11px] uppercase tracking-widest inline-flex items-center gap-1.5 bg-white/10 hover:bg-white/20 text-white transition"
              >
                <MessageCircle size={14} /> Messages
              </button>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
