import { useCallback, useEffect, useMemo, useState } from 'react';
import AcademicResultsSection from '../components/AcademicResultsSection';
import ScholarAssistanceSection from '../components/ScholarAssistanceSection';
import TeacherAllowanceSection from '../components/TeacherAllowanceSection';
import TeacherMentorshipSection from '../components/TeacherMentorshipSection';
import { exportAssistancePdf } from '../utils/pdfExports';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import {
  ArrowDownToLine,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Construction,
  HeartHandshake,
  LoaderCircle,
  MessageCircle,
  Sparkles,
  Users,
} from 'lucide-react';

const views = [
  { id: 'academic-results', label: 'Academic results', icon: BookOpen },
  { id: 'friendly-weeks', label: 'Friendly Weeks', icon: Users },
  { id: 'courses', label: 'Courses', icon: BookOpen },
  { id: 'assistance', label: 'Support & assistance', icon: HeartHandshake },
];

const endpoints = {
  'academic-results': '/api/program/academic-results',
  'friendly-weeks': '/api/program/friendly-weeks',
  assistance: '/api/program/financial-assistance',
};

const titles = {
  'academic-results': ['Academic results', 'Record multi-module transcripts with marks out of 100, credits per module, weighted averages, and filtered reports.'],
  'friendly-weeks': ['Friendly Weeks', 'Automatic weekly cohort pairings every Monday — every scholar pairs with all cohort peers before any pair repeats, with no manual confirmation required.'],
  courses: ['Courses', 'Access scheduled online and face-to-face courses, join live classrooms, review materials, and submit assignments.'],
  mentorship: ['Mentorship', 'Schedule and host online mentorship sessions with your assigned mentees, share materials, track attendance, and give assignment feedback.'],
  assistance: ['Support & Assistance', 'View support totals by category, inspect transaction timelines, and request assistance when needed.'],
};

const emptyForms = {
  'friendly-weeks': { beneficiary_one_id: '', beneficiary_two_id: '', week_start: '', notes: '', focus: 'all', cohort_id: '' },
  assistance: {
    beneficiary_id: '',
    support_type: 'Transport Fees',
    amount: '',
    currency: 'RWF',
    support_date: new Date().toISOString().slice(0, 10),
    disbursement_method: 'MTN Mobile Money',
    recipient_account: '',
    reference_number: '',
    disbursed_by: 'Generation Rise Foundation',
    status: 'Disbursed',
    details: ''
  },
};

function messageFrom(payload, fallback) {
  return payload?.detail || payload?.error || fallback;
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
      {children}
    </label>
  );
}

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-950';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';
const quietButtonClass = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:text-blue-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

