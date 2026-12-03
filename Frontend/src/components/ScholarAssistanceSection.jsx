import React, { useMemo, useState } from 'react';
import {
  Bus,
  Home,
  Wallet,
  Laptop,
  Sparkles,
  HeartHandshake,
  ChevronRight,
  X,
  Paperclip,
  ArrowDownToLine,
  LoaderCircle,
  Clock,
  Send
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

export function classifyAssistanceBucket(supportType = '') {
  const lower = String(supportType || '').toLowerCase();
  if (/transport|commute|bus|travel|fare/.test(lower)) return 'transport';
  if (/accomm|housing|rent|hostel|lodg|dorm|room/.test(lower)) return 'accommodation';
  if (/stipend|living|allowance|food|meal|upkeep/.test(lower)) return 'stipend';
  if (/computer|laptop|hardware|device|tech|\bpc\b/.test(lower)) return 'computer';
  return 'special';
}

function formatHappenedTime(record) {
  const datePart = record.support_date
    ? new Date(`${record.support_date}T00:00:00`).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric'
      })
    : '';
  const timePart = record.created_at
    ? new Date(record.created_at).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit'
      })
    : '';
  if (datePart && timePart) return `${datePart} · ${timePart}`;
  if (record.created_at) return new Date(record.created_at).toLocaleString();
  return datePart || '—';
}

function sortByHappenedTimeDesc(list) {
  return [...list].sort((a, b) => {
    const aDate = a.support_date ? new Date(`${a.support_date}T00:00:00`).getTime() : 0;
    const bDate = b.support_date ? new Date(`${b.support_date}T00:00:00`).getTime() : 0;
    if (bDate !== aDate) return bDate - aDate;
    return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
  });
}

