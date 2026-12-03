import React, { useEffect, useState } from 'react';
import {
  Database,
  Users,
  Settings,
  BookOpen,
  ArrowRight,
  HeartHandshake,
  LoaderCircle
} from 'lucide-react';
import { motion } from 'framer-motion';

function ActivityStatus({ value }) {
  const tone =
    value === 'Reviewed' || value === 'Confirmed' || value === 'Disbursed' || value === 'Resolved' || value === 'Viewed'
      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
      : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300';
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-black ${tone}`}>
      {value || 'Active'}
    </span>
  );
}

export default function AdminDashboard({ currentUser, setCurrentView, onSelectSettingsTab }) {
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadDashboard = async () => {
      setLoading(true);
      try {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/program/dashboard', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (res.ok && active) {
          const data = await res.json();
          setDashboard(data);
        }
      } catch (err) {
        console.error('Failed to load admin dashboard:', err);
      } finally {
        if (active) setLoading(false);
      }
    };
    loadDashboard();
    return () => {
      active = false;
    };
  }, [currentUser?.id]);

  const stats = dashboard?.stats || {};
  const financial = dashboard?.financial || {};
  const activities = dashboard?.activities || [];

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">
            Platform Operations
          </h1>
          <p className="hidden sm:block text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
            Live program metrics, scholar support tracking, and system integrity monitoring.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (onSelectSettingsTab) onSelectSettingsTab('general');
            setCurrentView('settings');
            window.location.hash = '#/settings/general';
          }}
          className="rise-btn-gold px-5 py-3 rounded-xl font-bold flex items-center text-[11px] uppercase tracking-widest cursor-pointer self-start md:self-auto"
        >
          <Database size={14} className="mr-1.5" /> Database &amp; Backups
        </button>
      </div>

      {/* Live Program KPIs (replaces removed Program Suite Overview) */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Scholars</span>
          <p className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.beneficiaries_count ?? 0}
          </p>
          <p className="hidden sm:block mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {stats.cohorts_count ?? 0} active cohort{stats.cohorts_count === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Results</span>
          <p className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.academic_results_count ?? 0}
          </p>
          <p className="hidden sm:block mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {stats.average_academic_score != null ? `Avg ${stats.average_academic_score}%` : 'No grades yet'}
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Friendly Weeks</span>
          <p className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.friendly_weeks_count ?? 0}
          </p>
          <p className="hidden sm:block mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Active cohort pairings
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Disbursed</span>
          <p className="mt-1.5 sm:mt-2 text-lg sm:text-xl font-black text-blue-900 dark:text-yellow-400 tabular-nums">
            {loading ? '—' : `${(financial.total_all || 0).toLocaleString()} RWF`}
          </p>
          <p className="hidden sm:block mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {financial.record_count || 0} transactions
          </p>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 sm:p-5 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm col-span-2 lg:col-span-1">
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Pending Requests</span>
          <p className="mt-1.5 sm:mt-2 text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : stats.pending_support_requests_count ?? 0}
          </p>
          <p className="hidden sm:block mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Pending ({stats.support_requests_count ?? 0} total)
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">Recent Activity</h2>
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
              <p className="text-xs text-slate-500 dark:text-slate-400 py-6">
                No program activity recorded yet.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activities.map((act, i) => (
                  <div key={`${act.detail}-${i}`} className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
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
          <button
            type="button"
            onClick={() => {
              if (onSelectSettingsTab) onSelectSettingsTab('general');
              setCurrentView('settings');
              window.location.hash = '#/settings/general';
            }}
            className="rise-link-pill w-full mt-7 py-2.5 justify-center group"
          >
            <span>Audit System Settings &amp; Logs</span>
            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>

        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between gap-4 mb-6">
            <h2 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">System Controls</h2>
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quick Access</span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {[
              { label: 'User Directory', icon: Users, view: 'users', hash: '#/users' },
              { label: 'Academic Results', icon: BookOpen, view: 'academic-results', hash: '#/academic-results' },
              { label: 'Friendly Weeks', icon: Users, view: 'friendly-weeks', hash: '#/friendly-weeks' },
              { label: 'Support & Assistance', icon: HeartHandshake, view: 'assistance', hash: '#/assistance' },
              { label: 'Cohorts Ops', icon: Database, view: 'cohorts', hash: '#/cohorts' },
              { label: 'Security & Config', icon: Settings, view: 'settings', hash: '#/settings/general', tab: 'general' }
            ].map((c, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  if (c.tab && onSelectSettingsTab) onSelectSettingsTab(c.tab);
                  setCurrentView(c.view);
                  window.location.hash = c.hash;
                }}
                className="rise-card-interactive flex flex-col items-center justify-center p-5 bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 hover:border-[#f74f22]/50 dark:hover:border-yellow-400 transition-all group"
              >
                <span className="w-11 h-11 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center mb-3 shadow-sm">
                  <c.icon size={22} className="text-blue-900 dark:text-yellow-400 group-hover:scale-105 transition-transform" />
                </span>
                <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300 group-hover:text-blue-900 dark:group-hover:text-white uppercase tracking-wider text-center">
                  {c.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
