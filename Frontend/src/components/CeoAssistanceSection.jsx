import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  FileCheck2,
  ListChecks,
  LoaderCircle,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  XCircle
} from 'lucide-react';
import { exportAssistancePdf } from '../utils/pdfExports';
import {
  DISBURSEMENT_SECTIONS,
  SUPPORT_TYPES_BY_SECTION,
  classifySupportForSection,
  findSupportBucketMeta,
  getBucketsForSection
} from '../utils/supportCategories';

function SectionBadge({ group }) {
  const styles = {
    scholar: 'bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800/80',
    teacher: 'bg-purple-50 text-purple-800 border-purple-200/80 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/80',
    mentor: 'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/80',
    staff: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/80'
  };
  const labels = { scholar: 'Scholar', teacher: 'Teacher', mentor: 'Mentor', staff: 'Staff' };
  const key = styles[group] ? group : 'scholar';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ${styles[key]}`}>
      {labels[key]}
    </span>
  );
}

function AvatarBadge({ name, group }) {
  const tones = {
    scholar: 'bg-blue-900 text-yellow-400 dark:bg-blue-900/90 dark:text-yellow-400',
    teacher: 'bg-purple-700 text-white dark:bg-purple-900/80 dark:text-purple-200',
    mentor: 'bg-teal-700 text-white dark:bg-teal-900/80 dark:text-teal-200',
    staff: 'bg-amber-600 text-white dark:bg-amber-900/80 dark:text-amber-200'
  };
  const parts = String(name || 'U').trim().split(/\s+/);
  const initials = parts.length >= 2
    ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    : String(name || 'U').slice(0, 2).toUpperCase();
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-black text-xs shadow-sm ${tones[group] || tones.scholar}`}>
      {initials}
    </span>
  );
}