function StatusPill({ status }) {
  const tone =
    status === 'Disbursed' || status === 'Resolved' || status === 'Approved'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
      : status === 'In Review' || status === 'Under Review' || status === 'Pending'
      ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800'
      : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${tone}`}>
      {status || 'Disbursed'}
    </span>
  );
}

const SUPPORT_TOPICS = [
  'Transport Fees',
  'Accommodation',
  'Monthly Stipend',
  'Computer / Laptop',
  'Special Treatment',
  'Emergency / Other'
];

export default function ScholarAssistanceSection({
  records = [],
  supportRequests = [],
  isLoading = false,
  request,
  onReloadSupportRequests,
  onNotice,
  onError
}) {
  const [selectedBucket, setSelectedBucket] = useState(null);
  const [showAskModal, setShowAskModal] = useState(false);
  const [category, setCategory] = useState('Transport Fees');
  const [situation, setSituation] = useState('');
  const [problem, setProblem] = useState('');
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState('');

  const grouped = useMemo(() => {
    const buckets = {
      transport: [],
      accommodation: [],
      stipend: [],
      computer: [],
      special: [],
      non_computer: []
    };

    sortByHappenedTimeDesc(records).forEach((rec) => {
      const bucket = classifyAssistanceBucket(rec.support_type);
      buckets[bucket].push(rec);
      if (bucket !== 'computer') {
        buckets.non_computer.push(rec);
      }
    });

    const sum = (arr) => arr.reduce((acc, item) => acc + (Number(item.amount) || 0), 0);

    return {
      buckets,
      totals: {
        non_computer: sum(buckets.non_computer),
        transport: sum(buckets.transport),
        accommodation: sum(buckets.accommodation),
        stipend: sum(buckets.stipend),
        computer: sum(buckets.computer),
        special: sum(buckets.special)
      }
    };
  }, [records]);

  const cards = [
    {
      id: 'non_computer',
      label: 'Total Received (Apart from Computer)',
      shortLabel: 'Excl. Computer',
      total: grouped.totals.non_computer,
      count: grouped.buckets.non_computer.length,
      icon: HeartHandshake,
      accent: 'featured'
    },
    {
      id: 'transport',
      label: 'Total Transport Fees',
      shortLabel: 'Transport',
      total: grouped.totals.transport,
      count: grouped.buckets.transport.length,
      icon: Bus
    },
    {
      id: 'accommodation',
      label: 'Total Accommodation',
      shortLabel: 'Accommodation',
      total: grouped.totals.accommodation,
      count: grouped.buckets.accommodation.length,
      icon: Home
    },
    {
      id: 'stipend',
      label: 'Total Stipend',
      shortLabel: 'Stipend',
      total: grouped.totals.stipend,
      count: grouped.buckets.stipend.length,
      icon: Wallet
    },
    {
      id: 'computer',
      label: 'Computer',
      shortLabel: 'Computer',
      total: grouped.totals.computer,
      count: grouped.buckets.computer.length,
      icon: Laptop
    },
    {
      id: 'special',
      label: 'Special Treatment & Other',
      shortLabel: 'Special & Other',
      total: grouped.totals.special,
      count: grouped.buckets.special.length,
      icon: Sparkles
    }
  ];

  const activeCard = cards.find((c) => c.id === selectedBucket) || null;
  const activeTransactions = selectedBucket ? grouped.buckets[selectedBucket] || [] : [];

  const handleSubmitSupportRequest = async (e) => {
    e.preventDefault();
    setModalError('');
    if (situation.trim().length < 5 || problem.trim().length < 5) {
      setModalError('Please explain both your situation and your problem clearly.');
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

      setShowAskModal(false);
      setCategory('Transport Fees');
      setSituation('');
      setProblem('');
      setAttachment(null);
      if (onNotice) onNotice('Your support request has been submitted to the administration.');
      if (onReloadSupportRequests) await onReloadSupportRequests();
    } catch (err) {
      setModalError(err.message || 'Could not submit your support request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadSupportAttachment = async (item) => {
    try {
      const response = await request(`/api/program/support-requests/${item.id}/attachment`, { cache: 'no-store' });
      if (!response || typeof response.blob !== 'function') {
        throw new Error('Attachment could not be downloaded. Please try again.');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = item.attachment?.file_name || 'attachment';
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
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="hidden sm:block text-xs font-medium text-slate-500 dark:text-slate-400">
          Click any category below to inspect every transaction ordered by when it happened.
        </p>
        <button
          type="button"
          onClick={() => {
            setModalError('');
            setShowAskModal(true);
          }}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition hover:bg-blue-800 dark:bg-yellow-400 dark:text-slate-950 dark:hover:bg-yellow-300 w-full sm:w-auto sm:ml-auto"
        >
          <HeartHandshake size={15} />
          <span>Ask Support</span>
        </button>
      </div>

      {/* Compact 1-Row Summary Cards */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          <LoaderCircle size={16} className="animate-spin" /> Loading your support summary…
        </div>
      ) : (
        <div className="flex gap-2 overflow-x-auto pb-1 lg:grid lg:grid-cols-6 lg:overflow-visible lg:pb-0">
          {cards.map((card) => {
            const Icon = card.icon;
            const isSelected = selectedBucket === card.id;
            const isFeatured = card.accent === 'featured';

            return (
              <button
                key={card.id}
                type="button"
                title={card.label}
                onClick={() => setSelectedBucket(isSelected ? null : card.id)}
                aria-expanded={isSelected}
                className={`group min-w-[136px] shrink-0 lg:min-w-0 rounded-xl border p-2.5 sm:p-3 text-left transition-all ${
                  isFeatured
                    ? isSelected
                      ? 'border-yellow-400 bg-gradient-to-br from-blue-900 to-blue-950 text-white shadow-sm ring-2 ring-yellow-400/60'
                      : 'border-blue-800 bg-gradient-to-br from-blue-900 to-blue-950 text-white shadow-sm hover:shadow-md'
                    : isSelected
                    ? 'border-blue-900 bg-blue-50/60 shadow-sm ring-2 ring-blue-900/20 dark:border-yellow-400 dark:bg-slate-800/80 dark:ring-yellow-400/20'
                    : 'border-slate-200 bg-white shadow-sm hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-lg ${
                      isFeatured
                        ? 'bg-white/10 text-yellow-400'
                        : 'bg-blue-50 text-blue-900 dark:bg-slate-800 dark:text-yellow-400'
                    }`}
                  >
                    <Icon size={13} />
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-bold tabular-nums ${
                      isFeatured ? 'text-blue-200' : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    <span>{card.count}</span>
                    <ChevronRight
                      size={11}
                      className={`transition-transform ${isSelected ? 'rotate-90' : 'group-hover:translate-x-0.5'}`}
                    />
                  </span>
                </div>

                <p
                  className={`mt-2 truncate text-[10px] font-bold uppercase tracking-wider ${
                    isFeatured ? 'text-blue-200' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {card.shortLabel}
                </p>

                <p
                  className={`mt-0.5 truncate text-sm font-black tabular-nums ${
                    isFeatured ? 'text-yellow-400' : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {card.id === 'computer' && card.count > 0 && card.total === 0
                    ? 'Provided'
                    : `${card.total.toLocaleString()} RWF`}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {/* Selected Category Chronological Transaction Rows */}
      <AnimatePresence mode="wait">
        {activeCard && (
          <motion.div
            key={activeCard.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3 sm:px-5 sm:py-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                  {activeCard.label}
                </h3>
                <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                  {activeTransactions.length} transaction{activeTransactions.length === 1 ? '' : 's'} ordered by happened time
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBucket(null)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-600 transition hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              >
                <X size={13} /> Close
              </button>
            </div>

            {activeTransactions.length === 0 ? (
              <div className="p-6 text-center text-xs font-medium text-slate-500 dark:text-slate-400">
                No transactions yet.
              </div>
            ) : (
              <>
                {/* Compact Mobile Transaction Rows */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800 sm:hidden">
                  {activeTransactions.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">{tx.support_type}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {formatHappenedTime(tx)}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {Number(tx.amount) > 0
                            ? `${Number(tx.amount).toLocaleString()} ${tx.currency || 'RWF'}`
                            : 'In-Kind'}
                        </p>
                        <div className="mt-0.5">
                          <StatusPill status={tx.status} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full min-w-[640px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/40 text-[10px] font-black uppercase tracking-wider text-slate-400 dark:border-slate-800 dark:bg-slate-950/30">
                        <th className="px-5 py-3">Date &amp; Time</th>
                        <th className="px-4 py-3">Category / Description</th>
                        <th className="px-4 py-3">Channel &amp; Ref</th>
                        <th className="px-4 py-3 text-right">Amount</th>
                        <th className="px-5 py-3 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {activeTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                          <td className="whitespace-nowrap px-5 py-3.5 font-semibold text-slate-700 dark:text-slate-200">
                            <span className="inline-flex items-center gap-1.5">
                              <Clock size={12} className="text-slate-400 shrink-0" />
                              {formatHappenedTime(tx)}
                            </span>
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-bold text-slate-900 dark:text-white">{tx.support_type}</p>
                            {tx.details && (
                              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{tx.details}</p>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <p className="font-semibold text-slate-700 dark:text-slate-200">
                              {tx.disbursement_method || 'MTN Mobile Money'}
                            </p>
                            {tx.reference_number && (
                              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                                Ref: {tx.reference_number}
                              </p>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 text-right font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                            {Number(tx.amount) > 0
                              ? `${Number(tx.amount).toLocaleString()} ${tx.currency || 'RWF'}`
                              : 'In-Kind'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-right">
                            <StatusPill status={tx.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scholar's Submitted Support Requests */}
      {supportRequests.length > 0 && (
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white">My Support Requests</h3>
            <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
              Situations and requests you submitted via Ask Support.
            </p>
          </div>
          <div className="space-y-2.5">
            {supportRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-black text-slate-900 dark:text-white">{reqItem.category}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Submitted {reqItem.created_at ? new Date(reqItem.created_at).toLocaleString() : ''}
                    </p>
                  </div>
                  <StatusPill status={reqItem.status} />
                </div>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Situation
                    </span>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.situation}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Problem / Need
                    </span>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.problem}</p>
                  </div>
                </div>
                {reqItem.attachment && (
                  <button
                    type="button"
                    onClick={() => handleDownloadSupportAttachment(reqItem)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:text-blue-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  >
                    <ArrowDownToLine size={13} />
                    <span>{reqItem.attachment.file_name}</span>
                  </button>
                )}
                {reqItem.staff_notes && (
                  <div className="mt-3 rounded-xl border border-blue-100 bg-blue-50/70 p-3 text-xs text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                    <strong className="block text-[10px] uppercase tracking-wider">Administration Response</strong>
                    <p className="mt-1 whitespace-pre-wrap">{reqItem.staff_notes}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Ask Support Modal */}
      <AnimatePresence>
        {showAskModal && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ask Support"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">Ask for Support</h3>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    Explain your situation and the problem you are facing. You may attach a supporting document if needed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAskModal(false)}
                  className="rounded-xl border border-slate-200 p-1.5 text-slate-400 transition hover:text-slate-700 dark:border-slate-700 dark:hover:text-slate-200"
                  aria-label="Close Ask Support modal"
                >
                  <X size={16} />
                </button>
              </div>

              {modalError && (
                <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200">
                  {modalError}
                </div>
              )}

              <form onSubmit={handleSubmitSupportRequest} className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Support Category *
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {SUPPORT_TOPICS.map((topic) => (
                      <option key={topic} value={topic}>
                        {topic}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Explain Your Situation *
                  </span>
                  <textarea
                    required
                    minLength={5}
                    maxLength={5000}
                    rows={3}
                    value={situation}
                    onChange={(e) => setSituation(e.target.value)}
                    placeholder="Share the context of your current situation..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <label className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Describe Your Problem &amp; Support Needed *
                  </span>
                  <textarea
                    required
                    minLength={5}
                    maxLength={5000}
                    rows={3}
                    value={problem}
                    onChange={(e) => setProblem(e.target.value)}
                    placeholder="Clearly explain the specific challenge and how the foundation can help..."
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                </label>

                <div className="block">
                  <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Supporting Attachment (Optional)
                  </span>
                  <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-600 transition hover:border-blue-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                    <span className="inline-flex min-w-0 items-center gap-2">
                      <Paperclip size={14} className="shrink-0 text-slate-400" />
                      <span className="truncate">
                        {attachment ? attachment.name : 'Choose PDF, document, or photo (optional)'}
                      </span>
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.png,.jpg,.jpeg,.webp"
                      onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                  </label>
                  {attachment && (
                    <button
                      type="button"
                      onClick={() => setAttachment(null)}
                      className="mt-1.5 text-[11px] font-bold text-red-600 hover:underline dark:text-red-400"
                    >
                      Remove attachment
                    </button>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAskModal(false)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-800 disabled:opacity-50 dark:bg-yellow-400 dark:text-slate-950"
                  >
                    {submitting ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={13} />}
                    <span>{submitting ? 'Submitting...' : 'Submit Support Request'}</span>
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
