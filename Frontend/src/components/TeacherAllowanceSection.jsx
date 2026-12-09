import React, { useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  LoaderCircle,
  Paperclip,
  Receipt,
  Search,
  Send,
  Wallet,
  X
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { exportAssistancePdf } from '../utils/pdfExports';

const TEACHER_INQUIRY_TOPICS = [
  'Teaching Allowance',
  'Transport Allowance',
  'Facilitator Stipend',
  'Teaching Materials',
  'Payment Reference / Discrepancy',
  'Other Allowance Inquiry'
];

function StatusBadge({ status }) {
  const normalized = String(status || 'Disbursed').toLowerCase();
  const tone =
    ['disbursed', 'resolved', 'approved'].includes(normalized)
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
      : ['in review', 'under review', 'pending'].includes(normalized)
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
      : ['declined'].includes(normalized)
      ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800'
      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${tone}`}>
      {status || 'Disbursed'}
    </span>
  );
}

function formatDate(dateStr, fallbackCreated) {
  if (dateStr) {
    const d = new Date(`${dateStr}T00:00:00`);
    if (!Number.isNaN(d.valueOf())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
  }
  if (fallbackCreated) {
    const d = new Date(fallbackCreated);
    if (!Number.isNaN(d.valueOf())) {
      return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    }
  }
  return '—';
}

export default function TeacherAllowanceSection({
  currentUser = null,
  records = [],
  supportRequests = [],
  isLoading = false,
  request,
  onReloadSupportRequests,
  onNotice,
  onError
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [showInquiryModal, setShowInquiryModal] = useState(false);

  const [category, setCategory] = useState('Teaching Allowance');
  const [situation, setSituation] = useState('');
  const [problem, setProblem] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  // Defensive client-side guard: only ever render records belonging to the signed-in teacher
  const ownRecords = useMemo(() => {
    const list = currentUser?.id
      ? records.filter((r) => !r.beneficiary_id || String(r.beneficiary_id) === String(currentUser.id))
      : records;
    return [...list].sort((a, b) => {
      const aDate = a.support_date ? new Date(`${a.support_date}T00:00:00`).getTime() : 0;
      const bDate = b.support_date ? new Date(`${b.support_date}T00:00:00`).getTime() : 0;
      if (bDate !== aDate) return bDate - aDate;
      return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
    });
  }, [records, currentUser?.id]);

  const ownRequests = useMemo(() => {
    if (!currentUser?.id) return supportRequests;
    return supportRequests.filter((r) => !r.beneficiary_id || String(r.beneficiary_id) === String(currentUser.id));
  }, [supportRequests, currentUser?.id]);

  const totalReceived = useMemo(
    () => ownRecords.reduce((sum, rec) => sum + (Number(rec.amount) || 0), 0),
    [ownRecords]
  );

  const latestPayout = ownRecords[0] || null;

  const thisMonthTotal = useMemo(() => {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return ownRecords
      .filter((r) => String(r.support_date || r.created_at || '').startsWith(ym))
      .reduce((sum, r) => sum + (Number(r.amount) || 0), 0);
  }, [ownRecords]);

  const pendingInquiries = useMemo(
    () => ownRequests.filter((r) => r.status === 'Pending' || r.status === 'In Review').length,
    [ownRequests]
  );

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ownRecords.filter((rec) => {
      const st = rec.status || 'Disbursed';
      if (statusFilter !== 'All' && st !== statusFilter) return false;
      if (!q) return true;
      return [
        rec.support_type,
        rec.disbursement_method,
        rec.reference_number,
        rec.recipient_account,
        rec.support_date,
        rec.details
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [ownRecords, searchQuery, statusFilter]);

  const handleSubmitInquiry = async (e) => {
    e.preventDefault();
    setModalError('');
    if (situation.trim().length < 5 || problem.trim().length < 5) {
      setModalError('Please provide clear details for both fields (at least 5 characters each).');
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('category', category);
      formData.append('situation', situation.trim());
      formData.append('problem', problem.trim());
      if (attachment) {
        formData.append('attachment', attachment);
      }

      await request('/api/program/support-requests', {
        method: 'POST',
        body: formData
      });

      setShowInquiryModal(false);
      setCategory('Teaching Allowance');
      setSituation('');
      setProblem('');
      setAttachment(null);
      if (onNotice) onNotice('Your allowance inquiry has been submitted to administration.');
      if (onReloadSupportRequests) await onReloadSupportRequests();
    } catch (err) {
      setModalError(err.message || 'Could not submit your allowance inquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadAttachment = async (item) => {
    try {
      const response = await request(`/api/program/support-requests/${item.id}/attachment`, { cache: 'no-store' });
      if (!response || typeof response.blob !== 'function') {
        throw new Error('Attachment could not be downloaded.');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = item.attachment?.file_name || 'allowance-attachment';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      if (onError) onError(err.message || 'Could not download attachment.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Personal Allowance Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl bg-gradient-to-br from-[#0f2447] via-[#1a365f] to-[#0a162e] p-5 text-white shadow-md border border-blue-900/50">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-200">
              My Total Allowance
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10 text-yellow-400">
              <Wallet size={15} />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-black text-yellow-400 tabular-nums truncate">
            {isLoading ? '—' : `${totalReceived.toLocaleString()} RWF`}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-blue-200/85">
            {ownRecords.length} personal payout{ownRecords.length === 1 ? '' : 's'} · {thisMonthTotal.toLocaleString()} RWF this month
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Latest Payout
            </span>
            <Calendar size={15} className="text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2.5 text-xl font-black text-slate-900 dark:text-white tabular-nums truncate">
            {isLoading
              ? '—'
              : latestPayout
              ? `${Number(latestPayout.amount || 0).toLocaleString()} ${latestPayout.currency || 'RWF'}`
              : 'No payouts yet'}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {latestPayout
              ? `${latestPayout.support_type} · ${formatDate(latestPayout.support_date, latestPayout.created_at)}`
              : 'Awaiting first disbursement'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Payout Channel
            </span>
            <CreditCard size={15} className="text-blue-900 dark:text-yellow-400" />
          </div>
          <p className="mt-2.5 text-sm font-black text-slate-900 dark:text-white truncate">
            {latestPayout?.disbursement_method || 'MTN Mobile Money / Bank'}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {latestPayout?.recipient_account || currentUser?.phone || currentUser?.email || 'Registered teacher account'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Allowance Inquiries
            </span>
            <FileText size={15} className={pendingInquiries > 0 ? 'text-amber-500' : 'text-slate-400'} />
          </div>
          <p className="mt-2.5 text-xl font-black text-slate-900 dark:text-white tabular-nums">
            {isLoading ? '—' : pendingInquiries}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            Active · {ownRequests.length} total submitted
          </p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your payouts by type, ref #, or method..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-9 pr-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {['All', 'Disbursed', 'Approved', 'Under Review'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                  statusFilter === st
                    ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {ownRecords.length > 0 && (
            <button
              type="button"
              onClick={() => exportAssistancePdf(ownRecords)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowDownToLine size={14} /> Export Statement
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setModalError('');
              setShowInquiryModal(true);
            }}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-blue-800 dark:bg-yellow-400 dark:text-slate-950 dark:hover:bg-yellow-300"
          >
            <Receipt size={14} /> Allowance Inquiry
          </button>
        </div>
      </div>

      {/* Personal Allowance Payout Ledger */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-sm font-black text-slate-900 dark:text-white">
              My Allowance Statement
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Personal disbursements issued to {currentUser?.name || 'your account'} only.
            </p>
          </div>
          <span className="text-[11px] font-bold text-slate-400 tabular-nums">
            {filteredRecords.length} record{filteredRecords.length === 1 ? '' : 's'}
          </span>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
            <LoaderCircle size={16} className="animate-spin" /> Loading your allowance statement…
          </div>
        ) : ownRecords.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-400">
              <Wallet size={22} />
            </div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">
              No personal allowance disbursements yet
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto leading-relaxed">
              When administration records a teaching allowance or stipend payout to your account, it will appear in your personal statement here.
            </p>
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="py-10 px-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No allowance records match your filter.{' '}
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('All');
              }}
              className="font-bold text-blue-900 dark:text-yellow-400 hover:underline"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[10px] font-black uppercase tracking-wider text-slate-400">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-4">Allowance Type</th>
                    <th className="py-3 px-4">Payment Method</th>
                    <th className="py-3 px-4">Reference #</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {filteredRecords.map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="py-3.5 px-5 font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                        {formatDate(rec.support_date, rec.created_at)}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-slate-900 dark:text-white">{rec.support_type}</p>
                        {rec.details && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                            {rec.details}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-slate-700 dark:text-slate-200">
                          {rec.disbursement_method || 'MTN Mobile Money'}
                        </p>
                        {rec.recipient_account && (
                          <p className="text-[11px] text-slate-400 truncate max-w-[180px]">{rec.recipient_account}</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] font-bold text-blue-900 dark:text-yellow-400 whitespace-nowrap">
                        {rec.reference_number || '—'}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusBadge status={rec.status} />
                      </td>
                      <td className="py-3.5 px-5 text-right font-black text-emerald-600 dark:text-emerald-400 whitespace-nowrap tabular-nums">
                        {Number(rec.amount) > 0
                          ? `${Number(rec.amount).toLocaleString()} ${rec.currency || 'RWF'}`
                          : 'In-Kind'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-slate-900 dark:text-white truncate">{rec.support_type}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {formatDate(rec.support_date, rec.created_at)} · {rec.disbursement_method || 'MoMo'}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {Number(rec.amount) > 0
                          ? `${Number(rec.amount).toLocaleString()} ${rec.currency || 'RWF'}`
                          : 'In-Kind'}
                      </p>
                      <div className="mt-1">
                        <StatusBadge status={rec.status} />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/50 rounded-xl px-3 py-2">
                    <span>Ref: <strong className="font-mono text-blue-900 dark:text-yellow-400">{rec.reference_number || '—'}</strong></span>
                    {rec.recipient_account && <span className="truncate">{rec.recipient_account}</span>}
                  </div>
                  {rec.details && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{rec.details}</p>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Personal Allowance Inquiries */}
      {ownRequests.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                My Allowance Inquiries ({ownRequests.length})
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Track administration responses on your personal allowance inquiries.
              </p>
            </div>
          </div>

          <div className="space-y-3">
            {ownRequests.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-slate-900 dark:text-white">{item.category}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 inline-flex items-center gap-1 mt-0.5">
                      <Clock size={11} /> Submitted {formatDate(null, item.created_at)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </div>

                <div className="grid gap-2 sm:grid-cols-2 text-xs">
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-100 dark:border-slate-800">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Period / Context</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{item.situation}</p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2.5 border border-slate-100 dark:border-slate-800">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Details</span>
                    <p className="mt-1 text-slate-700 dark:text-slate-300 whitespace-pre-wrap">{item.problem}</p>
                  </div>
                </div>

                {item.staff_notes && (
                  <div className="rounded-lg border border-blue-200/70 bg-blue-50/60 dark:border-blue-900/50 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2">
                    <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                    <div>
                      <span className="font-black">Admin Response: </span>
                      <span>{item.staff_notes}</span>
                    </div>
                  </div>
                )}

                {item.attachment && (
                  <button
                    type="button"
                    onClick={() => handleDownloadAttachment(item)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400 transition"
                  >
                    <Paperclip size={12} /> {item.attachment.file_name}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Teacher Allowance Inquiry Modal */}
      <AnimatePresence>
        {showInquiryModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden"
            >
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Allowance Inquiry</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Send a private inquiry about your teaching allowance to administration.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInquiryModal(false)}
                  aria-label="Close modal"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-white transition"
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleSubmitInquiry} className="p-5 space-y-4">
                {modalError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 dark:border-red-900/60 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:text-red-300">
                    {modalError}
                  </div>
                )}

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Inquiry Category</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {TEACHER_INQUIRY_TOPICS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Month / Period &amp; Context</span>
                  <textarea
                    rows={2}
                    required
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                    placeholder="e.g. November 2026 teaching allowance for Cohort 2 sessions..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">Details / Question</span>
                  <textarea
                    rows={3}
                    required
                    value={problem}
                    onChange={(e) => setProblem(e.target.value)}
                    placeholder="Describe your inquiry, missing payout, or receipt question..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Supporting Document (Optional · PDF, Image, or Doc)
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                    onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                    className="w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-600 dark:text-slate-300"
                  />
                </label>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowInquiryModal(false)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2 text-xs font-bold text-white dark:text-slate-950 transition disabled:opacity-50"
                  >
                    {submitting ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={13} />}
                    <span>Submit Inquiry</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
