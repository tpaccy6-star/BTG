import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Eye,
  FileText,
  LoaderCircle,
  MessageSquare,
  Paperclip,
  Plus,
  Search,
  Send,
  Trash2,
  Upload,
  Users
} from 'lucide-react';
import { motion } from 'framer-motion';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-900 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-yellow-400 dark:focus:ring-blue-950';

function StatusPill({ status }) {
  const styles =
    status === 'Reviewed'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
      : status === 'Follow-up'
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
      : 'bg-blue-50 text-blue-900 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${styles}`}>
      {status || 'Submitted'}
    </span>
  );
}

const createInitialForm = (schoolName = '') => ({
  school_name: schoolName,
  program_name: 'School Volunteering Program',
  meeting_title: '',
  meeting_date: new Date().toISOString().slice(0, 10),
  attendees_count: '',
  summary: '',
  key_outcomes: '',
  challenges: '',
  next_steps: ''
});

export default function CollaboratorReportsView({ currentUser, userRole }) {
  const isCollaborator = userRole === 'collaborator';
  const isAdmin = userRole === 'admin';

  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(() => createInitialForm(currentUser?.university || ''));
  const [attachmentFile, setAttachmentFile] = useState(null);

  const [expandedId, setExpandedId] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [schoolFilter, setSchoolFilter] = useState('ALL');
  const [feedbackDrafts, setFeedbackDrafts] = useState({});

  const loadReports = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/collaborator-reports', {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load school meeting reports.');
      setReports(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Could not load school meeting reports.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  useRealtimeRefresh(['collaborator-reports'], () => {
    if (!saving) loadReports({ silent: true });
  });

  useEffect(() => {
    if (currentUser?.university && !form.school_name) {
      setForm((prev) => ({ ...prev, school_name: currentUser.university }));
    }
  }, [currentUser?.university]);

  const handleSubmitReport = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v ?? ''));
      if (attachmentFile) fd.append('file', attachmentFile);

      const res = await fetch('/api/collaborator-reports', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit meeting report.');

      setNotice('School meeting report submitted successfully! Administrators have been notified.');
      setForm(createInitialForm(currentUser?.university || form.school_name));
      setAttachmentFile(null);
      setShowForm(false);
      setExpandedId(data.id);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not submit meeting report.');
    } finally {
      setSaving(false);
    }
  };

  const handleAdminReview = async (report, nextStatus) => {
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/collaborator-reports/${report.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          status: nextStatus,
          admin_feedback: feedbackDrafts[report.id] ?? report.admin_feedback ?? ''
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update report status.');
      setNotice(`Report marked as ${nextStatus} and collaborator notified.`);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not save review.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteReport = async (reportId) => {
    if (!window.confirm('Delete this school meeting report?')) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/collaborator-reports/${reportId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Could not delete report.');
      }
      setNotice('Meeting report deleted.');
      if (expandedId === reportId) setExpandedId(null);
      await loadReports();
    } catch (err) {
      setError(err.message || 'Could not delete report.');
    } finally {
      setSaving(false);
    }
  };

  const fetchAttachmentBlob = async (reportId) => {
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/collaborator-reports/${reportId}/attachment?format=base64`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    if (!res.ok) {
      const payload = await res.json().catch(() => null);
      throw new Error(payload?.error || 'Could not retrieve attachment.');
    }
    const payload = await res.json();
    const binary = atob(payload.data || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return {
      blob: new Blob([bytes], { type: payload.contentType || 'application/octet-stream' }),
      fileName: payload.fileName || 'report-attachment'
    };
  };

  const handleReadAttachment = async (reportId) => {
    setError('');
    try {
      const { blob } = await fetchAttachmentBlob(reportId);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      setError(err.message || 'Could not open attachment.');
    }
  };

  const handleDownloadAttachment = async (reportId) => {
    setError('');
    try {
      const { blob, fileName } = await fetchAttachmentBlob(reportId);
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      setError(err.message || 'Could not download attachment.');
    }
  };

  const uniqueSchools = useMemo(
    () => [...new Set(reports.map((r) => r.school_name).filter(Boolean))].sort(),
    [reports]
  );

  const stats = useMemo(() => {
    const totalAttendees = reports.reduce((sum, r) => sum + (Number(r.attendees_count) || 0), 0);
    const reviewed = reports.filter((r) => r.status === 'Reviewed').length;
    const pending = reports.filter((r) => r.status === 'Submitted' || r.status === 'Follow-up').length;
    return {
      total: reports.length,
      schools: uniqueSchools.length,
      totalAttendees,
      reviewed,
      pending
    };
  }, [reports, uniqueSchools]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (schoolFilter !== 'ALL' && r.school_name !== schoolFilter) return false;
      if (!q) return true;
      return [r.school_name, r.program_name, r.meeting_title, r.collaborator_name, r.summary]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [reports, searchQuery, statusFilter, schoolFilter]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="space-y-6"
    >
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-[26px] bg-gradient-to-br from-[#1a365f] via-[#13294b] to-[#0a1830] p-6 sm:p-8 text-white shadow-xl border border-white/10">
        <div className="h-1.5 w-full absolute top-0 left-0 bg-gradient-to-r from-teal-400 via-[#fdc306] to-[#f74f22]" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-400/40 bg-teal-500/20 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-teal-200">
                <Building2 size={12} /> {isCollaborator ? 'School Collaborator Portal' : 'School Volunteering Oversight'}
              </span>
              {isCollaborator && currentUser?.university && (
                <span className="inline-flex items-center rounded-full border border-yellow-400/35 bg-yellow-400/15 px-3 py-1 text-[10px] font-bold text-yellow-200">
                  Assigned School: {currentUser.university}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              {isCollaborator ? 'School Meeting Reports' : 'Collaborator School Reports'}
            </h1>
            <p className="text-xs sm:text-sm text-blue-100/85 leading-relaxed">
              {isCollaborator
                ? 'Submit meeting summaries, student attendance numbers, outcomes, and school needs from your volunteering program.'
                : 'Review meeting reports submitted by collaborators volunteering across partner schools and share follow-up feedback.'}
            </p>
          </div>

          {(isCollaborator || isAdmin) && (
            <button
              type="button"
              onClick={() => setShowForm((v) => !v)}
              className="rise-btn-gold inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-xs font-black uppercase tracking-wider self-start lg:self-auto shrink-0"
            >
              <Plus size={15} />
              <span>{showForm ? 'Close Report Form' : 'Submit Meeting Report'}</span>
            </button>
          )}
        </div>
      </section>

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Total Reports</span>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">{stats.total}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            {isCollaborator ? 'Submitted by you' : `Across ${stats.schools} school${stats.schools === 1 ? '' : 's'}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Students Reached</span>
          <p className="mt-2 text-2xl font-black text-blue-900 dark:text-yellow-400 tabular-nums">{stats.totalAttendees}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Cumulative attendees</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Reviewed</span>
          <p className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400 tabular-nums">{stats.reviewed}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Approved by admin</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm">
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Pending Review</span>
          <p className="mt-2 text-2xl font-black text-amber-600 dark:text-amber-400 tabular-nums">{stats.pending}</p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">Awaiting feedback</p>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/50 dark:bg-red-950/40 px-4 py-3 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 dark:border-emerald-900/50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Submit New School Meeting Report Form */}
      {showForm && (
        <form
          onSubmit={handleSubmitReport}
          className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-7 shadow-sm space-y-5"
        >
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h2 className="text-base font-black text-slate-900 dark:text-white">
              New School Volunteering Meeting Report
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Document your volunteering visit, meeting outcomes, challenges observed at the school, and next steps.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">School Name *</span>
              <input
                type="text"
                required
                placeholder="e.g. Lycee de Kigali"
                value={form.school_name}
                onChange={(e) => setForm((p) => ({ ...p, school_name: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Volunteering Program *</span>
              <input
                type="text"
                required
                placeholder="e.g. Girls Leadership & STEM Club"
                value={form.program_name}
                onChange={(e) => setForm((p) => ({ ...p, program_name: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Meeting Title *</span>
              <input
                type="text"
                required
                placeholder="e.g. Monthly Mentorship & Career Workshop"
                value={form.meeting_title}
                onChange={(e) => setForm((p) => ({ ...p, meeting_title: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Meeting Date *</span>
              <input
                type="date"
                required
                value={form.meeting_date}
                onChange={(e) => setForm((p) => ({ ...p, meeting_date: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Students / Attendees Count</span>
              <input
                type="number"
                min="0"
                placeholder="e.g. 35"
                value={form.attendees_count}
                onChange={(e) => setForm((p) => ({ ...p, attendees_count: e.target.value }))}
                className={inputClass}
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Attachment (Attendance Sheet / Photo / PDF)
              </span>
              <input
                type="file"
                accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.webp"
                onChange={(e) => setAttachmentFile(e.target.files?.[0] || null)}
                className={inputClass}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
              Meeting Summary &amp; Activities Conducted *
            </span>
            <textarea
              required
              rows={3}
              placeholder="Describe what happened during the school meeting, topics covered, and student engagement..."
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              className={inputClass}
            />
          </label>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Key Outcomes / Highlights</span>
              <textarea
                rows={3}
                placeholder="Positive breakthroughs, student participation, milestones..."
                value={form.key_outcomes}
                onChange={(e) => setForm((p) => ({ ...p, key_outcomes: e.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Challenges &amp; School Needs</span>
              <textarea
                rows={3}
                placeholder="Resource gaps, scheduling issues, or support needed..."
                value={form.challenges}
                onChange={(e) => setForm((p) => ({ ...p, challenges: e.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Planned Next Steps</span>
              <textarea
                rows={3}
                placeholder="Follow-up activities for the next school visit..."
                value={form.next_steps}
                onChange={(e) => setForm((p) => ({ ...p, next_steps: e.target.value }))}
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="rise-btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black uppercase tracking-wider disabled:opacity-50"
            >
              {saving ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
              <span>Submit Report</span>
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100/80 dark:bg-slate-950/60 p-1">
            {['ALL', 'Submitted', 'Reviewed', 'Follow-up'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition ${
                  statusFilter === st
                    ? 'bg-[#1a365f] text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {st === 'ALL' ? `All (${reports.length})` : st}
              </button>
            ))}
          </div>

          {!isCollaborator && uniqueSchools.length > 1 && (
            <select
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="ALL">All Schools ({uniqueSchools.length})</option>
              {uniqueSchools.map((sc) => (
                <option key={sc} value={sc}>{sc}</option>
              ))}
            </select>
          )}
        </div>

        <div className="relative md:w-72">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search school, meeting, collaborator..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/60 pl-9 pr-3 py-2 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-900 dark:focus:border-yellow-400"
          />
        </div>
      </div>

      {/* Reports List */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 py-14 text-xs font-semibold text-slate-400">
          <LoaderCircle size={18} className="animate-spin" /> Loading school meeting reports...
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
          <ClipboardList size={30} className="mx-auto text-slate-300 dark:text-slate-600" />
          <p className="text-sm font-black text-slate-800 dark:text-white">No school meeting reports yet</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            {isCollaborator
              ? 'Click "Submit Meeting Report" above to log your first volunteering session report from your assigned school.'
              : 'Meeting reports submitted by school collaborators will appear here for review.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((report) => {
            const expanded = expandedId === report.id;
            return (
              <article
                key={report.id}
                className="rounded-3xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800 px-2.5 py-0.5 text-[10px] font-black text-teal-800 dark:text-teal-300">
                        <Building2 size={11} /> {report.school_name}
                      </span>
                      <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {report.program_name}
                      </span>
                      <StatusPill status={report.status} />
                    </div>

                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {report.meeting_title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-medium">
                      <span className="inline-flex items-center gap-1">
                        <Calendar size={13} /> {report.meeting_date}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users size={13} /> {report.attendees_count} attendees
                      </span>
                      {!isCollaborator && (
                        <span className="font-semibold text-slate-700 dark:text-slate-200">
                          By: {report.collaborator_name}
                        </span>
                      )}
                      {report.attachment && (
                        <span className="inline-flex items-center gap-1 text-blue-900 dark:text-yellow-400 font-semibold">
                          <Paperclip size={12} /> {report.attachment.file_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : report.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#1a365f] hover:bg-[#23477a] dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2 text-xs font-black text-white dark:text-slate-950 transition"
                    >
                      <span>{expanded ? 'Hide Details' : 'View Report'}</span>
                      {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-5 sm:p-6 space-y-5">
                    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Meeting Summary</p>
                      <p className="text-sm text-slate-800 dark:text-slate-100 whitespace-pre-wrap leading-relaxed">
                        {report.summary}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Key Outcomes</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {report.key_outcomes || 'Not specified'}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-amber-600 dark:text-amber-400">Challenges &amp; School Needs</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {report.challenges || 'None reported'}
                        </p>
                      </div>
                      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
                        <p className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-400">Next Steps</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                          {report.next_steps || 'Not specified'}
                        </p>
                      </div>
                    </div>

                    {report.attachment && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <FileText size={16} className="text-blue-900 dark:text-yellow-400 shrink-0" />
                          <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {report.attachment.file_name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleReadAttachment(report.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition"
                          >
                            <Eye size={13} /> Read
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadAttachment(report.id)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs font-bold text-blue-900 dark:text-yellow-400 hover:border-blue-400 transition"
                          >
                            <ArrowDownToLine size={13} /> Download
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Admin Feedback Display (for Collaborator) */}
                    {report.admin_feedback && !isAdmin && (
                      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-1">
                        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                          <MessageSquare size={12} /> Admin Review Feedback
                          {report.reviewed_by_name ? ` · ${report.reviewed_by_name}` : ''}
                        </p>
                        <p className="text-xs text-emerald-950 dark:text-emerald-100 whitespace-pre-wrap">
                          {report.admin_feedback}
                        </p>
                      </div>
                    )}

                    {/* Admin Review Controls */}
                    {isAdmin && (
                      <div className="rounded-2xl border border-blue-200/80 dark:border-blue-900/60 bg-white dark:bg-slate-900 p-4 space-y-3">
                        <p className="text-xs font-black text-slate-800 dark:text-white">Admin Review &amp; Feedback</p>
                        <textarea
                          rows={2}
                          placeholder="Write feedback or follow-up guidance for the school collaborator..."
                          value={feedbackDrafts[report.id] ?? report.admin_feedback ?? ''}
                          onChange={(e) => setFeedbackDrafts((prev) => ({ ...prev, [report.id]: e.target.value }))}
                          className={inputClass}
                        />
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleAdminReview(report, 'Reviewed')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs font-black text-white transition disabled:opacity-50"
                            >
                              <CheckCircle2 size={13} /> Mark Reviewed
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => handleAdminReview(report, 'Follow-up')}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 px-4 py-2 text-xs font-black text-white transition disabled:opacity-50"
                            >
                              Request Follow-up
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteReport(report.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Collaborator Delete for unreviewed report */}
                    {isCollaborator && report.status !== 'Reviewed' && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleDeleteReport(report.id)}
                          className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                        >
                          <Trash2 size={13} /> Delete Report
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </motion.div>
  );
}
