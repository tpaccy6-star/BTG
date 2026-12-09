import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Users,
  MessageCircle,
  Search,
  List,
  LayoutGrid,
  Phone,
  Mail,
  Building2,
  Layers,
  HeartHandshake,
  Eye,
  X,
  Award,
  RefreshCw
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function getInitials(scholar) {
  if (scholar?.initials) return scholar.initials;
  const name = (scholar?.name || 'S').trim();
  const parts = name.split(/\s+/);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function Avatar({ scholar, size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);
  const dims =
    size === 'lg'
      ? 'w-14 h-14 rounded-2xl text-base'
      : size === 'sm'
        ? 'w-9 h-9 rounded-xl text-xs'
        : 'w-11 h-11 rounded-xl text-xs';

  return (
    <div
      className={`${dims} bg-blue-900 text-yellow-400 font-black flex items-center justify-center shrink-0 overflow-hidden border border-blue-800/30 shadow-sm`}
    >
      {scholar?.avatarUrl && !imgFailed ? (
        <img
          src={scholar.avatarUrl}
          alt={scholar.name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        getInitials(scholar)
      )}
    </div>
  );
}

export default function ScholarsView({ currentUser, setCurrentView }) {
  const [roster, setRoster] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('list'); // 'list' | 'cards'
  const [selectedScholar, setSelectedScholar] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchRoster = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/roster', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) {
        throw new Error('Could not load your assigned scholars.');
      }
      const data = await response.json();
      setRoster(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      if (!silent) setError(err.message || 'Unable to load scholars.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRoster();
  }, [fetchRoster]);

  useRealtimeRefresh(['roster', 'users', 'submissions'], () => fetchRoster({ silent: true }));

  const filteredRoster = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return roster.filter((s) => {
      if (!q) return true;
      const cohortLabel = s.cohortName || s.cohort?.name || 'Unassigned';
      const haystack = [
        s.name,
        s.email,
        s.phone,
        s.university,
        s.campus,
        s.program,
        s.yearLevel,
        cohortLabel
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [roster, searchQuery]);

  const cohortsCount = useMemo(() => {
    const set = new Set();
    roster.forEach((s) => {
      const label = s.cohortName || s.cohort?.name;
      if (label && label !== 'Unassigned') set.add(label);
    });
    return set.size;
  }, [roster]);

  const handleMessageScholar = (scholarId) => {
    localStorage.setItem('activeChatChannel', scholarId);
    setCurrentView('chat');
    window.location.hash = '#/chat';
  };

  const openMentorship = () => {
    setCurrentView('mentorship');
    window.location.hash = '#/mentorship';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="space-y-6"
    >
      {/* Top Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[10px] font-black uppercase tracking-[0.16em] text-blue-900 dark:text-yellow-400">
            Mentor Workspace · Rise Her
          </p>
          <div className="flex flex-wrap items-center gap-3 mt-1">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              My Scholars
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200/70 dark:border-blue-800/70 text-xs font-black text-blue-900 dark:text-yellow-400">
              <Users size={13} />
              <span>{roster.length} Assigned</span>
              {cohortsCount > 0 && (
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  · {cohortsCount} Cohort{cohortsCount === 1 ? '' : 's'}
                </span>
              )}
            </span>
          </div>
          <p className="text-slate-500 dark:text-slate-400 font-medium text-xs sm:text-sm mt-1">
            {currentUser?.name ? `Welcome, ${currentUser.name}. ` : ''}
            View your assigned scholars, inspect their details, and message them directly.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={openMentorship}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs shadow-sm transition-colors"
          >
            <HeartHandshake size={15} />
            <span>Mentorship Sessions</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setCurrentView('chat');
              window.location.hash = '#/chat';
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-300 text-slate-700 dark:text-slate-200 font-bold text-xs transition-colors"
          >
            <MessageCircle size={15} />
            <span>Messages</span>
          </button>
          <button
            type="button"
            onClick={() => fetchRoster()}
            title="Refresh scholar list"
            aria-label="Refresh scholar list"
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-300 text-slate-500 dark:text-slate-300 transition-colors"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Search & List/Cards View Switcher */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={15} className="absolute left-3.5 top-2.5 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, email, phone, campus, or program..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-white transition-all"
          />
        </div>

        <div className="flex items-center justify-between md:justify-end gap-3">
          <span className="text-xs font-bold text-slate-400">
            Showing {filteredRoster.length} of {roster.length}
          </span>
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'list'
                  ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <List size={14} />
              <span>List</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                viewMode === 'cards'
                  ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <LayoutGrid size={14} />
              <span>Cards</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="flex items-center justify-between gap-4 py-3 border-b border-slate-100 dark:border-slate-800 last:border-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800" />
                <div className="space-y-2">
                  <div className="h-3.5 w-36 rounded bg-slate-100 dark:bg-slate-800" />
                  <div className="h-2.5 w-48 rounded bg-slate-100 dark:bg-slate-800" />
                </div>
              </div>
              <div className="h-8 w-24 rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ))}
        </div>
      ) : roster.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-yellow-400 flex items-center justify-center">
            <Users size={26} />
          </div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">No Scholars Assigned Yet</h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            You do not have any scholars assigned to your mentorship roster yet. Once an administrator assigns scholars to your account, their profiles will appear here.
          </p>
        </div>
      ) : filteredRoster.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
            No scholars match your search.
          </p>
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            className="px-4 py-2 rounded-xl bg-blue-900 text-white text-xs font-bold hover:bg-blue-800 transition-colors"
          >
            Clear Search
          </button>
        </div>
      ) : viewMode === 'list' ? (
        /* LIST VIEW */
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="hidden lg:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3.5 pl-5 pr-3">Scholar</th>
                  <th className="py-3.5 px-3">Cohort &amp; Campus</th>
                  <th className="py-3.5 px-3">Program</th>
                  <th className="py-3.5 px-3">Phone</th>
                  <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {filteredRoster.map((scholar) => (
                  <tr
                    key={scholar.id}
                    onClick={() => setSelectedScholar(scholar)}
                    className="hover:bg-blue-50/40 dark:hover:bg-slate-800/50 transition-colors cursor-pointer group"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar scholar={scholar} size="sm" />
                        <div className="min-w-0">
                          <p className="font-bold text-slate-900 dark:text-white group-hover:text-blue-900 dark:group-hover:text-yellow-400 truncate transition-colors">
                            {scholar.name}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate">{scholar.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400 font-bold text-[10px]">
                        <Layers size={10} />
                        {scholar.cohortName || 'Unassigned'}
                      </span>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium mt-1 truncate max-w-[220px]" title={scholar.campus}>
                        {scholar.campus || scholar.university || 'Not specified'}
                      </p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-semibold text-slate-700 dark:text-slate-200 max-w-[220px] truncate" title={scholar.program}>
                        {scholar.program || 'Rise Her Scholar'}
                      </p>
                      {scholar.latestAcademic?.averageScore != null && (
                        <p className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                          Avg: {Number(scholar.latestAcademic.averageScore).toFixed(1)}% ({scholar.latestAcademic.overallAggregate || '—'})
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <Phone size={11} className="text-slate-400" />
                        {scholar.phone || <span className="text-slate-400 italic">Not set</span>}
                      </p>
                    </td>
                    <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          onClick={() => setSelectedScholar(scholar)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 text-slate-600 dark:text-slate-300 font-bold text-[11px] transition-colors"
                        >
                          <Eye size={13} />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMessageScholar(scholar.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-900 hover:bg-blue-800 text-white font-bold text-[11px] transition-colors"
                        >
                          <MessageCircle size={13} />
                          <span>Message</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet List Rows */}
          <div className="lg:hidden divide-y divide-slate-100 dark:divide-slate-800">
            {filteredRoster.map((scholar) => (
              <div
                key={scholar.id}
                onClick={() => setSelectedScholar(scholar)}
                className="p-4 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar scholar={scholar} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{scholar.name}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{scholar.email}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span className="px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400 font-bold text-[10px]">
                          {scholar.cohortName || 'Unassigned'}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-500 truncate">
                          {scholar.program || 'Rise Her Scholar'}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleMessageScholar(scholar.id);
                    }}
                    className="p-2 rounded-xl bg-blue-900 text-white shrink-0"
                    aria-label={`Message ${scholar.name}`}
                  >
                    <MessageCircle size={15} />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Building2 size={12} /> {scholar.campus || scholar.university || 'Not specified'}
                  </span>
                  {scholar.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone size={12} /> {scholar.phone}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* CARDS VIEW */
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {filteredRoster.map((scholar) => (
            <motion.div
              key={scholar.id}
              whileHover={{ y: -2 }}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm hover:shadow-md transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar scholar={scholar} />
                    <div className="min-w-0">
                      <h3 className="text-sm font-black text-slate-900 dark:text-white truncate">
                        {scholar.name}
                      </h3>
                      <p className="text-[11px] font-semibold text-blue-900 dark:text-yellow-400 truncate mt-0.5">
                        {scholar.program || 'Rise Her Scholar'}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400 font-bold text-[10px] shrink-0">
                    {scholar.cohortName || 'Unassigned'}
                  </span>
                </div>

                <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <p className="flex items-center gap-2 truncate">
                    <Building2 size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{scholar.campus || scholar.university || 'Campus not specified'}</span>
                  </p>
                  <p className="flex items-center gap-2 truncate">
                    <Mail size={13} className="text-slate-400 shrink-0" />
                    <span className="truncate">{scholar.email}</span>
                  </p>
                  <p className="flex items-center gap-2 truncate">
                    <Phone size={13} className="text-slate-400 shrink-0" />
                    <span>{scholar.phone || 'Phone not provided'}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedScholar(scholar)}
                  className="flex-1 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Eye size={13} />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMessageScholar(scholar.id)}
                  className="flex-1 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle size={13} />
                  <span>Message</span>
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      {/* Scholar Quick Profile Detail Modal */}
      <AnimatePresence>
        {selectedScholar && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedScholar(null)}
              className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="relative w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-5"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar scholar={selectedScholar} size="lg" />
                  <div className="min-w-0">
                    <h2 className="text-lg font-black text-slate-900 dark:text-white truncate">
                      {selectedScholar.name}
                    </h2>
                    <p className="text-xs font-bold text-blue-900 dark:text-yellow-400 truncate">
                      {selectedScholar.program || 'Rise Her Scholar'}
                    </p>
                    <span className="inline-flex items-center gap-1 mt-1 px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                      <Layers size={10} /> {selectedScholar.cohortName || 'Unassigned'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedScholar(null)}
                  aria-label="Close scholar profile"
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Email</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 break-all mt-0.5 block">
                    {selectedScholar.email}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Phone Number</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                    {selectedScholar.phone || 'Not provided'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Campus / University</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                    {selectedScholar.campus || selectedScholar.university || 'Not specified'}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">Year / Track</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100 mt-0.5 block">
                    {selectedScholar.yearLevel || selectedScholar.program || 'Active Scholar'}
                  </span>
                </div>
              </div>

              {selectedScholar.latestAcademic && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Award size={18} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                        Latest Academic Standing ({selectedScholar.latestAcademic.term} · {selectedScholar.latestAcademic.academicYear})
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Verdict: {selectedScholar.latestAcademic.verdict || selectedScholar.latestAcademic.status}
                      </p>
                    </div>
                  </div>
                  {selectedScholar.latestAcademic.averageScore != null && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-900 text-yellow-400 font-black text-xs shrink-0">
                      {Number(selectedScholar.latestAcademic.averageScore).toFixed(1)}%
                    </span>
                  )}
                </div>
              )}

              {selectedScholar.bio && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">About Scholar</span>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-wrap">
                    {selectedScholar.bio}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setSelectedScholar(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedScholar.id;
                    setSelectedScholar(null);
                    handleMessageScholar(id);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold shadow-sm"
                >
                  <MessageCircle size={14} />
                  <span>Message {selectedScholar.name.split(' ')[0]}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
