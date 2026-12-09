import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Edit2,
  GraduationCap,
  Layers,
  LoaderCircle,
  Mail,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import ConfirmModal from '../components/ConfirmModal';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

function getStatusMeta(status) {
  switch (status) {
    case 'Excelling':
      return {
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
        strip: 'from-emerald-500 to-teal-400',
        ring: '#34d399'
      };
    case 'Needs Attention':
      return {
        badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
        strip: 'from-rose-500 to-orange-400',
        ring: '#f87171'
      };
    case 'Just Started':
      return {
        badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
        strip: 'from-amber-400 to-yellow-400',
        ring: '#fbbf24'
      };
    default:
      return {
        badge: 'bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
        strip: 'from-[#1a365f] to-indigo-500',
        ring: '#fdc306'
      };
  }
}

function ProgressRing({ value = 0, color = '#fdc306' }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  const r = 30;
  const circ = 2 * Math.PI * r;
  const offset = circ - (pct / 100) * circ;
  return (
    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 76 76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="6.5" />
        <circle
          cx="38"
          cy="38"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-base font-black text-white tabular-nums leading-none">{pct}%</span>
        <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider text-blue-200/80">Progress</span>
      </div>
    </div>
  );
}

const inputClass =
  'w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:border-blue-900 dark:focus:border-yellow-400 focus:bg-white dark:focus:bg-slate-900 text-slate-800 dark:text-white transition';