function StatusPill({ value }) {
  const label = value === 'Pending CEO Approval' ? 'Awaiting Approval' : (value || 'Disbursed');
  const tone =
    value === 'Disbursed'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80'
      : value === 'Approved'
        ? 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80'
        : value === 'Pending CEO Approval'
          ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/80'
          : value === 'Rejected'
            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/80'
            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap ${tone}`}>
      {label}
    </span>
  );
}

export default function CeoAssistanceSection({
  records = [],
  isLoading,
  isSaving,
  request,
  onReload,
  onNotice,
  onError
}) {
  const [activeSection, setActiveSection] = useState('all'); // 'all' | 'scholar' | 'teacher' | 'mentor' | 'staff'
  const [activeSupportBucket, setActiveSupportBucket] = useState('all');
  const [activeTab, setActiveTab] = useState('recipients'); // 'queue' | 'recipients' | 'log'
  const [hasAutoSelectedTab, setHasAutoSelectedTab] = useState(false);
  const [expandedPersonId, setExpandedPersonId] = useState(null);
  const [personSupportFilter, setPersonSupportFilter] = useState({});
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [ceoNoteDrafts, setCeoNoteDrafts] = useState({});
  const [submittingId, setSubmittingId] = useState(null);

  const summary = useMemo(() => {
    const bySection = {
      scholar: { total: 0, count: 0, pendingCount: 0, pendingAmount: 0 },
      teacher: { total: 0, count: 0, pendingCount: 0, pendingAmount: 0 },
      mentor: { total: 0, count: 0, pendingCount: 0, pendingAmount: 0 },
      staff: { total: 0, count: 0, pendingCount: 0, pendingAmount: 0 }
    };
    let pendingCount = 0;
    let pendingAmount = 0;
    let approvedReadyCount = 0;
    let approvedReadyAmount = 0;
    let disbursedCount = 0;
    let disbursedAmount = 0;
    let rejectedCount = 0;
    let rejectedAmount = 0;

    records.forEach((r) => {
      const grp = bySection[r.recipient_group] ? r.recipient_group : 'scholar';
      const amt = Number(r.amount) || 0;
      const status = r.status || 'Disbursed';
      bySection[grp].count += 1;

      if (status === 'Pending CEO Approval') {
        pendingCount += 1;
        pendingAmount += amt;
        bySection[grp].pendingCount += 1;
        bySection[grp].pendingAmount += amt;
      } else if (status === 'Approved') {
        approvedReadyCount += 1;
        approvedReadyAmount += amt;
        bySection[grp].total += amt;
      } else if (status === 'Rejected') {
        rejectedCount += 1;
        rejectedAmount += amt;
      } else {
        disbursedCount += 1;
        disbursedAmount += amt;
        bySection[grp].total += amt;
      }
    });

    return {
      bySection,
      pendingCount,
      pendingAmount,
      approvedReadyCount,
      approvedReadyAmount,
      disbursedCount,
      disbursedAmount,
      rejectedCount,
      rejectedAmount
    };
  }, [records]);

  // If there are pending approvals on initial load, open straight into the Pending Approvals queue
  useEffect(() => {
    if (!isLoading && !hasAutoSelectedTab) {
      setHasAutoSelectedTab(true);
      if (summary.pendingCount > 0) {
        setActiveTab('queue');
      }
    }
  }, [isLoading, hasAutoSelectedTab, summary.pendingCount]);

  const handleSectionSelect = (sectionId) => {
    setActiveSection((cur) => (cur === sectionId ? 'all' : sectionId));
    setActiveSupportBucket('all');
  };

  // Role-specific Types of Support breakdown shown when CEO selects Scholars, Teachers, Mentors, or Staff
  const activeSectionBuckets = useMemo(() => {
    if (activeSection === 'all') return [];
    const buckets = getBucketsForSection(activeSection);
    const map = {};
    buckets.forEach((b) => {
      map[b.id] = { ...b, total: 0, count: 0, pendingCount: 0 };
    });

    records.forEach((r) => {
      const grp = SUPPORT_TYPES_BY_SECTION[r.recipient_group] ? r.recipient_group : 'scholar';
      if (grp !== activeSection || r.status === 'Rejected') return;
      const bucketId = classifySupportForSection(activeSection, r.support_type);
      if (!map[bucketId]) return;
      map[bucketId].count += 1;
      if (r.status === 'Pending CEO Approval') {
        map[bucketId].pendingCount += 1;
      } else {
        map[bucketId].total += Number(r.amount) || 0;
      }
    });

    return buckets.map((b) => map[b.id]);
  }, [records, activeSection]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records
      .filter((rec) => {
        const grp = SUPPORT_TYPES_BY_SECTION[rec.recipient_group] ? rec.recipient_group : 'scholar';
        if (activeSection !== 'all' && grp !== activeSection) return false;
        if (activeSection !== 'all' && activeSupportBucket !== 'all') {
          if (classifySupportForSection(activeSection, rec.support_type) !== activeSupportBucket) return false;
        }
        if (activeTab === 'queue') {
          if (rec.status !== 'Pending CEO Approval') return false;
        } else if (statusFilter !== 'all' && (rec.status || 'Disbursed') !== statusFilter) {
          return false;
        }
        if (!q) return true;
        const haystack = [
          rec.beneficiary_name,
          rec.beneficiary_email,
          rec.beneficiary_university,
          rec.support_type,
          rec.disbursement_method,
          rec.recipient_account,
          rec.reference_number,
          rec.created_by_name,
          rec.details,
          rec.approval_notes,
          grp
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const priority = { 'Pending CEO Approval': 0, Approved: 1, Disbursed: 2, Rejected: 3 };
        const pa = priority[a.status] ?? 2;
        const pb = priority[b.status] ?? 2;
        if (pa !== pb) return pa - pb;
        return new Date(b.created_at || b.support_date) - new Date(a.created_at || a.support_date);
      });
  }, [records, activeSection, activeSupportBucket, activeTab, statusFilter, searchQuery]);

  // Only recipients who have actual payment orders (keeps CEO view focused & clutter-free)
  const recipientBreakdowns = useMemo(() => {
    const byPerson = new Map();
    const baseRecords = records.filter((rec) => {
      const grp = SUPPORT_TYPES_BY_SECTION[rec.recipient_group] ? rec.recipient_group : 'scholar';
      if (activeSection !== 'all' && grp !== activeSection) return false;
      if (activeSection !== 'all' && activeSupportBucket !== 'all') {
        if (classifySupportForSection(activeSection, rec.support_type) !== activeSupportBucket) return false;
      }
      if (statusFilter !== 'all' && (rec.status || 'Disbursed') !== statusFilter) return false;
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return [
        rec.beneficiary_name,
        rec.beneficiary_email,
        rec.beneficiary_university,
        rec.support_type,
        rec.reference_number,
        grp
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });

    baseRecords.forEach((rec) => {
      const id = rec.beneficiary_id || rec.beneficiary_name;
      const grp = SUPPORT_TYPES_BY_SECTION[rec.recipient_group] ? rec.recipient_group : 'scholar';
      if (!byPerson.has(id)) {
        const buckets = {};
        getBucketsForSection(grp).forEach((b) => {
          buckets[b.id] = { total: 0, count: 0 };
        });
        byPerson.set(id, {
          id,
          name: rec.beneficiary_name || 'Recipient',
          email: rec.beneficiary_email || '',
          university: rec.beneficiary_university || '',
          group: grp,
          buckets,
          totalApproved: 0,
          pendingCount: 0,
          pendingAmount: 0,
          items: []
        });
      }
      const entry = byPerson.get(id);
      entry.items.push(rec);
      const amt = Number(rec.amount) || 0;
      const bucketId = classifySupportForSection(entry.group, rec.support_type);
      if (rec.status === 'Pending CEO Approval') {
        entry.pendingCount += 1;
        entry.pendingAmount += amt;
        if (entry.buckets[bucketId]) entry.buckets[bucketId].count += 1;
        return;
      }
      if (rec.status === 'Rejected') return;
      if (entry.buckets[bucketId]) {
        entry.buckets[bucketId].total += amt;
        entry.buckets[bucketId].count += 1;
      }
      entry.totalApproved += amt;
    });

    return Array.from(byPerson.values()).sort((a, b) => {
      if (b.pendingCount !== a.pendingCount) return b.pendingCount - a.pendingCount;
      return b.totalApproved - a.totalApproved || a.name.localeCompare(b.name);
    });
  }, [records, activeSection, activeSupportBucket, statusFilter, searchQuery]);

  const handleDecision = async (recordId, decision) => {
    setSubmittingId(recordId);
    onError?.('');
    onNotice?.('');
    try {
      await request(`/api/program/financial-assistance/${recordId}/decision`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          approval_notes: ceoNoteDrafts[recordId] || ''
        })
      });
      onNotice?.(
        decision === 'approve'
          ? 'Payment order approved! Administration has been notified to disburse.'
          : 'Payment order rejected. Administration has been notified.'
      );
      await onReload?.();
    } catch (err) {
      onError?.(err.message || 'Could not record CEO decision.');
    } finally {
      setSubmittingId(null);
    }
  };

  const selectedSectionMeta = DISBURSEMENT_SECTIONS.find((s) => s.id === activeSection);
  const busy = isSaving || Boolean(submittingId);

  const renderOrderCard = (record, { compact = false } = {}) => {
    const isPending = record.status === 'Pending CEO Approval';
    const isApproved = record.status === 'Approved';
    const isRejected = record.status === 'Rejected';
    const isDisbursed = record.status === 'Disbursed';
    const grp = SUPPORT_TYPES_BY_SECTION[record.recipient_group] ? record.recipient_group : 'scholar';
    const bucketMeta = findSupportBucketMeta(grp, record.support_type);
    const accentBorder = isPending
      ? 'border-l-amber-400'
      : isApproved
        ? 'border-l-blue-500'
        : isRejected
          ? 'border-l-red-500'
          : 'border-l-emerald-500';
    const isThisSubmitting = submittingId === record.id;

    return (
      <div
        key={record.id}
        className={`rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 ${accentBorder} bg-white dark:bg-slate-900/95 ${
          compact ? 'p-4' : 'p-5'
        } shadow-sm space-y-3.5`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {!compact && <SectionBadge group={grp} />}
              {bucketMeta && (
                <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black ${bucketMeta.tone}`}>
                  <bucketMeta.icon size={11} />
                  {bucketMeta.label}
                </span>
              )}
              <span className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                {record.support_type}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {record.disbursement_method || 'MTN Mobile Money'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
              {!compact && (
                <>
                  Recipient: <strong className="text-slate-800 dark:text-slate-100">{record.beneficiary_name}</strong>
                  {record.beneficiary_email ? ` (${record.beneficiary_email})` : ''}
                  {' · '}
                </>
              )}
              <span>Date: {record.support_date}</span>
              {record.reference_number ? ` · Ref: ${record.reference_number}` : ''}
            </p>
          </div>

          <div className="text-right shrink-0">
            <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
              {Number(record.amount || 0).toLocaleString()} {record.currency || 'RWF'}
            </span>
            <div className="mt-1">
              <StatusPill value={record.status || 'Disbursed'} />
            </div>
          </div>
        </div>

        {/* Audit & Payment Details Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800/80 p-3 text-xs">
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Account / MoMo</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {record.recipient_account || record.beneficiary_phone || 'Not specified'}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Submitted By (Admin)</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {record.created_by_name || record.disbursed_by || 'Administration'}
            </span>
          </div>
          <div>
            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Executive Decision</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              {record.approved_by_name
                ? `${record.approved_by_name}${record.approved_at ? ` · ${new Date(record.approved_at).toLocaleDateString()}` : ''}`
                : isPending
                  ? 'Awaiting your sign-off'
                  : 'Pre-approved record'}
            </span>
          </div>
        </div>

        {record.details && (
          <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50/70 dark:bg-slate-950/40 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800">
            <strong>Admin Justification:</strong> {record.details}
          </p>
        )}

        {record.approval_notes && (
          <p className={`text-xs px-3 py-2 rounded-lg border ${
            isRejected
              ? 'bg-red-50/70 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300'
              : 'bg-blue-50/70 border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-200'
          }`}>
            <strong>Your Note:</strong> {record.approval_notes}
          </p>
        )}

        {/* Executive Approve / Reject Action Bar (for non-disbursed orders) */}
        {!isDisbursed && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              type="text"
              placeholder="Add an optional executive note for Administration..."
              value={ceoNoteDrafts[record.id] ?? record.approval_notes ?? ''}
              onChange={(e) => setCeoNoteDrafts((prev) => ({ ...prev, [record.id]: e.target.value }))}
              className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs text-slate-800 dark:text-white outline-none focus:border-blue-500 dark:focus:border-yellow-400"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={busy || isApproved}
                onClick={() => handleDecision(record.id, 'approve')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black shadow-sm disabled:opacity-50 transition"
              >
                {isThisSubmitting ? <LoaderCircle size={13} className="animate-spin" /> : <CheckCircle2 size={14} />}
                <span>{isApproved ? 'Approved' : 'Approve'}</span>
              </button>
              <button
                type="button"
                disabled={busy || isRejected}
                onClick={() => handleDecision(record.id, 'reject')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/50 text-red-700 dark:text-red-300 text-xs font-black disabled:opacity-50 transition"
              >
                <XCircle size={14} />
                <span>{isRejected ? 'Rejected' : 'Reject'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Executive Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-amber-600 dark:text-yellow-400 mb-1">
            <Crown size={13} />
            <span>CEO Financial Sign-Off</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            Payment Approvals &amp; Oversight
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Review disbursement orders submitted by Administration and authorize releases across Scholars, Teachers, Mentors, and Staff.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {summary.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setActiveTab('queue')}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-sm transition"
            >
              <Clock size={14} />
              <span>Review {summary.pendingCount} Pending</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportAssistancePdf(filteredRecords)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-600 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowDownToLine size={14} />
            <span>Export Report</span>
          </button>
        </div>
      </div>

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`text-left rounded-2xl p-4 border transition shadow-sm ${
            summary.pendingCount > 0
              ? 'border-amber-400/90 bg-gradient-to-br from-amber-50 to-amber-100/50 dark:from-amber-950/50 dark:to-slate-900 dark:border-amber-600/80'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Awaiting Your Approval
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Clock size={14} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.pendingCount}
          </p>
          <p className="mt-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-300/90 tabular-nums truncate">
            {summary.pendingAmount.toLocaleString()} RWF pending
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('log');
            setStatusFilter('Approved');
          }}
          className="text-left rounded-2xl p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-blue-300 dark:hover:border-slate-700 transition shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-400">
              Approved · To Send
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <FileCheck2 size={14} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.approvedReadyCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {summary.approvedReadyAmount.toLocaleString()} RWF authorized
          </p>
        </button>

        <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-900 via-blue-950 to-slate-950 text-white border border-blue-800/70 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-200">
              Total Disbursed
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-white/10 text-yellow-400">
              <Wallet size={14} />
            </span>
          </div>
          <p className="mt-2 text-xl sm:text-2xl font-black text-yellow-400 tabular-nums truncate">
            {summary.disbursedAmount.toLocaleString()} <span className="text-xs font-bold">RWF</span>
          </p>
          <p className="mt-0.5 text-[11px] text-blue-200/80">
            {summary.disbursedCount} paid order{summary.disbursedCount === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setActiveTab('log');
            setStatusFilter('Rejected');
          }}
          className="text-left rounded-2xl p-4 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-red-300 dark:hover:border-red-900/60 transition shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Rejected
            </span>
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-red-500/10 text-red-500">
              <XCircle size={14} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {summary.rejectedCount}
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums truncate">
            {summary.rejectedAmount.toLocaleString()} RWF declined
          </p>
        </button>
      </div>

      {/* 4 Section Spend Cards (Click any section to reveal its role-specific Types of Support) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Disbursement Sections — Select a section to inspect its support categories
          </span>
          {activeSection !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('all');
                setActiveSupportBucket('all');
              }}
              className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
            >
              Show all sections
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {DISBURSEMENT_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            const stats = summary.bySection[sec.id] || { total: 0, count: 0, pendingCount: 0 };
            const selected = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSectionSelect(sec.id)}
                className={`text-left p-4 rounded-2xl border transition-all shadow-sm ${
                  selected
                    ? 'border-blue-900 bg-blue-50/90 dark:border-yellow-400 dark:bg-blue-950/60 ring-2 ring-blue-900/15 dark:ring-yellow-400/20'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-blue-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className={`inline-flex items-center justify-center p-2 rounded-xl border ${sec.accent}`}>
                    <Icon size={15} />
                  </span>
                  {stats.pendingCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black text-amber-700 dark:text-amber-300">
                      <Clock size={10} /> {stats.pendingCount} Pending
                    </span>
                  ) : (
                    <span className="text-[11px] font-bold text-slate-400">
                      {stats.count} order{stats.count === 1 ? '' : 's'}
                    </span>
                  )}
                </div>
                <p className="mt-3 text-xs font-bold text-slate-600 dark:text-slate-300">{sec.label}</p>
                <p className="mt-0.5 text-base font-black text-slate-900 dark:text-white tabular-nums truncate">
                  {stats.total.toLocaleString()} RWF
                </p>
              </button>
            );
          })}
        </div>

        {/* Distinct Types of Support for the Selected Section */}
        {activeSection !== 'all' && activeSectionBuckets.length > 0 && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Types of Support ({selectedSectionMeta?.label})
              </span>
              {activeSupportBucket !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveSupportBucket('all')}
                  className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
                >
                  Clear type filter
                </button>
              )}
            </div>
            <div
              className={`grid grid-cols-2 gap-2.5 ${
                activeSectionBuckets.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
              }`}
            >
              {activeSectionBuckets.map((bucket) => {
                const Icon = bucket.icon;
                const selected = activeSupportBucket === bucket.id;
                return (
                  <button
                    key={bucket.id}
                    type="button"
                    onClick={() => setActiveSupportBucket((cur) => (cur === bucket.id ? 'all' : bucket.id))}
                    className={`text-left p-3.5 rounded-xl border transition-all ${
                      selected
                        ? 'border-blue-900 bg-blue-50 dark:border-yellow-400 dark:bg-blue-950/60 ring-2 ring-blue-900/15 dark:ring-yellow-400/20'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`p-1.5 rounded-lg ${bucket.tone}`}>
                        <Icon size={14} />
                      </span>
                      <span className="text-[10px] font-bold text-slate-400 tabular-nums">{bucket.count}</span>
                    </div>
                    <p className="mt-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 truncate">
                      {bucket.label}
                    </p>
                    <p className="mt-0.5 text-sm font-black text-slate-900 dark:text-white tabular-nums truncate">
                      {bucket.total.toLocaleString()} RWF
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* CEO Workspace Switcher & Search Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="inline-flex flex-wrap rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'queue'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Clock size={13} />
            <span>Pending Approvals ({summary.pendingCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recipients')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'recipients'
                ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Users size={13} />
            <span>By Recipient ({recipientBreakdowns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('log')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition ${
              activeTab === 'log'
                ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ListChecks size={13} />
            <span>Approval Log ({records.length})</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 flex-1 lg:max-w-md">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recipient, purpose, ref #..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-500 dark:focus:border-yellow-400"
            />
          </div>
          {activeTab !== 'queue' && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Pending CEO Approval">Awaiting Approval</option>
              <option value="Approved">Approved</option>
              <option value="Disbursed">Disbursed</option>
              <option value="Rejected">Rejected</option>
            </select>
          )}
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-sm text-slate-500">
          <LoaderCircle size={18} className="animate-spin" /> Loading executive records…
        </div>
      ) : activeTab === 'queue' ? (
        filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-10 text-center space-y-3">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={24} />
            </span>
            <h3 className="text-base font-black text-slate-900 dark:text-white">All Caught Up</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              There are no payment orders waiting for your approval right now. When Administration creates a new disbursement order, it will appear here immediately.
            </p>
            <div className="pt-1 flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('recipients')}
                className="rounded-xl bg-blue-900 dark:bg-yellow-400 px-4 py-2 text-xs font-black text-white dark:text-slate-950"
              >
                View Recipients ({recipientBreakdowns.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('log')}
                className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                View Approval Log
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredRecords.map((record) => renderOrderCard(record))}
          </div>
        )
      ) : activeTab === 'recipients' ? (
        recipientBreakdowns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Users size={26} className="mx-auto text-blue-900 dark:text-yellow-400" />
            <h3 className="font-black text-slate-900 dark:text-white">No disbursements in this view</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No recipients have disbursement records matching the current filter.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-3 bg-slate-50/80 dark:bg-slate-950/50 text-[10px] font-black uppercase tracking-wider text-slate-400">
              <div className="col-span-4">Recipient</div>
              <div className="col-span-2">Section</div>
              <div className="col-span-3">Types of Support</div>
              <div className="col-span-3 text-right">Total Approved</div>
            </div>

            {recipientBreakdowns.map((person) => {
              const isOpen = expandedPersonId === person.id;
              const personBuckets = getBucketsForSection(person.group);
              const selectedBucket = personSupportFilter[person.id] || 'all';
              const visibleItems =
                selectedBucket === 'all'
                  ? person.items
                  : person.items.filter(
                      (item) => classifySupportForSection(person.group, item.support_type) === selectedBucket
                    );
              const activeBuckets = personBuckets.filter(
                (b) => (person.buckets[b.id]?.total || 0) > 0 || (person.buckets[b.id]?.count || 0) > 0
              );

              return (
                <div key={person.id}>
                  <div
                    onClick={() => setExpandedPersonId((cur) => (cur === person.id ? null : person.id))}
                    className={`px-4 sm:px-5 py-4 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center cursor-pointer transition-colors ${
                      isOpen
                        ? 'bg-blue-50/40 dark:bg-slate-800/40'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    <div className="md:col-span-4 flex items-center gap-3 min-w-0">
                      <AvatarBadge name={person.name} group={person.group} />
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900 dark:text-white truncate">{person.name}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {person.email || person.university}
                        </p>
                      </div>
                    </div>

                    <div className="md:col-span-2 flex flex-wrap items-center gap-1.5">
                      <SectionBadge group={person.group} />
                      {person.pendingCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2 py-0.5 text-[10px] font-black text-amber-800 dark:text-amber-300">
                          <Clock size={10} /> {person.pendingCount} Pending
                        </span>
                      )}
                    </div>

                    <div className="md:col-span-3 flex flex-wrap items-center gap-1.5">
                      {activeBuckets.map((b) => (
                        <span
                          key={b.id}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${b.tone}`}
                        >
                          <b.icon size={11} />
                          <span>{b.label.split(' / ')[0]}</span>
                        </span>
                      ))}
                    </div>

                    <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3">
                      <div className="text-left md:text-right">
                        <span className="block text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {person.totalApproved.toLocaleString()} RWF
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400">
                          {person.items.length} order{person.items.length === 1 ? '' : 's'}
                        </span>
                      </div>
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border transition ${
                          isOpen
                            ? 'border-blue-300 dark:border-yellow-400/50 bg-blue-50 dark:bg-yellow-400/10 text-blue-900 dark:text-yellow-400'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        {isOpen ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                      </span>
                    </div>
                  </div>

                  {/* Expanded Per-Recipient Role-Specific Support Types + Orders */}
                  {isOpen && (
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 sm:px-6 py-5 space-y-4">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Types of Support — {person.name}
                          </span>
                          {selectedBucket !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setPersonSupportFilter((prev) => ({ ...prev, [person.id]: 'all' }))}
                              className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
                            >
                              Show all types
                            </button>
                          )}
                        </div>

                        <div
                          className={`grid grid-cols-2 gap-2.5 ${
                            personBuckets.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
                          }`}
                        >
                          {personBuckets.map((bucket) => {
                            const Icon = bucket.icon;
                            const stats = person.buckets[bucket.id] || { total: 0, count: 0 };
                            const active = selectedBucket === bucket.id;
                            const hasValue = stats.total > 0 || stats.count > 0;
                            return (
                              <button
                                key={bucket.id}
                                type="button"
                                onClick={() =>
                                  setPersonSupportFilter((prev) => ({
                                    ...prev,
                                    [person.id]: prev[person.id] === bucket.id ? 'all' : bucket.id
                                  }))
                                }
                                className={`text-left p-3.5 rounded-xl border transition-all ${
                                  active
                                    ? 'border-blue-900 bg-blue-50/90 dark:border-yellow-400 dark:bg-blue-950/50 ring-2 ring-blue-900/15 dark:ring-yellow-400/20'
                                    : hasValue
                                      ? 'border-slate-200 dark:border-slate-700/90 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-600 shadow-sm'
                                      : 'border-slate-200/70 dark:border-slate-800/80 bg-white/60 dark:bg-slate-900/50 opacity-75 hover:opacity-100'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-1.5">
                                  <span className={`p-1.5 rounded-lg ${bucket.tone}`}>
                                    <Icon size={14} />
                                  </span>
                                  <span className="text-[10px] font-bold text-slate-400">
                                    {stats.count} {stats.count === 1 ? 'item' : 'items'}
                                  </span>
                                </div>
                                <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-2.5 truncate">
                                  {bucket.label}
                                </p>
                                <p className="text-sm font-black text-slate-900 dark:text-white tabular-nums truncate mt-0.5">
                                  {stats.total.toLocaleString()} RWF
                                </p>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="space-y-2.5">
                        {visibleItems.map((record) => renderOrderCard(record, { compact: true }))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <ListChecks size={26} className="mx-auto text-blue-900 dark:text-yellow-400" />
          <h3 className="font-black text-slate-900 dark:text-white">No payment orders match</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Adjust the section, support type, status, or search filter to inspect other orders.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => renderOrderCard(record))}
        </div>
      )}
    </div>
  );
}
