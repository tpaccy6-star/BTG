import React from 'react';
import { Database, Users, Megaphone, Settings, RefreshCcw, BookOpen, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';

export default function AdminDashboard({ currentUser, setCurrentView, onSelectSettingsTab }) {
  return (
    <motion.div 
      initial={{ opacity: 0, y: 15 }} 
      animate={{ opacity: 1, y: 0 }} 
      exit={{ opacity: 0, scale: 0.98 }} 
      className="space-y-8"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tracking-tight">Platform Operations</h1>
          <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">High-level NGO impact and system integrity monitoring.</p>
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

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="bg-white dark:bg-slate-900 p-6 sm:p-8 rounded-[20px] border border-slate-100 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="text-lg font-bold text-slate-800 dark:text-white tracking-tight">Recent Activity</h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Live Monitor
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {[
                { user: 'Sarah Miller', action: 'Synced Curriculum Registry', time: '12m ago', icon: RefreshCcw, color: 'text-blue-900 dark:text-yellow-400' },
                { user: 'System', action: 'NGO Automated Health Sync', time: '1h ago', icon: Database, color: 'text-emerald-600 dark:text-emerald-450' },
                { user: 'Prof. Robert', action: 'Global Broadcast: Lecture Schedule Updated', time: '2h ago', icon: Megaphone, color: 'text-orange-600 dark:text-orange-450' },
              ].map((act, i) => (
                <div key={i} className="py-4 first:pt-0 last:pb-0 flex items-center space-x-4 group cursor-default">
                  <div className={`p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700 ${act.color} group-hover:scale-105 transition-transform`}>
                    <act.icon size={16} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-200 text-xs leading-tight">{act.user}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">{act.action}</p>
                  </div>
                  <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider tabular-nums shrink-0">{act.time}</span>
                </div>
              ))}
            </div>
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
              { label: 'Cohorts Ops', icon: Users, view: 'cohorts', hash: '#/cohorts' },
              { label: 'Curriculum Ops', icon: Database, view: 'curriculum', hash: '#/curriculum' },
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
                <span className="font-bold text-[11px] text-slate-700 dark:text-slate-300 group-hover:text-blue-900 dark:group-hover:text-white uppercase tracking-wider text-center">{c.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