export default function CohortsView({ currentUser, userRole }) {
  const isAdmin = userRole === 'admin';
  const isTeacher = userRole === 'teacher';

  const [cohortsList, setCohortsList] = useState([]);
  const [loadingCohorts, setLoadingCohorts] = useState(true);
  const [selectedCohort, setSelectedCohort] = useState(null);
  const [cohortSearch, setCohortSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [memberSearch, setMemberSearch] = useState('');

  // Cohort Create/Edit Modal states
  const [isCohortModalOpen, setIsCohortModalOpen] = useState(false);
  const [cohortEditing, setCohortEditing] = useState(null);
  const [cohortName, setCohortName] = useState('');
  const [cohortUniv, setCohortUniv] = useState('');
  const [cohortScholars, setCohortScholars] = useState('0');
  const [cohortProgress, setCohortProgress] = useState('0');
  const [cohortStatus, setCohortStatus] = useState('Active');

  // Cohort Members states
  const [cohortMembers, setCohortMembers] = useState([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [availableScholars, setAvailableScholars] = useState([]);

  // Add Member Modal states
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [memberModalTab, setMemberModalTab] = useState('existing'); // 'existing' | 'new'
  const [selectedScholarId, setSelectedScholarId] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberUniversity, setNewMemberUniversity] = useState('');
  const [memberActionLoading, setMemberActionLoading] = useState(false);
  const [memberError, setMemberError] = useState('');

  // Delete & Remove confirms
  const [confirmModalState, setConfirmModalState] = useState({ isOpen: false, idToDelete: null });
  const [removeMemberConfirm, setRemoveMemberConfirm] = useState({ isOpen: false, member: null });
  const [error, setError] = useState('');

  const fetchCohorts = async ({ silent = false } = {}) => {
    if (!silent) setLoadingCohorts(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/cohorts', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setCohortsList(data);
        const preselectId = sessionStorage.getItem('teacherSelectedCohortId');
        if (preselectId) {
          sessionStorage.removeItem('teacherSelectedCohortId');
          const found = data.find((c) => String(c.id) === String(preselectId));
          if (found) {
            setSelectedCohort(found);
            return;
          }
        }
        setSelectedCohort((prev) => (prev ? data.find((c) => c.id === prev.id) || null : null));
      }
    } catch (err) {
      console.error('Failed to fetch cohorts:', err);
    } finally {
      if (!silent) setLoadingCohorts(false);
    }
  };

  const fetchCohortMembers = async (cohortId, { silent = false } = {}) => {
    if (!cohortId) return;
    if (!silent) setLoadingMembers(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/admin/cohorts/${cohortId}/members`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setCohortMembers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch cohort members:', err);
    } finally {
      if (!silent) setLoadingMembers(false);
    }
  };

  const fetchAvailableScholars = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/cohorts-available-scholars', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setAvailableScholars(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch available scholars:', err);
    }
  };

  useEffect(() => {
    fetchCohorts();
  }, []);

  useEffect(() => {
    if (selectedCohort?.id) {
      fetchCohortMembers(selectedCohort.id);
    } else {
      setCohortMembers([]);
    }
  }, [selectedCohort?.id]);

  useRealtimeRefresh(['cohorts', 'program:cohorts', 'users'], () => {
    fetchCohorts({ silent: true });
    if (selectedCohort?.id) {
      fetchCohortMembers(selectedCohort.id, { silent: true });
    }
  });

  const openCohortCreate = () => {
    setCohortEditing(null);
    setCohortName('');
    setCohortUniv('');
    setCohortScholars('0');
    setCohortProgress('0');
    setCohortStatus('Active');
    setError('');
    setIsCohortModalOpen(true);
  };

  const openCohortEdit = (cohort, event) => {
    if (event) event.stopPropagation();
    setCohortEditing(cohort);
    setCohortName(cohort.name);
    setCohortUniv(cohort.university || '');
    setCohortScholars(cohort.scholars?.toString() || '0');
    setCohortProgress(cohort.progress?.toString() || '0');
    setCohortStatus(cohort.status || 'Active');
    setError('');
    setIsCohortModalOpen(true);
  };

  const handleCohortSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const token = localStorage.getItem('token');
    const url = cohortEditing ? `/api/admin/cohorts/${cohortEditing.id}` : '/api/admin/cohorts';
    const method = cohortEditing ? 'PUT' : 'POST';

    const payload = {
      name: cohortName,
      university: cohortUniv,
      scholars: parseInt(cohortScholars, 10) || 0,
      progress: parseInt(cohortProgress, 10) || 0,
      status: cohortStatus
    };

    try {
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        setIsCohortModalOpen(false);
        fetchCohorts();
      } else {
        throw new Error(data.error || 'Failed to save cohort.');
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteCohort = (id, event) => {
    if (event) event.stopPropagation();
    setConfirmModalState({ isOpen: true, idToDelete: id });
  };

  const executeDeleteCohort = async () => {
    const id = confirmModalState.idToDelete;
    if (!id) return;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`/api/admin/cohorts/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        if (selectedCohort?.id === id) setSelectedCohort(null);
        fetchCohorts();
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete cohort.');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  const openAddMemberModal = () => {
    setMemberModalTab('existing');
    setSelectedScholarId('');
    setNewMemberName('');
    setNewMemberEmail('');
    setNewMemberUniversity(selectedCohort?.university || '');
    setMemberError('');
    setIsMemberModalOpen(true);
    fetchAvailableScholars();
  };

  const handleAddMemberSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCohort?.id) return;
    setMemberError('');
    setMemberActionLoading(true);

    const token = localStorage.getItem('token');
    const payload =
      memberModalTab === 'existing'
        ? { userId: selectedScholarId }
        : { name: newMemberName, email: newMemberEmail, university: newMemberUniversity };

    if (memberModalTab === 'existing' && !selectedScholarId) {
      setMemberError('Please select a scholar from the list.');
      setMemberActionLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/admin/cohorts/${selectedCohort.id}/members`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (res.ok) {
        setIsMemberModalOpen(false);
        fetchCohortMembers(selectedCohort.id);
        fetchCohorts();
      } else {
        throw new Error(data.error || 'Failed to add member to cohort.');
      }
    } catch (err) {
      setMemberError(err.message);
    } finally {
      setMemberActionLoading(false);
    }
  };

  const executeRemoveMember = async () => {
    const member = removeMemberConfirm.member;
    if (!member || !selectedCohort?.id) return;
    const token = localStorage.getItem('token');
    try {
      const res = await fetch(`/api/admin/cohorts/${selectedCohort.id}/members/${member.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        setRemoveMemberConfirm({ isOpen: false, member: null });
        fetchCohortMembers(selectedCohort.id);
        fetchCohorts();
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to remove member.');
      }
    } catch (err) {
      alert(err.message);
    }
  };

  // Derived metrics across all cohorts
  const overviewStats = useMemo(() => {
    const totalCohorts = cohortsList.length;
    const totalScholars = cohortsList.reduce((sum, c) => sum + (Number(c.scholars) || 0), 0);
    const avgProgress = totalCohorts
      ? Math.round(cohortsList.reduce((sum, c) => sum + (Number(c.progress) || 0), 0) / totalCohorts)
      : 0;
    const excellingCount = cohortsList.filter((c) => c.status === 'Excelling' || c.status === 'Active').length;
    return { totalCohorts, totalScholars, avgProgress, excellingCount };
  }, [cohortsList]);

  const filteredCohorts = useMemo(() => {
    const q = cohortSearch.trim().toLowerCase();
    return cohortsList.filter((c) => {
      if (statusFilter !== 'ALL' && (c.status || 'Active') !== statusFilter) return false;
      if (!q) return true;
      return [c.name, c.university, c.description, c.status, `c${c.id}`]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [cohortsList, cohortSearch, statusFilter]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return cohortMembers;
    return cohortMembers.filter((member) =>
      [member.name, member.email, member.phone, member.campus, member.university, member.program, member.yearLevel]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [cohortMembers, memberSearch]);

  const selectedMeta = selectedCohort ? getStatusMeta(selectedCohort.status) : null;

  return (
    <>
      <ConfirmModal
        isOpen={confirmModalState.isOpen}
        onClose={() => setConfirmModalState({ isOpen: false, idToDelete: null })}
        onConfirm={executeDeleteCohort}
        title="Delete Cohort"
        message="Are you sure you want to delete this cohort? Associated scholars will remain active but lose their cohort assignment."
        confirmText="Delete Cohort"
      />

      <ConfirmModal
        isOpen={removeMemberConfirm.isOpen}
        onClose={() => setRemoveMemberConfirm({ isOpen: false, member: null })}
        onConfirm={executeRemoveMember}
        title="Remove Scholar from Cohort"
        message={`Remove ${removeMemberConfirm.member?.name || 'this scholar'} from ${selectedCohort?.name || 'this cohort'}?`}
        confirmText="Remove Scholar"
      />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        className="space-y-6"
      >
        {!selectedCohort ? (
          /* ================================================================
             COHORTS DIRECTORY VIEW (Overview KPIs + Filterable Modern Cards)
             ================================================================ */
          <>
            {/* Page Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
                  {isTeacher ? 'Cohorts' : 'Cohort Management'}
                </h1>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-1">
                  {isTeacher
                    ? 'Select a cohort to inspect scholar directories, attendance, and progress.'
                    : 'Organize scholars by cohort, monitor progress across campuses, and manage membership.'}
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={openCohortCreate}
                  className="rise-btn-primary inline-flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider self-start sm:self-auto"
                >
                  <Plus size={15} />
                  <span>New Cohort</span>
                </button>
              )}
            </div>

            {/* 4 Executive Summary Metrics */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Cohorts</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400">
                    <Layers size={15} />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {loadingCohorts ? '—' : overviewStats.totalCohorts}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Registered cohorts
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Scholars</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
                    <Users size={15} />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                  {loadingCohorts ? '—' : overviewStats.totalScholars}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Enrolled across cohorts
                </p>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Avg Progress</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400">
                    <BarChart3 size={15} />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-black text-blue-900 dark:text-yellow-400 tabular-nums">
                  {loadingCohorts ? '—' : `${overviewStats.avgProgress}%`}
                </p>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-blue-900 dark:bg-yellow-400 transition-all duration-500"
                    style={{ width: `${overviewStats.avgProgress}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">On Track</span>
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                    <Sparkles size={15} />
                  </span>
                </div>
                <p className="mt-2.5 text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {loadingCohorts ? '—' : overviewStats.excellingCount}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Active &amp; excelling
                </p>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
              <div className="inline-flex flex-wrap rounded-xl bg-slate-100/80 dark:bg-slate-950/60 p-1">
                {['ALL', 'Active', 'Excelling', 'Just Started', 'Needs Attention'].map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                      statusFilter === status
                        ? 'bg-[#1a365f] text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {status === 'ALL' ? `All (${cohortsList.length})` : status}
                  </button>
                ))}
              </div>

              <div className="relative md:w-72">
                <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={cohortSearch}
                  onChange={(e) => setCohortSearch(e.target.value)}
                  placeholder="Search cohort name or campus..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 pl-9 pr-3 py-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-900 dark:focus:border-yellow-400"
                />
              </div>
            </div>

            {/* Cohorts Card Grid */}
            {loadingCohorts ? (
              <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-16 text-xs font-semibold text-slate-400">
                <LoaderCircle size={18} className="animate-spin" /> Loading cohorts...
              </div>
            ) : filteredCohorts.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
                <Layers size={30} className="mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  {cohortsList.length === 0 ? 'No cohorts registered yet' : 'No cohorts match this filter'}
                </p>
                {isAdmin && cohortsList.length === 0 && (
                  <button
                    type="button"
                    onClick={openCohortCreate}
                    className="rise-btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold"
                  >
                    <Plus size={14} /> Create First Cohort
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredCohorts.map((c) => {
                  const meta = getStatusMeta(c.status);
                  return (
                    <div
                      key={c.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedCohort(c);
                        setMemberSearch('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedCohort(c);
                          setMemberSearch('');
                        }
                      }}
                      className="rise-card-interactive relative overflow-hidden rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm hover:border-blue-300 dark:hover:border-yellow-400/50 transition-all cursor-pointer flex flex-col justify-between group"
                    >
                      {/* Top Status Gradient Strip */}
                      <div className={`h-1.5 w-full bg-gradient-to-r ${meta.strip}`} />

                      <div className="p-6 space-y-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1a365f] text-yellow-400 font-black text-xs shadow-sm">
                              C{c.id}
                            </span>
                            <div className="min-w-0">
                              <h3 className="text-base font-black text-slate-900 dark:text-white tracking-tight truncate">
                                {c.name}
                              </h3>
                              <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1 truncate mt-0.5">
                                <Building2 size={11} className="shrink-0 text-slate-400" />
                                <span className="truncate">{c.university || 'Cross-Campus Hub'}</span>
                              </p>
                            </div>
                          </div>

                          <span className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${meta.badge}`}>
                            {c.status || 'Active'}
                          </span>
                        </div>

                        {c.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {c.description}
                          </p>
                        )}

                        {/* Stats Pill Row */}
                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3 py-2.5">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Scholars
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white tabular-nums">
                              <Users size={13} className="text-blue-900 dark:text-yellow-400" />
                              {c.scholars ?? 0}
                            </span>
                          </div>
                          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 px-3 py-2.5">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              Progress
                            </span>
                            <span className="mt-0.5 block text-sm font-black text-blue-900 dark:text-yellow-400 tabular-nums">
                              {c.progress ?? 0}%
                            </span>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full bg-gradient-to-r ${meta.strip} transition-all duration-500`}
                            style={{ width: `${Math.max(0, Math.min(100, Number(c.progress) || 0))}%` }}
                          />
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 px-6 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs font-black text-blue-900 dark:text-yellow-400">
                          <span>Open Cohort &amp; Members</span>
                          <ArrowRight size={14} className="transition-transform group-hover:translate-x-1" />
                        </span>

                        {isAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => openCohortEdit(c, e)}
                              title="Edit cohort"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-900 hover:bg-white dark:hover:bg-slate-800 dark:hover:text-yellow-400 transition"
                            >
                              <Edit2 size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteCohort(c.id, e)}
                              title="Delete cohort"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* ================================================================
             SELECTED COHORT FULL-WIDTH WORKSPACE (Hero + Full Member Table)
             ================================================================ */
          <div className="space-y-6">
            {/* Top Navigation Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedCohort(null);
                  setMemberSearch('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition shadow-sm"
              >
                <ArrowLeft size={14} />
                <span>All Cohorts</span>
              </button>

              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={openAddMemberModal}
                    className="rise-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                  >
                    <UserPlus size={14} />
                    <span>Add Member</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openCohortEdit(selectedCohort)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition"
                  >
                    <Edit2 size={13} />
                    <span>Edit Cohort</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCohort(selectedCohort.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/80 dark:bg-red-950/30 px-3.5 py-2 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition"
                  >
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              )}
            </div>

            {/* Executive Cohort Hero Banner */}
            <section className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1a365f] via-[#13294b] to-[#0a1830] p-6 sm:p-8 text-white shadow-xl border border-white/10">
              <div className={`h-1.5 w-full absolute top-0 left-0 bg-gradient-to-r ${selectedMeta?.strip || 'from-[#f74f22] to-[#fdc306]'}`} />
              <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-yellow-400/10 blur-3xl" />

              <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-3 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-lg bg-yellow-400 px-2.5 py-1 text-[11px] font-black text-blue-950">
                      C{selectedCohort.id}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-blue-100">
                      <CheckCircle2 size={11} /> {selectedCohort.status || 'Active'}
                    </span>
                    {selectedCohort.university && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-bold text-yellow-200">
                        <Building2 size={11} /> {selectedCohort.university}
                      </span>
                    )}
                  </div>

                  <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                    {selectedCohort.name}
                  </h1>

                  <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
                    {selectedCohort.description ||
                      'Registered scholar roster, campus assignments, and cohort-level performance overview.'}
                  </p>
                </div>

                {/* Right Metrics Cluster */}
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 sm:p-5 backdrop-blur-md shrink-0">
                  <ProgressRing value={selectedCohort.progress ?? 0} color={selectedMeta?.ring || '#fdc306'} />
                  <div className="grid grid-cols-2 gap-x-5 gap-y-2 text-xs">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">Members</p>
                      <p className="text-lg font-black text-white tabular-nums">
                        {cohortMembers.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">Attendance</p>
                      <p className="text-lg font-black text-emerald-300 tabular-nums">
                        {selectedCohort.attendance ?? 0}%
                      </p>
                    </div>
                    <div className="col-span-2 border-t border-white/10 pt-2">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200/75">Campus Hub</p>
                      <p className="text-xs font-bold text-yellow-200 truncate max-w-[180px]">
                        {selectedCohort.university || 'Cross-Campus'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Full-Width Cohort Members Directory */}
            <section className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 p-5 sm:p-6">
                <div>
                  <h2 className="text-base font-black text-slate-900 dark:text-white">
                    Enrolled Scholars ({filteredMembers.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Contact info, campus details, and academic programs for members in {selectedCohort.name}.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="relative flex-1 sm:w-64">
                    <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={memberSearch}
                      onChange={(e) => setMemberSearch(e.target.value)}
                      placeholder="Search scholar, phone, campus..."
                      className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-900 dark:focus:border-yellow-400"
                    />
                  </label>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={openAddMemberModal}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 px-3.5 py-2 text-xs font-black text-white dark:text-slate-950 transition shrink-0"
                    >
                      <Plus size={14} /> Add
                    </button>
                  )}
                </div>
              </div>

              {loadingMembers ? (
                <div className="flex items-center justify-center gap-2 py-12 text-xs font-semibold text-slate-400">
                  <LoaderCircle size={16} className="animate-spin" /> Loading cohort members...
                </div>
              ) : filteredMembers.length === 0 ? (
                <div className="p-12 text-center space-y-3">
                  <Users size={28} className="mx-auto text-slate-300 dark:text-slate-600" />
                  <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                    {cohortMembers.length === 0
                      ? 'No scholars enrolled in this cohort yet'
                      : 'No members match your search'}
                  </p>
                  {isAdmin && cohortMembers.length === 0 && (
                    <button
                      type="button"
                      onClick={openAddMemberModal}
                      className="rise-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold"
                    >
                      <UserPlus size={14} /> Add First Scholar
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Desktop Full Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 text-[10px] font-black uppercase tracking-wider text-slate-400">
                          <th className="px-6 py-3.5">Scholar</th>
                          <th className="px-4 py-3.5">Phone</th>
                          <th className="px-4 py-3.5">Campus / Institution</th>
                          <th className="px-4 py-3.5">Program / Level</th>
                          {isAdmin && <th className="px-6 py-3.5 text-right">Action</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredMembers.map((member) => (
                          <tr
                            key={member.id}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="px-6 py-3.5">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-900 text-yellow-400 font-black text-[11px] overflow-hidden shadow-sm">
                                  {member.avatarUrl ? (
                                    <img src={member.avatarUrl} alt={member.name} className="h-full w-full object-cover" />
                                  ) : (
                                    member.initials || member.name?.slice(0, 2).toUpperCase()
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-bold text-slate-900 dark:text-white truncate">{member.name}</p>
                                  <p className="text-[11px] text-slate-400 truncate">{member.email}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                              {member.phone || <span className="text-slate-400 font-normal">Not provided</span>}
                            </td>
                            <td className="px-4 py-3.5 font-semibold text-slate-700 dark:text-slate-200">
                              {member.campus || member.university || 'Not specified'}
                            </td>
                            <td className="px-4 py-3.5">
                              <span className="inline-flex rounded-lg bg-blue-50 dark:bg-blue-950/50 border border-blue-100 dark:border-blue-900/50 px-2.5 py-1 text-[11px] font-bold text-blue-900 dark:text-yellow-300">
                                {member.program || member.yearLevel || 'Rise Her Scholar'}
                              </span>
                            </td>
                            {isAdmin && (
                              <td className="px-6 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => setRemoveMemberConfirm({ isOpen: true, member })}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200/80 dark:border-red-900/50 bg-red-50/70 dark:bg-red-950/30 px-2.5 py-1.5 text-[11px] font-bold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition"
                                >
                                  <Trash2 size={12} /> Remove
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile / Tablet Cards */}
                  <div className="md:hidden p-4 space-y-3">
                    {filteredMembers.map((member) => (
                      <div
                        key={member.id}
                        className="rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 p-4 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-900 text-yellow-400 font-black text-xs overflow-hidden">
                              {member.avatarUrl ? (
                                <img src={member.avatarUrl} alt={member.name} className="h-full w-full object-cover" />
                              ) : (
                                member.initials || member.name?.slice(0, 2).toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{member.name}</p>
                              <p className="text-[11px] font-semibold text-blue-900 dark:text-yellow-400 truncate">
                                {member.program || member.yearLevel || 'Rise Her Scholar'}
                              </p>
                            </div>
                          </div>
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setRemoveMemberConfirm({ isOpen: true, member })}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition shrink-0"
                              title="Remove from cohort"
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-slate-800 pt-2.5">
                          <p className="flex items-center gap-2">
                            <Phone size={12} className="text-slate-400 shrink-0" />
                            <span>{member.phone || 'Not provided'}</span>
                          </p>
                          <p className="flex items-center gap-2 break-all">
                            <Mail size={12} className="text-slate-400 shrink-0" />
                            <span>{member.email}</span>
                          </p>
                          <p className="flex items-center gap-2">
                            <Building2 size={12} className="text-slate-400 shrink-0" />
                            <span>{member.campus || member.university || 'Not specified'}</span>
                          </p>
                          <p className="flex items-center gap-2">
                            <GraduationCap size={12} className="text-slate-400 shrink-0" />
                            <span>{member.program || member.yearLevel || 'Rise Her Scholar'}</span>
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </section>
          </div>
        )}

        {/* Cohort Create / Edit Modal */}
        <AnimatePresence>
          {isCohortModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsCohortModalOpen(false)}
                className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                className="relative bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 max-w-lg w-full max-h-[88vh] overflow-y-auto space-y-5"
              >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {cohortEditing ? 'Edit Cohort' : 'Create New Cohort'}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Configure cohort identity, campus hub, and progress status.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCohortModalOpen(false)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                  >
                    <X size={16} />
                  </button>
                </div>

                {error && (
                  <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 p-3 rounded-xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                <form onSubmit={handleCohortSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Cohort Name *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Cohort 5 - Musanze"
                      value={cohortName}
                      onChange={(e) => setCohortName(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Associated University / Campus Hub
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. University of Rwanda · CST"
                      value={cohortUniv}
                      onChange={(e) => setCohortUniv(e.target.value)}
                      className={inputClass}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                        Target Scholars
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={cohortScholars}
                        onChange={(e) => setCohortScholars(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                        Avg Progress %
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={cohortProgress}
                        onChange={(e) => setCohortProgress(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                      Cohort Status
                    </label>
                    <select
                      value={cohortStatus}
                      onChange={(e) => setCohortStatus(e.target.value)}
                      className={inputClass}
                    >
                      <option value="Active">Active</option>
                      <option value="Excelling">Excelling</option>
                      <option value="Needs Attention">Needs Attention</option>
                      <option value="Just Started">Just Started</option>
                    </select>
                  </div>

                  <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsCohortModalOpen(false)}
                      className="px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl font-bold text-xs uppercase tracking-wider transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="rise-btn-primary px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5"
                    >
                      <Plus size={13} />
                      <span>{cohortEditing ? 'Save Changes' : 'Create Cohort'}</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* Add Member To Cohort Modal */}
        <AnimatePresence>
          {isMemberModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsMemberModalOpen(false)}
                className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                className="relative bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-7 max-w-md w-full max-h-[88vh] overflow-y-auto space-y-5"
              >
                <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">Add Scholar to Cohort</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                      {selectedCohort?.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMemberModalOpen(false)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white transition"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Tab Selector */}
                <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                  <button
                    type="button"
                    onClick={() => setMemberModalTab('existing')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors ${
                      memberModalTab === 'existing'
                        ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-yellow-400 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    Existing Scholar
                  </button>
                  <button
                    type="button"
                    onClick={() => setMemberModalTab('new')}
                    className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors ${
                      memberModalTab === 'new'
                        ? 'bg-white dark:bg-slate-900 text-blue-900 dark:text-yellow-400 shadow-sm'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    Register New
                  </button>
                </div>

                {memberError && (
                  <div className="bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/60 p-3 rounded-xl text-xs font-bold flex items-center gap-2">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{memberError}</span>
                  </div>
                )}

                <form onSubmit={handleAddMemberSubmit} className="space-y-4">
                  {memberModalTab === 'existing' ? (
                    <div className="space-y-1.5">
                      <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                        Choose Scholar
                      </label>
                      <select
                        value={selectedScholarId}
                        onChange={(e) => setSelectedScholarId(e.target.value)}
                        required
                        className={inputClass}
                      >
                        <option value="">-- Select a scholar --</option>
                        {availableScholars.map((scholar) => {
                          const inThisCohort = scholar.cohortId === selectedCohort?.id;
                          return (
                            <option key={scholar.id} value={scholar.id} disabled={inThisCohort}>
                              {scholar.name} ({scholar.email}){' '}
                              {inThisCohort
                                ? '— (Already in this cohort)'
                                : scholar.cohort?.name
                                ? `— (Currently in ${scholar.cohort.name})`
                                : '— (Unassigned)'}
                            </option>
                          );
                        })}
                      </select>
                      <p className="text-[11px] text-slate-400">
                        Assigns the selected scholar directly to {selectedCohort?.name}.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                          Full Name *
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Marie Claire Uwase"
                          value={newMemberName}
                          onChange={(e) => setNewMemberName(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="e.g. marie.claire@generationrise.org"
                          value={newMemberEmail}
                          onChange={(e) => setNewMemberEmail(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider block">
                          University / Campus
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. University of Rwanda"
                          value={newMemberUniversity}
                          onChange={(e) => setNewMemberUniversity(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="p-3 bg-blue-50 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-xl text-[11px] text-slate-600 dark:text-slate-300">
                        Default temporary password:{' '}
                        <code className="font-black text-blue-900 dark:text-yellow-400">password123</code> (can be changed after sign-in).
                      </div>
                    </>
                  )}

                  <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      onClick={() => setIsMemberModalOpen(false)}
                      className="px-4 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-xl font-bold text-xs uppercase tracking-wider transition"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={memberActionLoading}
                      className="rise-btn-primary px-5 py-2 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <UserPlus size={13} />
                      <span>{memberActionLoading ? 'Adding...' : 'Add to Cohort'}</span>
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </>
  );
}