function Status({ value }) {
  const tone = value === 'Reviewed' || value === 'Completed' || value === 'Confirmed' || value === 'Delivered' || value === 'Resolved' || value === 'Disbursed'
    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
    : value === 'Follow-up' || value === 'Requested' || value === 'Pending' || value === 'In Review'
      ? 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
      : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300';
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-black ${tone}`}>{value || 'Pending'}</span>;
}

function RecordCard({ title, subtitle, status, badge, children }) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold text-slate-900 dark:text-white">{title}</h3>
            {badge && (
              <span className="rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[10px] font-bold text-blue-900 dark:border-blue-800 dark:bg-blue-950 dark:text-yellow-400">
                {badge}
              </span>
            )}
          </div>
          {subtitle && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {status && <Status value={status} />}
      </div>
      {children && <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">{children}</div>}
    </article>
  );
}

function ScholarSelect({ name, label, value, scholars, exclude, allowAll, onChange }) {
  return (
    <Field label={label}>
      <select className={inputClass} value={value || ''} onChange={(event) => onChange(name, event.target.value)}>
        <option value="">Select a scholar</option>
        {allowAll && <option value="ALL">All Scholars (Bulk Disbursement)</option>}
        {scholars.filter((person) => person.id !== exclude).map((person) => (
          <option key={person.id} value={person.id}>
            {person.full_name || person.name} · {person.university || 'University of Rwanda'} ({person.email})
          </option>
        ))}
      </select>
    </Field>
  );
}

export default function ProgramWorkspace({
  currentView,
  setCurrentView,
  userRole,
  currentUser = null,
  onOpenSidebarLevels = null,
  onJoinLiveSession = null,
}) {
  const isTeacher = userRole === 'teacher';
  const availableViews = useMemo(() => {
    if (userRole === 'teacher') {
      return [
        { id: 'courses', label: 'Courses', icon: BookOpen },
        { id: 'assistance', label: 'Allowance', icon: HeartHandshake },
      ];
    }
    if (userRole === 'mentor') {
      return [
        { id: 'mentorship', label: 'Mentorship', icon: HeartHandshake },
      ];
    }
    return views;
  }, [userRole]);
  const defaultView = isTeacher ? 'courses' : userRole === 'mentor' ? 'mentorship' : 'academic-results';
  const activeView = availableViews.some((view) => view.id === currentView) ? currentView : defaultView;
  const isScholar = userRole === 'scholar' || userRole === 'beneficiary';
  const isCeo = userRole === 'ceo';
  const isStaff = ['mentor', 'teacher', 'admin', 'staff'].includes(userRole);
  const canViewOversight = isStaff || isCeo;

  const [records, setRecords] = useState([]);
  const [supportRequests, setSupportRequests] = useState([]);
  const [scholars, setScholars] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [assistanceAudience, setAssistanceAudience] = useState('all'); // 'all' | 'scholar' | 'teacher'
  const [recipientType, setRecipientType] = useState('scholar'); // 'scholar' | 'teacher'
  const [cohorts, setCohorts] = useState([]);
  const [cohortCycleReport, setCohortCycleReport] = useState([]);
  const [form, setForm] = useState(() => ({ ...emptyForms.assistance }));
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [staffNoteDrafts, setStaffNoteDrafts] = useState({});

  const token = localStorage.getItem('token');
  const request = useCallback(async (url, options = {}) => {
    const headers = { Authorization: `Bearer ${token}`, ...(options.headers || {}) };
    if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, { ...options, headers });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(messageFrom(payload, `Request failed (${response.status}).`));
    }
    if (response.status === 204) return null;
    const type = response.headers.get('content-type') || '';
    return type.includes('application/json') ? response.json() : response;
  }, [token]);

  const loadSupportRequests = useCallback(async () => {
    try {
      const items = await request('/api/program/support-requests');
      setSupportRequests(Array.isArray(items) ? items : []);
    } catch {
      setSupportRequests([]);
    }
  }, [request]);

  const loadData = useCallback(async () => {
    if (activeView === 'mentorship' || activeView === 'courses') {
      setIsLoading(false);
      setRecords([]);
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const data = await request(endpoints[activeView]);
      setRecords(Array.isArray(data) ? data : []);

      if (activeView === 'assistance') {
        await loadSupportRequests();
      } else {
        setSupportRequests([]);
      }

      if (canViewOversight && !isTeacher && ['friendly-weeks', 'assistance', 'academic-results'].includes(activeView)) {
        try {
          const res = await request('/api/program/beneficiaries');
          if (Array.isArray(res) && res.length > 0) {
            setScholars(res);
          } else {
            const users = await request('/api/users');
            setScholars(Array.isArray(users) ? users.filter((u) => u.role === 'scholar') : []);
          }
        } catch {
          try {
            const users = await request('/api/users');
            setScholars(Array.isArray(users) ? users.filter((u) => u.role === 'scholar') : []);
          } catch {
            setScholars([]);
          }
        }
        if (activeView === 'assistance' && ['admin', 'ceo'].includes(userRole)) {
          try {
            const users = await request('/api/users');
            setTeachers(Array.isArray(users) ? users.filter((u) => u.role === 'teacher') : []);
          } catch {
            setTeachers([]);
          }
        } else {
          setTeachers([]);
        }
      } else {
        setScholars([]);
        setTeachers([]);
      }

      if (isStaff && activeView === 'friendly-weeks') {
        try {
          const cohortList = await request('/api/program/cohorts');
          setCohorts(Array.isArray(cohortList) ? cohortList : []);
        } catch {
          setCohorts([]);
        }
      } else {
        setCohorts([]);
      }
    } catch (loadError) {
      setError(loadError.message || 'Could not load program data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeView, isStaff, isTeacher, userRole, canViewOversight, request, loadSupportRequests]);

  useEffect(() => {
    setForm({ ...(emptyForms[activeView] || {}) });
    setShowForm(false);
    setNotice('');
    setCohortCycleReport([]);
    loadData();
  }, [activeView, loadData]);

  const realtimeTags = useMemo(() => {
    if (activeView === 'academic-results') return ['academic-results', 'academic-templates'];
    if (activeView === 'friendly-weeks') return ['friendly-weeks', 'cohorts'];
    if (activeView === 'assistance') return ['financial-assistance', 'support-requests'];
    return [];
  }, [activeView]);

  useRealtimeRefresh(realtimeTags, () => loadData(), {
    enabled: realtimeTags.length > 0 && !isSaving
  });

  const navigate = (viewId) => {
    setCurrentView(viewId);
    window.location.hash = `#/${viewId}`;
  };

  const setField = (name, value) => setForm((current) => ({ ...current, [name]: value }));

  const submit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = { ...form };
      if (activeView === 'assistance') {
        payload.amount = payload.amount === '' ? 0 : Number(payload.amount);
        if (isScholar) delete payload.beneficiary_id;
        if (isStaff && !payload.beneficiary_id) {
          payload.beneficiary_id = recipientType === 'teacher' ? teachers[0]?.id : scholars[0]?.id;
        }
      }
      await request(endpoints[activeView], {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice('Your program record was saved.');
      setForm({ ...(emptyForms[activeView] || {}) });
      setShowForm(false);
      await loadData();
    } catch (saveError) {
      setError(saveError.message || 'Could not save this record.');
    } finally {
      setIsSaving(false);
    }
  };

  const changeStatus = async (url, body, successMessage) => {
    setIsSaving(true);
    setError('');
    try {
      await request(url, { method: 'PATCH', body: JSON.stringify(body) });
      setNotice(successMessage);
      await loadData();
    } catch (statusError) {
      setError(statusError.message || 'Could not update this record.');
    } finally {
      setIsSaving(false);
    }
  };

  const generatePairings = async () => {
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await request('/api/program/friendly-weeks/ai-generate', {
        method: 'POST',
        body: JSON.stringify({
          week_start: form.week_start || undefined,
          cohort_id: form.cohort_id || undefined,
          focus: form.focus || 'all',
          auto_save: true,
        }),
      });
      setCohortCycleReport(Array.isArray(res?.cohorts) ? res.cohorts : []);
      setNotice(`Generated ${res?.saved_count || 0} cohort round-robin Friendly Week pairing(s).`);
      await loadData();
    } catch (pairingError) {
      setError(pairingError.message || 'Could not generate pairings.');
    } finally {
      setIsSaving(false);
    }
  };

  const downloadAttachment = async (file) => {
    setError('');
    try {
      const response = await request(`/api/program/attachments/${file.id}/download`, { cache: 'no-store' });
      if (!response || typeof response.blob !== 'function') {
        throw new Error('Attachment could not be downloaded. Please try again.');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = file.file_name;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (downloadError) {
      setError(downloadError.message || 'Could not download attachment.');
    }
  };

  const downloadSupportRequestAttachment = async (item) => {
    setError('');
    try {
      const response = await request(`/api/program/support-requests/${item.id}/attachment`, { cache: 'no-store' });
      if (!response || typeof response.blob !== 'function') {
        throw new Error('Attachment could not be downloaded. Please try again.');
      }
      const blobUrl = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = item.attachment?.file_name || 'support-attachment';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (downloadError) {
      setError(downloadError.message || 'Could not download attachment.');
    }
  };

  const title = useMemo(() => {
    if (activeView === 'assistance' && isTeacher) {
      return ['My Allowance', 'View your personal teaching allowance disbursements, payment references, and allowance inquiries.'];
    }
    if (activeView === 'courses' && isTeacher) {
      return ['Courses', 'Plan online and face-to-face courses across cohorts, upload materials, track attendance, and give assignment feedback.'];
    }
    if (activeView === 'courses' && !isScholar) {
      return ['Courses', 'Oversee online and face-to-face courses across cohorts, upload materials, track attendance, and review assignment feedback.'];
    }
    if (activeView === 'mentorship' && userRole === 'mentor') {
      return ['Mentorship', 'Schedule and host online mentorship sessions with your assigned mentees, upload materials, track attendance, and share feedback.'];
    }
    if (activeView === 'academic-results') {
      return isStaff
        ? ['Academic Results Report', 'View all scholars’ marks across campuses, filter and search all tables, and review module credits.']
        : ['My Academic Results', 'Submit your semester modules (marks out of 100) and click any submitted row to inspect full details.'];
    }
    if (activeView === 'assistance' && !isScholar) {
      return ['Financial Support & Requests', 'Record scholar disbursements across categories and respond to scholar support requests.'];
    }
    return titles[activeView];
  }, [activeView, isStaff, isScholar, isTeacher, userRole]);

  return (
    <section className="mx-auto w-full min-w-0 max-w-7xl">
      <div className="mb-4 sm:mb-6">
        <p className="hidden sm:block text-[10px] font-black uppercase tracking-[0.12em] text-blue-800 dark:text-yellow-400 sm:text-xs sm:tracking-[0.2em]">
          RISE HER · Generation Rise Foundation
        </p>
        <div className="sm:mt-2 flex flex-wrap items-end justify-between gap-2 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white sm:text-3xl">{title[0]}</h1>
            <p className="hidden sm:block mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 dark:text-slate-400">{title[1]}</p>
          </div>
        </div>
      </div>

      {/* Breadcrumb bar */}
      <nav aria-label="Program breadcrumb" className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 sm:px-4 sm:py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-xs font-bold min-w-0">
          <span className="text-slate-500 dark:text-slate-400">Program Suite</span>
          <ChevronRight size={14} className="text-slate-300 dark:text-slate-600 shrink-0" />
          <span className="text-blue-900 dark:text-yellow-400 truncate">
            {availableViews.find((v) => v.id === activeView)?.label || 'Academic results'}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenSidebarLevels && (
            <button
              type="button"
              onClick={onOpenSidebarLevels}
              className="rise-link-pill"
            >
              <span>All Sections</span>
              <ChevronRight size={13} />
            </button>
          )}
        </div>
      </nav>

      {error && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">{error}</div>}
      {notice && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200">{notice}</div>}

      {activeView === 'mentorship' || activeView === 'courses' ? (
        <TeacherMentorshipSection
          userRole={userRole}
          currentUser={currentUser}
          request={request}
          onJoinLiveSession={onJoinLiveSession}
          onNotice={(msg) => {
            setError('');
            setNotice(msg);
          }}
          onError={(msg) => {
            setNotice('');
            setError(msg);
          }}
        />
      ) : activeView === 'academic-results' ? (
        <AcademicResultsSection
          records={records}
          scholars={scholars}
          currentUser={currentUser}
          isStaff={canViewOversight}
          readOnly={isCeo}
          isLoading={isLoading}
          isSaving={isSaving}
          request={request}
          onReload={loadData}
          onDownloadAttachment={downloadAttachment}
          onNotice={(message) => {
            setError('');
            setNotice(message);
          }}
          onError={(message) => {
            setNotice('');
            setError(message);
          }}
        />
      ) : activeView === 'assistance' && isScholar ? (
        <ScholarAssistanceSection
          records={records}
          supportRequests={supportRequests}
          isLoading={isLoading}
          request={request}
          onReloadSupportRequests={loadSupportRequests}
          onNotice={(message) => {
            setError('');
            setNotice(message);
          }}
          onError={(message) => {
            setNotice('');
            setError(message);
          }}
        />
      ) : activeView === 'assistance' && isTeacher ? (
        <TeacherAllowanceSection
          currentUser={currentUser}
          records={records}
          supportRequests={supportRequests}
          isLoading={isLoading}
          request={request}
          onReloadSupportRequests={loadSupportRequests}
          onNotice={(message) => {
            setError('');
            setNotice(message);
          }}
          onError={(message) => {
            setNotice('');
            setError(message);
          }}
        />
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            {((userRole === 'admin' && activeView === 'assistance') ||
              (isStaff && activeView === 'friendly-weeks')) && (
                <button type="button" onClick={() => setShowForm((value) => !value)} className={buttonClass}>
                  {activeView === 'friendly-weeks' ? 'Manual Pairing' : 'Record Support'}
                </button>
              )}
            {isStaff && activeView === 'friendly-weeks' && (
              <>
                <select
                  aria-label="Filter cohort for Friendly Week generation"
                  value={form.cohort_id || ''}
                  onChange={(e) => setField('cohort_id', e.target.value)}
                  className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <option value="">All Cohorts</option>
                  {cohorts.map((cohort) => (
                    <option key={cohort.id} value={cohort.id}>
                      {cohort.name} ({cohort.members?.length || 0} scholars)
                    </option>
                  ))}
                </select>
                <button type="button" onClick={generatePairings} disabled={isSaving} className={quietButtonClass}>
                  <Sparkles size={15} /> Pre-Generate Next Week
                </button>
              </>
            )}
            {activeView === 'assistance' && (
              <button type="button" onClick={() => exportAssistancePdf(records)} className={quietButtonClass}>
                <ArrowDownToLine size={15} /> Export PDF
              </button>
            )}
          </div>

          {activeView === 'friendly-weeks' && (
            <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-gradient-to-r from-emerald-50/80 via-white to-blue-50/60 dark:from-emerald-950/30 dark:via-slate-900 dark:to-blue-950/20 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 size={16} />
                </span>
                <div>
                  <p className="text-xs font-black uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                    Automatic Weekly Pairing Active
                  </p>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                    New cohort pairings are created and activated automatically every Monday with no confirmation needed.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 px-3 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300 self-start sm:self-center shrink-0">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Auto-Confirmed Weekly
              </span>
            </div>
          )}

          {activeView === 'friendly-weeks' && cohortCycleReport.length > 0 && (
            <div className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
              <p className="text-xs font-black uppercase tracking-wider text-blue-900 dark:text-yellow-400">
                Cohort Round-Robin Cycle Progress
              </p>
              <div className="mt-2.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {cohortCycleReport.map((item) => (
                  <div
                    key={item.cohort_id ?? item.cohort_name}
                    className="rounded-xl border border-blue-200/70 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="font-black text-slate-900 dark:text-white">{item.cohort_name}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Cycle {item.cycle} · {item.completed_pairs_after}/{item.total_possible_pairs} unique pairs completed
                    </p>
                    {item.bye_scholar && (
                      <p className="mt-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                        Rotating bye this week: {item.bye_scholar}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {showForm && (
            <form onSubmit={submit} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="grid gap-4 sm:grid-cols-2">
                {activeView === 'friendly-weeks' && <>
                  <ScholarSelect name="beneficiary_one_id" label="First scholar" value={form.beneficiary_one_id} scholars={scholars} onChange={setField} />
                  <ScholarSelect name="beneficiary_two_id" label="Second scholar (same cohort)" value={form.beneficiary_two_id} scholars={scholars} exclude={form.beneficiary_one_id} onChange={setField} />
                  <Field label="Week starting"><input required type="date" className={inputClass} value={form.week_start} onChange={(event) => setField('week_start', event.target.value)} /></Field>
                  <Field label="Activity focus"><select className={inputClass} value={form.focus} onChange={(event) => setField('focus', event.target.value)}><option value="all">Peer support</option><option value="academic">Academic study</option><option value="leadership">Leadership</option><option value="sisterhood">Wellbeing</option><option value="accountability">Goal setting</option></select></Field>
                  <div className="sm:col-span-2"><Field label="Activity notes (optional)"><textarea rows={3} className={inputClass} value={form.notes} onChange={(event) => setField('notes', event.target.value)} /></Field></div>
                </>}
                {activeView === 'assistance' && isStaff && <>
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pb-1">
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-300 mr-1">Recipient Type:</span>
                    {[
                      { id: 'scholar', label: 'Scholar / Student Support', defaultType: 'Transport Fees' },
                      { id: 'teacher', label: 'Teacher Allowance', defaultType: 'Teaching Allowance' }
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setRecipientType(opt.id);
                          setField('beneficiary_id', '');
                          setField('support_type', opt.defaultType);
                        }}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                          recipientType === opt.id
                            ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  {recipientType === 'teacher' ? (
                    <Field label="Teacher Recipient">
                      <select
                        className={inputClass}
                        value={form.beneficiary_id || ''}
                        onChange={(event) => setField('beneficiary_id', event.target.value)}
                      >
                        <option value="">Select a teacher</option>
                        <option value="ALL_TEACHERS">All Teachers (Bulk Allowance)</option>
                        {teachers.map((person) => (
                          <option key={person.id} value={person.id}>
                            {person.name} ({person.email})
                          </option>
                        ))}
                      </select>
                    </Field>
                  ) : (
                    <ScholarSelect name="beneficiary_id" label="Scholar (University of Rwanda)" value={form.beneficiary_id} scholars={scholars} allowAll onChange={setField} />
                  )}
                  <Field label={recipientType === 'teacher' ? 'Allowance Category / Purpose' : 'Support Category / Purpose'}>
                    <input
                      required
                      type="text"
                      className={inputClass}
                      list="support-category-suggestions"
                      placeholder={
                        recipientType === 'teacher'
                          ? 'Choose or type (Teaching Allowance, Transport Allowance, Facilitator Stipend...)'
                          : 'Choose or type (Transport Fees, Accommodation, Monthly Stipend, Computer, Special Treatment...)'
                      }
                      value={form.support_type}
                      onChange={(event) => setField('support_type', event.target.value)}
                    />
                    <datalist id="support-category-suggestions">
                      {recipientType === 'teacher' ? (
                        <>
                          <option value="Teaching Allowance" />
                          <option value="Transport Allowance" />
                          <option value="Facilitator Stipend" />
                          <option value="Teaching Materials" />
                          <option value="Special Allowance" />
                        </>
                      ) : (
                        <>
                          <option value="Transport Fees" />
                          <option value="Accommodation" />
                          <option value="Monthly Stipend" />
                          <option value="Computer / Laptop" />
                          <option value="Special Treatment" />
                          <option value="Emergency / Other Support" />
                        </>
                      )}
                    </datalist>
                  </Field>
                  <Field label="Amount (RWF)"><input required type="number" min="0" step="any" className={inputClass} placeholder="e.g. 60000" value={form.amount} onChange={(event) => setField('amount', event.target.value)} /></Field>
                  <Field label="Disbursement Method">
                    <select className={inputClass} value={form.disbursement_method} onChange={(event) => setField('disbursement_method', event.target.value)}>
                      <option value="MTN Mobile Money">MTN Mobile Money (MoMo)</option>
                      <option value="Airtel Money">Airtel Money</option>
                      <option value="Bank Transfer (Bank of Kigali)">Bank Transfer (Bank of Kigali)</option>
                      <option value="Bank Transfer (Equity Bank Rwanda)">Bank Transfer (Equity Bank Rwanda)</option>
                      <option value="Direct University Tuition Payment">Direct University Tuition Payment</option>
                      <option value="Direct Equipment Procurement">Direct Equipment Procurement</option>
                      <option value="Cash Voucher">Cash Voucher</option>
                    </select>
                  </Field>
                  <Field label="Recipient MoMo Phone or Bank Account"><input className={inputClass} placeholder="e.g. +250 788 123 456 or Bank Acc #" value={form.recipient_account} onChange={(event) => setField('recipient_account', event.target.value)} /></Field>
                  <Field label="Transaction Reference / Receipt Slip #"><input className={inputClass} placeholder="e.g. MOM-202611-9841 or BK-049102" value={form.reference_number} onChange={(event) => setField('reference_number', event.target.value)} /></Field>
                  <Field label="Disbursement Date"><input required type="date" className={inputClass} value={form.support_date} onChange={(event) => setField('support_date', event.target.value)} /></Field>
                  <Field label="Disbursed By"><input className={inputClass} value={form.disbursed_by} onChange={(event) => setField('disbursed_by', event.target.value)} /></Field>
                  <div className="sm:col-span-2"><Field label="Purpose & Details (Optional)"><textarea rows={2} className={inputClass} placeholder="Additional notes or semester details..." value={form.details} onChange={(event) => setField('details', event.target.value)} /></Field></div>
                </>}
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="submit" disabled={isSaving} className={buttonClass}>{isSaving && <LoaderCircle size={16} className="animate-spin" />} Save record</button>
                {activeView === 'friendly-weeks' && isStaff && <button type="button" onClick={generatePairings} disabled={isSaving} className={quietButtonClass}><Sparkles size={14} /> Generate cohort pairings</button>}
                <button type="button" onClick={() => setShowForm(false)} className={quietButtonClass}>Cancel</button>
              </div>
            </form>
          )}

          {/* Staff & CEO View of Scholar Support Requests */}
          {activeView === 'assistance' && canViewOversight && supportRequests.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-amber-200/80 bg-amber-50/40 p-4 dark:border-amber-900/50 dark:bg-amber-950/15 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black text-slate-900 dark:text-white">
                    Scholar Support Requests ({supportRequests.length})
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Requests submitted by scholars via the Ask Support modal.
                  </p>
                </div>
              </div>
              <div className="space-y-3">
                {supportRequests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-slate-900 dark:text-white">
                          {reqItem.beneficiary_name} · <span className="text-blue-900 dark:text-yellow-400">{reqItem.category}</span>
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {reqItem.beneficiary_email} · Submitted {reqItem.created_at ? new Date(reqItem.created_at).toLocaleString() : ''}
                        </p>
                      </div>
                      <Status value={reqItem.status} />
                    </div>
                    <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                        <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Situation</span>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.situation}</p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-950/60">
                        <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Problem / Need</span>
                        <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.problem}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                      {reqItem.attachment ? (
                        <button
                          type="button"
                          onClick={() => downloadSupportRequestAttachment(reqItem)}
                          className={quietButtonClass}
                        >
                          <ArrowDownToLine size={13} /> {reqItem.attachment.file_name}
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">No attachment</span>
                      )}
                      {isStaff && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          type="text"
                          placeholder="Optional response note..."
                          value={staffNoteDrafts[reqItem.id] ?? reqItem.staff_notes ?? ''}
                          onChange={(e) => setStaffNoteDrafts((prev) => ({ ...prev, [reqItem.id]: e.target.value }))}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                        {['In Review', 'Resolved', 'Declined'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={isSaving}
                            onClick={() =>
                              changeStatus(
                                `/api/program/support-requests/${reqItem.id}`,
                                { status: st, staff_notes: staffNoteDrafts[reqItem.id] ?? reqItem.staff_notes ?? '' },
                                `Support request marked as ${st}.`
                              )
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold transition ${
                              reqItem.status === st
                                ? 'border-blue-900 bg-blue-900 text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950'
                                : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900"><LoaderCircle size={18} className="animate-spin" /> Loading program records…</div>
          ) : records.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
              <CheckCircle2 size={26} className="mx-auto text-blue-900 dark:text-yellow-400" />
              <h2 className="mt-3 font-black text-slate-900 dark:text-white">No records yet</h2>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">New {(title?.[0] || titles[activeView][0]).toLowerCase()} will appear here.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {activeView === 'friendly-weeks' && records.map((record) => (
                <RecordCard
                  key={record.id}
                  title={`${record.beneficiary_one_name} & ${record.beneficiary_two_name}`}
                  subtitle={`Week of ${record.week_start}`}
                  badge={record.cohort_name}
                  status={record.status === 'Pending' ? 'Confirmed' : record.status}
                >
                  {record.notes && <p className="text-sm text-slate-600 dark:text-slate-300">{record.notes}</p>}
                  {isStaff && record.status !== 'Cancelled' && (
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => changeStatus(`/api/program/friendly-weeks/${record.id}`, { status: 'Cancelled' }, 'Pairing cancelled.')} className={quietButtonClass}>Cancel pairing</button>
                    </div>
                  )}
                </RecordCard>
              ))}

              {activeView === 'assistance' && !isScholar && !isTeacher && (() => {
                const visibleRecords = records.filter((rec) => {
                  const role = rec.beneficiary_role === 'teacher' ? 'teacher' : 'scholar';
                  return assistanceAudience === 'all' || role === assistanceAudience;
                });
                const scholarCount = records.filter((r) => r.beneficiary_role !== 'teacher').length;
                const teacherCount = records.filter((r) => r.beneficiary_role === 'teacher').length;
                return (
                <div className="space-y-4">
                  {/* Audience Filter Tabs for Admin / CEO */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[
                      { id: 'all', label: `All (${records.length})` },
                      { id: 'scholar', label: `Scholars (${scholarCount})` },
                      { id: 'teacher', label: `Teachers (${teacherCount})` }
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setAssistanceAudience(tab.id)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold transition tabular-nums ${
                          assistanceAudience === tab.id
                            ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-3 gap-2.5 mb-2">
                    <div className="p-3 rounded-xl bg-gradient-to-br from-blue-900 to-blue-950 text-white shadow-sm border border-blue-800">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200 truncate">
                        Total Disbursed
                      </p>
                      <p className="text-base sm:text-lg font-black mt-0.5 text-yellow-400 tabular-nums truncate">
                        {visibleRecords.reduce((sum, r) => sum + (Number(r.amount) || 0), 0).toLocaleString()} RWF
                      </p>
                      <p className="hidden sm:block text-[10px] text-blue-200 mt-0.5">
                        {visibleRecords.length} records
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">Requests</p>
                      <p className="text-base sm:text-lg font-black mt-0.5 text-slate-800 dark:text-white tabular-nums truncate">
                        {supportRequests.filter((r) => r.status === 'Pending').length} Pending
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-500 font-semibold mt-0.5">
                        {supportRequests.length} total
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 truncate">Breakdown</p>
                      <p className="text-base sm:text-lg font-black mt-0.5 text-blue-900 dark:text-yellow-400 truncate tabular-nums">
                        {scholarCount}S · {teacherCount}T
                      </p>
                      <p className="hidden sm:block text-[10px] text-slate-500 mt-0.5 truncate">Scholars &amp; Teachers</p>
                    </div>
                  </div>

                  {visibleRecords.map((record) => (
                    <div key={record.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 transition hover:shadow-md">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-base font-black text-slate-900 dark:text-white">{record.support_type}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                              record.beneficiary_role === 'teacher'
                                ? 'bg-orange-50 text-orange-700 border border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800'
                                : 'bg-indigo-50 text-indigo-700 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800'
                            }`}>
                              {record.beneficiary_role === 'teacher' ? 'Teacher Allowance' : 'Scholar'}
                            </span>
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-yellow-400 border border-blue-200 dark:border-blue-800">
                              {record.disbursement_method || 'MTN Mobile Money'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Recipient: <strong className="text-slate-700 dark:text-slate-200">{record.beneficiary_name}</strong>
                            {record.beneficiary_university && record.beneficiary_role !== 'teacher' && ` · ${record.beneficiary_university}`}
                            {` · Disbursed on ${record.support_date}`}
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                            {Number(record.amount) > 0 ? `${Number(record.amount).toLocaleString()} ${record.currency || 'RWF'}` : 'In-Kind'}
                          </span>
                          <div className="mt-1">
                            <Status value={record.status || 'Disbursed'} />
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-50 dark:bg-slate-950/40 p-3 rounded-xl border border-slate-150 dark:border-slate-800 text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Recipient Account / MoMo</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{record.recipient_account || 'Registered Account'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Transaction Reference</span>
                          <span className="font-mono font-bold text-blue-900 dark:text-yellow-400">{record.reference_number || 'N/A'}</span>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase text-slate-400 block">Disbursed By</span>
                          <span className="font-semibold text-slate-700 dark:text-slate-200">{record.disbursed_by || 'Generation Rise Foundation'}</span>
                        </div>
                      </div>

                      {record.details && (
                        <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-slate-100 dark:border-slate-800">
                          <strong>Notes:</strong> {record.details}
                        </p>
                      )}

                      {userRole === 'admin' && (
                        <div className="mt-4 pt-3 border-t border-slate-150 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex gap-1.5 items-center">
                            <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Status:</span>
                            {['Disbursed', 'Approved', 'Under Review'].map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => changeStatus(`/api/program/financial-assistance/${record.id}`, { status: st }, `Status marked as ${st}.`)}
                                className={`px-2 py-1 text-[10px] font-bold rounded-lg border transition ${record.status === st
                                  ? 'bg-blue-900 text-white border-blue-900 dark:bg-yellow-400 dark:text-slate-950'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                                  }`}
                              >
                                {st}
                              </button>
                            ))}
                          </div>

                          <button
                            type="button"
                            onClick={async () => {
                              if (window.confirm(`Are you sure you want to delete this disbursement of ${Number(record.amount).toLocaleString()} RWF?`)) {
                                try {
                                  await request(`/api/program/financial-assistance/${record.id}`, { method: 'DELETE' });
                                  setNotice('Disbursement record deleted successfully.');
                                  await loadData();
                                } catch (err) {
                                  setError(err.message || 'Failed to delete record.');
                                }
                              }
                            }}
                            className="px-2.5 py-1 text-[10px] font-bold rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition border border-red-200 dark:border-red-900/50"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                );
              })()}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
