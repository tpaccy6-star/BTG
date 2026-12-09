import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownToLine,
  BookOpen,
  Briefcase,
  Bus,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
  FileText,
  GraduationCap,
  HeartHandshake,
  Home,
  Inbox,
  Laptop,
  List,
  LoaderCircle,
  Plus,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  Wallet,
  X,
  XCircle
} from 'lucide-react';
import { exportAssistancePdf } from '../utils/pdfExports';
import { classifyAssistanceBucket } from './ScholarAssistanceSection';

// Distinct, tailored Types of Support for each recipient section
const SUPPORT_TYPES_BY_SECTION = {
  scholar: [
    { id: 'transport', label: 'Transport', icon: Bus, tone: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50' },
    { id: 'accommodation', label: 'Accommodation', icon: Home, tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50' },
    { id: 'stipend', label: 'Stipend / Allowance', icon: Wallet, tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
    { id: 'computer', label: 'Computer / Laptop', icon: Laptop, tone: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50' },
    { id: 'special', label: 'Tuition / Special', icon: Sparkles, tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' }
  ],
  teacher: [
    { id: 'teaching_allowance', label: 'Teaching Allowance', icon: BookOpen, tone: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50' },
    { id: 'materials', label: 'Teaching Materials', icon: FileText, tone: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50' },
    { id: 'transport_comms', label: 'Transport & Airtime', icon: Bus, tone: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50' },
    { id: 'other_teacher', label: 'Bonus / Special', icon: Sparkles, tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' }
  ],
  mentor: [
    { id: 'mentorship_allowance', label: 'Mentorship Allowance', icon: HeartHandshake, tone: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50' },
    { id: 'transport_comms', label: 'Transport & Internet', icon: Bus, tone: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50' },
    { id: 'mentee_activities', label: 'Mentee Activities', icon: Users, tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
    { id: 'other_mentor', label: 'Coordination / Special', icon: Sparkles, tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' }
  ],
  staff: [
    { id: 'salary', label: 'Salary / Honorarium', icon: Briefcase, tone: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50' },
    { id: 'operational', label: 'Operational Allowance', icon: Wallet, tone: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50' },
    { id: 'field_logistics', label: 'Field & Logistics', icon: Bus, tone: 'text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/50' },
    { id: 'other_staff', label: 'Equipment / Special', icon: Laptop, tone: 'text-purple-600 dark:text-purple-400 bg-purple-50 dark:bg-purple-950/50' }
  ]
};

function getBucketsForSection(section) {
  return SUPPORT_TYPES_BY_SECTION[section] || SUPPORT_TYPES_BY_SECTION.scholar;
}

function classifySupportForSection(section, supportType) {
  const grp = SUPPORT_TYPES_BY_SECTION[section] ? section : 'scholar';
  if (grp === 'scholar') {
    return classifyAssistanceBucket(supportType);
  }
  const text = String(supportType || '').toLowerCase();

  if (grp === 'teacher') {
    if (/(material|handout|book|print|supply|resource|textbook|curriculum)/.test(text)) return 'materials';
    if (/(transport|bus|travel|airtime|comm|internet|data|fuel)/.test(text)) return 'transport_comms';
    if (/(bonus|special|workshop|training|emergency|award)/.test(text)) return 'other_teacher';
    return 'teaching_allowance';
  }

  if (grp === 'mentor') {
    if (/(transport|bus|travel|airtime|comm|internet|data|fuel)/.test(text)) return 'transport_comms';
    if (/(activit|event|outing|meetup|refreshment|workshop|material|mentee)/.test(text)) return 'mentee_activities';
    if (/(bonus|coordinat|special|recognition|emergency|award)/.test(text)) return 'other_mentor';
    return 'mentorship_allowance';
  }

  // staff
  if (/(salary|honorarium|payroll|wage|pay\b)/.test(text)) return 'salary';
  if (/(field|logistic|transport|fuel|travel|mission|site)/.test(text)) return 'field_logistics';
  if (/(equipment|laptop|computer|device|medical|bonus|special|emergency|welfare)/.test(text)) return 'other_staff';
  return 'operational';
}

function findSupportBucketMeta(section, supportType) {
  const buckets = getBucketsForSection(section);
  const bucketId = classifySupportForSection(section, supportType);
  return buckets.find((b) => b.id === bucketId) || buckets[0];
}

const SECTION_TABS = [
  { id: 'all', label: 'All Sections', shortLabel: 'All' },
  { id: 'scholar', label: 'Scholars', shortLabel: 'Scholars', icon: GraduationCap, bulkId: 'ALL_SCHOLARS', bulkLabel: 'All Scholars (Bulk Order)' },
  { id: 'teacher', label: 'Teachers', shortLabel: 'Teachers', icon: BookOpen, bulkId: 'ALL_TEACHERS', bulkLabel: 'All Teachers (Bulk Order)' },
  { id: 'mentor', label: 'Mentors', shortLabel: 'Mentors', icon: HeartHandshake, bulkId: 'ALL_MENTORS', bulkLabel: 'All Mentors (Bulk Order)' },
  { id: 'staff', label: 'Staff', shortLabel: 'Staff', icon: Briefcase, bulkId: 'ALL_STAFF', bulkLabel: 'All Staff (Bulk Order)' }
];

const PURPOSE_SUGGESTIONS = {
  scholar: [
    'Monthly Living Stipend',
    'University Tuition & Registration Fees',
    'Transport Fees',
    'Accommodation',
    'Computer / Laptop',
    'Special Treatment',
    'Emergency Support'
  ],
  teacher: [
    'Teaching Allowance',
    'Course Facilitation Stipend',
    'Teaching Materials & Handouts',
    'Transport & Airtime Allowance',
    'Special Workshop / Bonus'
  ],
  mentor: [
    'Mentorship Allowance',
    'Session Facilitation Stipend',
    'Transport & Internet Allowance',
    'Mentee Activities & Refreshments',
    'Mentor Coordination Bonus'
  ],
  staff: [
    'Staff Salary / Honorarium',
    'Operational Allowance',
    'Field Operations & Logistics',
    'Office Equipment / Laptop',
    'Special Staff Welfare'
  ]
};

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 dark:border-slate-700/80 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-yellow-400 dark:focus:ring-yellow-400/15';

function GroupBadge({ group }) {
  const styles = {
    scholar: 'bg-blue-50 text-blue-800 border-blue-200/80 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800/80',
    teacher: 'bg-purple-50 text-purple-800 border-purple-200/80 dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-800/80',
    mentor: 'bg-teal-50 text-teal-800 border-teal-200/80 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800/80',
    staff: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800/80'
  };
  const labels = {
    scholar: 'Scholar',
    teacher: 'Teacher',
    mentor: 'Mentor',
    staff: 'Staff'
  };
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
  const tone =
    value === 'Disbursed' || value === 'Resolved'
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/80'
      : value === 'Approved'
        ? 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800/80'
        : value === 'Pending CEO Approval' || value === 'Pending' || value === 'In Review'
          ? 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/80'
          : value === 'Rejected' || value === 'Declined'
            ? 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/60 dark:text-red-300 dark:border-red-800/80'
            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700';

  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[10px] font-black whitespace-nowrap ${tone}`}>
      {value || 'Disbursed'}
    </span>
  );
}

const createInitialOrderForm = (group = 'scholar', currentUserName = 'Generation Rise Foundation') => ({
  recipient_group: group,
  beneficiary_id: '',
  support_type: PURPOSE_SUGGESTIONS[group]?.[0] || 'Monthly Living Stipend',
  amount: '',
  currency: 'RWF',
  support_date: new Date().toISOString().slice(0, 10),
  disbursement_method: 'MTN Mobile Money',
  recipient_account: '',
  reference_number: '',
  disbursed_by: currentUserName,
  details: ''
});

export default function AdminAssistanceSection({
  userRole,
  currentUser,
  records = [],
  supportRequests = [],
  isLoading,
  isSaving,
  request,
  onReload,
  onChangeStatus,
  onDownloadSupportAttachment,
  onNotice,
  onError
}) {
  const isAdmin = userRole === 'admin';
  const isCeo = userRole === 'ceo';
  const isTeacher = userRole === 'teacher';
  const canSeeAllSections = isAdmin || isCeo;

  const [activeSection, setActiveSection] = useState('all'); // 'all' | 'scholar' | 'teacher' | 'mentor' | 'staff'
  const [activeSupportBucket, setActiveSupportBucket] = useState('all'); // section-level support type filter
  const [personSupportFilter, setPersonSupportFilter] = useState({});
  const [displayMode, setDisplayMode] = useState('by_person');
  const [expandedPersonId, setExpandedPersonId] = useState(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('pending_first');
  const [searchQuery, setSearchQuery] = useState('');
  const [showRequestsPanel, setShowRequestsPanel] = useState(false);

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [recipientsByGroup, setRecipientsByGroup] = useState({ scholar: [], teacher: [], mentor: [], staff: [] });
  const [orderForm, setOrderForm] = useState(() => createInitialOrderForm('scholar', currentUser?.name || 'Generation Rise Foundation'));
  const [submitting, setSubmitting] = useState(false);
  const [ceoNoteDrafts, setCeoNoteDrafts] = useState({});
  const [staffNoteDrafts, setStaffNoteDrafts] = useState({});

  useEffect(() => {
    if (!canSeeAllSections) return;
    let active = true;
    request('/api/program/disbursement-recipients')
      .then((data) => {
        if (active && data && typeof data === 'object') {
          setRecipientsByGroup({
            scholar: Array.isArray(data.scholar) ? data.scholar : [],
            teacher: Array.isArray(data.teacher) ? data.teacher : [],
            mentor: Array.isArray(data.mentor) ? data.mentor : [],
            staff: Array.isArray(data.staff) ? data.staff : []
          });
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [canSeeAllSections, request]);

  const handleSectionSelect = (sectionId) => {
    setActiveSection(sectionId);
    setActiveSupportBucket('all');
  };

  const sectionCounts = useMemo(() => {
    const counts = { all: records.length, scholar: 0, teacher: 0, mentor: 0, staff: 0 };
    records.forEach((r) => {
      const grp = r.recipient_group || 'scholar';
      if (counts[grp] !== undefined) counts[grp] += 1;
    });
    return counts;
  }, [records]);

  const sectionTotals = useMemo(() => {
    const totals = { scholar: 0, teacher: 0, mentor: 0, staff: 0 };
    let approvedAndDisbursed = 0;
    let pendingCount = 0;
    let pendingAmount = 0;

    records.forEach((r) => {
      const amt = Number(r.amount) || 0;
      const grp = r.recipient_group || 'scholar';
      if (r.status === 'Pending CEO Approval') {
        pendingCount += 1;
        pendingAmount += amt;
        return;
      }
      if (r.status === 'Rejected') return;
      approvedAndDisbursed += amt;
      if (totals[grp] !== undefined) totals[grp] += amt;
    });

    return { totals, approvedAndDisbursed, pendingCount, pendingAmount };
  }, [records]);

  // Section-specific support type totals (shown ONLY after selecting Scholars, Teachers, Mentors, or Staff)
  const activeSectionBuckets = useMemo(() => {
    if (activeSection === 'all') return [];
    const buckets = getBucketsForSection(activeSection);
    const map = {};
    buckets.forEach((b) => {
      map[b.id] = { ...b, total: 0, count: 0 };
    });

    records.forEach((r) => {
      const grp = r.recipient_group || 'scholar';
      if (grp !== activeSection) return;
      if (r.status === 'Rejected') return;
      const bucketId = classifySupportForSection(activeSection, r.support_type);
      if (!map[bucketId]) return;
      map[bucketId].count += 1;
      if (r.status !== 'Pending CEO Approval') {
        map[bucketId].total += Number(r.amount) || 0;
      }
    });

    return buckets.map((b) => map[b.id]);
  }, [records, activeSection]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = records.filter((rec) => {
      const grp = rec.recipient_group || 'scholar';
      if (activeSection !== 'all' && grp !== activeSection) return false;
      if (activeSection !== 'all' && activeSupportBucket !== 'all') {
        if (classifySupportForSection(activeSection, rec.support_type) !== activeSupportBucket) return false;
      }
      if (statusFilter !== 'all' && (rec.status || 'Disbursed') !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        rec.beneficiary_name,
        rec.beneficiary_email,
        rec.beneficiary_university,
        rec.support_type,
        rec.disbursement_method,
        rec.recipient_account,
        rec.reference_number,
        rec.status,
        rec.details,
        rec.approval_notes,
        grp
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });

    const statusPriority = {
      'Pending CEO Approval': 0,
      Approved: 1,
      Disbursed: 2,
      Rejected: 3
    };

    return list.slice().sort((a, b) => {
      if (sortBy === 'pending_first') {
        const pa = statusPriority[a.status] ?? 2;
        const pb = statusPriority[b.status] ?? 2;
        if (pa !== pb) return pa - pb;
        return new Date(b.created_at || b.support_date) - new Date(a.created_at || a.support_date);
      }
      if (sortBy === 'oldest') {
        return new Date(a.support_date || a.created_at) - new Date(b.support_date || b.created_at);
      }
      if (sortBy === 'amount_desc') {
        return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      }
      if (sortBy === 'amount_asc') {
        return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      }
      return new Date(b.support_date || b.created_at) - new Date(a.support_date || a.created_at);
    });
  }, [records, activeSection, activeSupportBucket, statusFilter, searchQuery, sortBy]);

  const personBreakdowns = useMemo(() => {
    const byPerson = new Map();
    const q = searchQuery.trim().toLowerCase();

    const makeEntry = ({ id, name, email, phone, university, group }) => {
      const grp = SUPPORT_TYPES_BY_SECTION[group] ? group : 'scholar';
      const buckets = {};
      getBucketsForSection(grp).forEach((b) => {
        buckets[b.id] = { total: 0, count: 0 };
      });
      return {
        id,
        name: name || 'Recipient',
        email: email || '',
        phone: phone || '',
        university: university || '',
        group: grp,
        buckets,
        totalApproved: 0,
        pendingAmount: 0,
        pendingCount: 0,
        items: []
      };
    };

    // Include all users in the active section when not restricted by status or support type filter
    if (statusFilter === 'all' && activeSupportBucket === 'all') {
      const groupsToInclude = activeSection === 'all' ? ['scholar', 'teacher', 'mentor', 'staff'] : [activeSection];
      groupsToInclude.forEach((grp) => {
        (recipientsByGroup[grp] || []).forEach((u) => {
          const matchesSearch =
            !q ||
            [u.name, u.email, u.phone, u.university, u.role, grp]
              .filter(Boolean)
              .join(' ')
              .toLowerCase()
              .includes(q);
          if (matchesSearch && !byPerson.has(u.id)) {
            byPerson.set(
              u.id,
              makeEntry({
                id: u.id,
                name: u.name,
                email: u.email,
                phone: u.phone,
                university: u.university,
                group: grp
              })
            );
          }
        });
      });
    }

    filteredRecords.forEach((rec) => {
      const id = rec.beneficiary_id || rec.beneficiary_name;
      const recGroup = rec.recipient_group || 'scholar';
      if (!byPerson.has(id)) {
        byPerson.set(
          id,
          makeEntry({
            id,
            name: rec.beneficiary_name,
            email: rec.beneficiary_email,
            phone: rec.beneficiary_phone,
            university: rec.beneficiary_university,
            group: recGroup
          })
        );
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
      if (sortBy === 'pending_first' && b.pendingCount !== a.pendingCount) {
        return b.pendingCount - a.pendingCount;
      }
      if (sortBy === 'amount_asc') return a.totalApproved - b.totalApproved;
      return b.totalApproved - a.totalApproved || b.items.length - a.items.length || a.name.localeCompare(b.name);
    });
  }, [filteredRecords, recipientsByGroup, activeSection, activeSupportBucket, statusFilter, searchQuery, sortBy]);

  const pendingSupportRequestsCount = useMemo(
    () => supportRequests.filter((r) => r.status === 'Pending').length,
    [supportRequests]
  );

  const openCreateFormForPerson = (person) => {
    setOrderForm({
      ...createInitialOrderForm(person.group || 'scholar', currentUser?.name || 'Generation Rise Foundation'),
      beneficiary_id: person.id,
      recipient_account: person.phone || ''
    });
    setShowCreateForm(true);
  };

  const openCreateForm = () => {
    const defaultGroup = activeSection === 'all' ? 'scholar' : activeSection;
    setOrderForm(createInitialOrderForm(defaultGroup, currentUser?.name || 'Generation Rise Foundation'));
    setShowCreateForm(true);
  };

  const handleGroupSwitch = (nextGroup) => {
    setOrderForm((prev) => ({
      ...prev,
      recipient_group: nextGroup,
      beneficiary_id: '',
      recipient_account: '',
      support_type: PURPOSE_SUGGESTIONS[nextGroup]?.[0] || prev.support_type
    }));
  };

  const handleRecipientChange = (recipientId) => {
    const groupUsers = recipientsByGroup[orderForm.recipient_group] || [];
    const found = groupUsers.find((u) => u.id === recipientId);
    setOrderForm((prev) => ({
      ...prev,
      beneficiary_id: recipientId,
      recipient_account: found?.phone ? found.phone : prev.recipient_account
    }));
  };

  const handleCreateOrderSubmit = async (event) => {
    event.preventDefault();
    onError?.('');
    onNotice?.('');
    if (!orderForm.beneficiary_id) {
      onError?.('Please select a recipient (or bulk group) before submitting.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        ...orderForm,
        amount: orderForm.amount === '' ? 0 : Number(orderForm.amount)
      };
      const created = await request('/api/program/financial-assistance', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      const count = created?.created_count || 1;
      onNotice?.(
        count > 1
          ? `${count} payment orders submitted and sent to the CEO for approval.`
          : 'Payment order submitted and sent to the CEO for approval.'
      );
      setShowCreateForm(false);
      setOrderForm(createInitialOrderForm(orderForm.recipient_group, currentUser?.name || 'Generation Rise Foundation'));
      await onReload?.();
    } catch (err) {
      onError?.(err.message || 'Could not create payment order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCeoDecision = async (recordId, decision) => {
    setSubmitting(true);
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
          ? 'Payment order approved! Admin has been notified to proceed with disbursement.'
          : 'Payment order rejected. Admin has been notified.'
      );
      await onReload?.();
    } catch (err) {
      onError?.(err.message || 'Could not record CEO decision.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteOrder = async (record) => {
    if (!window.confirm(`Delete this payment order of ${Number(record.amount || 0).toLocaleString()} RWF for ${record.beneficiary_name}?`)) {
      return;
    }
    setSubmitting(true);
    onError?.('');
    try {
      await request(`/api/program/financial-assistance/${record.id}`, { method: 'DELETE' });
      onNotice?.('Payment order deleted.');
      await onReload?.();
    } catch (err) {
      onError?.(err.message || 'Could not delete payment order.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentFormRecipients = recipientsByGroup[orderForm.recipient_group] || [];
  const activeTabMeta = SECTION_TABS.find((t) => t.id === orderForm.recipient_group);
  const selectedSectionTabMeta = SECTION_TABS.find((t) => t.id === activeSection);
  const busy = isSaving || submitting;

  const pageHeading = isTeacher
    ? 'Allowance'
    : isCeo
      ? 'Support & Approvals'
      : 'Support & Assistance';

  const pageSubtitle = isTeacher
    ? 'Track scholar allowances, living stipends, and educational disbursements.'
    : isCeo
      ? 'Review and approve payment orders across Scholars, Teachers, Mentors, and Staff.'
      : 'Manage disbursements across Scholars, Teachers, Mentors, and Staff — approved by the CEO.';

  return (
    <div className="space-y-5">
      {/* Clean Integrated Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white">
            {pageHeading}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {pageSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 px-4 py-2.5 text-xs font-black text-white dark:text-slate-950 shadow-sm transition"
            >
              <Plus size={15} />
              <span>New Payment Order</span>
            </button>
          )}
          {isCeo && sectionTotals.pendingCount > 0 && (
            <button
              type="button"
              onClick={() => setStatusFilter(statusFilter === 'Pending CEO Approval' ? 'all' : 'Pending CEO Approval')}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2.5 text-xs font-black text-slate-950 shadow-sm transition"
            >
              <Crown size={15} />
              <span>
                {statusFilter === 'Pending CEO Approval'
                  ? 'Show All Orders'
                  : `Pending Approvals (${sectionTotals.pendingCount})`}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => exportAssistancePdf(filteredRecords)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-600 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 transition"
          >
            <ArrowDownToLine size={14} />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* CEO Pending Approval Alert */}
      {isCeo && sectionTotals.pendingCount > 0 && (
        <div className="rounded-2xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/80 dark:bg-amber-950/30 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500 text-slate-950 shrink-0">
              <Crown size={17} />
            </span>
            <div>
              <p className="text-xs font-black text-amber-900 dark:text-amber-300">
                {sectionTotals.pendingCount} Payment Order{sectionTotals.pendingCount === 1 ? '' : 's'} Awaiting Your Approval
              </p>
              <p className="text-xs text-amber-800/90 dark:text-amber-200/80">
                Total value: <strong>{sectionTotals.pendingAmount.toLocaleString()} RWF</strong>. Approve or reject below before Admin can disburse.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Clean 3-Card Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-blue-900 via-blue-950 to-slate-950 p-4 sm:p-5 text-white border border-blue-800/70 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
              Approved &amp; Disbursed
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/10 text-yellow-400">
              <Wallet size={16} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black tracking-tight text-yellow-400 tabular-nums">
            {sectionTotals.approvedAndDisbursed.toLocaleString()} <span className="text-sm font-bold text-yellow-300/90">RWF</span>
          </p>
          <p className="mt-1 text-xs text-blue-200/80">
            Across {records.length} recorded order{records.length === 1 ? '' : 's'}
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((cur) => (cur === 'Pending CEO Approval' ? 'all' : 'Pending CEO Approval'))
          }
          className={`text-left rounded-2xl p-4 sm:p-5 border transition shadow-sm ${
            statusFilter === 'Pending CEO Approval'
              ? 'border-amber-400 bg-amber-50/90 dark:border-amber-500 dark:bg-amber-950/40 ring-2 ring-amber-400/20'
              : sectionTotals.pendingCount > 0
                ? 'border-amber-300/80 dark:border-amber-800/70 bg-amber-50/50 dark:bg-amber-950/20 hover:border-amber-400'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Pending CEO Approval
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 dark:bg-amber-950/80 text-amber-600 dark:text-amber-400">
              <Clock size={16} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
            {sectionTotals.pendingCount}{' '}
            <span className="text-sm font-bold text-slate-500 dark:text-slate-400">
              Order{sectionTotals.pendingCount === 1 ? '' : 's'}
            </span>
          </p>
          <p className="mt-1 text-xs font-semibold text-amber-700 dark:text-amber-300/90 tabular-nums">
            {sectionTotals.pendingAmount.toLocaleString()} RWF awaiting decision
          </p>
        </button>

        <button
          type="button"
          onClick={() => supportRequests.length > 0 && setShowRequestsPanel((v) => !v)}
          className={`text-left rounded-2xl p-4 sm:p-5 border transition shadow-sm ${
            showRequestsPanel && supportRequests.length > 0
              ? 'border-blue-500 bg-blue-50/60 dark:border-blue-600 dark:bg-blue-950/30'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Scholar Requests
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              <Inbox size={16} />
            </span>
          </div>
          <p className="mt-2 text-2xl font-black tracking-tight text-slate-900 dark:text-white tabular-nums">
            {pendingSupportRequestsCount}{' '}
            <span className="text-sm font-bold text-slate-500 dark:text-slate-400">Pending</span>
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {supportRequests.length > 0
              ? `${supportRequests.length} total · Click to ${showRequestsPanel ? 'hide' : 'view'}`
              : 'No open requests'}
          </p>
        </button>
      </div>

      {/* Collapsible Scholar Support Requests Panel */}
      {supportRequests.length > 0 && (showRequestsPanel || pendingSupportRequestsCount > 0) && (
        <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/60 bg-amber-50/40 dark:bg-amber-950/15 p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                Scholar Support Requests ({supportRequests.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Requests submitted by scholars for review.
              </p>
            </div>
            {showRequestsPanel && (
              <button
                type="button"
                onClick={() => setShowRequestsPanel(false)}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Hide
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {supportRequests.map((reqItem) => (
              <div
                key={reqItem.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-black text-slate-900 dark:text-white">
                      {reqItem.beneficiary_name} · <span className="text-blue-900 dark:text-yellow-400">{reqItem.category}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {reqItem.beneficiary_email} · {reqItem.created_at ? new Date(reqItem.created_at).toLocaleString() : ''}
                    </p>
                  </div>
                  <StatusPill value={reqItem.status} />
                </div>
                <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Situation</span>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.situation}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 p-3">
                    <span className="block text-[10px] font-black uppercase tracking-wider text-slate-400">Problem / Need</span>
                    <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{reqItem.problem}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  {reqItem.attachment ? (
                    <button
                      type="button"
                      onClick={() => onDownloadSupportAttachment?.(reqItem)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-blue-400"
                    >
                      <ArrowDownToLine size={13} /> {reqItem.attachment.file_name}
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">No attachment</span>
                  )}
                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        type="text"
                        placeholder="Optional response note..."
                        value={staffNoteDrafts[reqItem.id] ?? reqItem.staff_notes ?? ''}
                        onChange={(e) => setStaffNoteDrafts((prev) => ({ ...prev, [reqItem.id]: e.target.value }))}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:border-blue-500"
                      />
                      {['In Review', 'Resolved', 'Declined'].map((st) => (
                        <button
                          key={st}
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onChangeStatus?.(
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

      {/* Unified Section Tabs, Search & View Controls */}
      {canSeeAllSections && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 p-3.5 sm:p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {SECTION_TABS.map((tab) => {
                const Icon = tab.icon;
                const selected = activeSection === tab.id;
                const tabAmount = tab.id === 'all' ? null : sectionTotals.totals[tab.id];
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleSectionSelect(tab.id)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                      selected
                        ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                        : 'bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {Icon && <Icon size={14} />}
                    <span>{tab.label}</span>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-black ${
                        selected ? 'bg-white/20 dark:bg-slate-950/15' : 'bg-slate-200/80 dark:bg-slate-700/90'
                      }`}
                    >
                      {sectionCounts[tab.id] || 0}
                    </span>
                    {tabAmount > 0 && (
                      <span
                        className={`hidden xl:inline text-[10px] font-bold tabular-nums ${
                          selected ? 'opacity-85' : 'text-slate-400 dark:text-slate-400'
                        }`}
                      >
                        · {tabAmount.toLocaleString()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 p-1">
              <button
                type="button"
                onClick={() => setDisplayMode('by_person')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  displayMode === 'by_person'
                    ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users size={13} />
                <span>Users ({personBreakdowns.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setDisplayMode('orders')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  displayMode === 'orders'
                    ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <List size={13} />
                <span>All Orders ({filteredRecords.length})</span>
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800/80">
            <div className="relative flex-1">
              <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search recipient name, email, purpose, reference #, or account..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-800 dark:text-white outline-none focus:border-blue-500 dark:focus:border-yellow-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by approval status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="all">All Statuses</option>
                <option value="Pending CEO Approval">Pending CEO Approval</option>
                <option value="Approved">Approved (Ready to Send)</option>
                <option value="Disbursed">Disbursed (Sent)</option>
                <option value="Rejected">Rejected</option>
              </select>

              <select
                aria-label="Order payment records"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-950/60 text-xs font-bold text-slate-700 dark:text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="pending_first">Pending Approval First</option>
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="amount_desc">Highest Amount</option>
                <option value="amount_asc">Lowest Amount</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* Role-Specific Types of Support Cards — Shown AFTER Selecting Scholars, Teachers, Mentors, or Staff */}
      {canSeeAllSections && activeSection !== 'all' && activeSectionBuckets.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 px-1">
            <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Types of Support ({selectedSectionTabMeta?.label || activeSection})
            </span>
            {activeSupportBucket !== 'all' && (
              <button
                type="button"
                onClick={() => setActiveSupportBucket('all')}
                className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline"
              >
                Clear support filter
              </button>
            )}
          </div>

          <div
            className={`grid grid-cols-2 sm:grid-cols-2 gap-3 ${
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
                  className={`text-left p-4 rounded-2xl border transition-all shadow-sm ${
                    selected
                      ? 'border-blue-900 bg-blue-50/90 dark:border-yellow-400 dark:bg-blue-950/50 ring-2 ring-blue-900/15 dark:ring-yellow-400/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-blue-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`p-2 rounded-xl ${bucket.tone}`}>
                      <Icon size={15} />
                    </span>
                    <span className="text-[11px] font-bold text-slate-400 tabular-nums">{bucket.count}</span>
                  </div>
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300 mt-3 truncate">
                    {bucket.label}
                  </p>
                  <p className="text-base font-black text-slate-900 dark:text-white tabular-nums truncate mt-0.5">
                    {bucket.total.toLocaleString()} RWF
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Content Area: Users List (Default) or All Orders */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-sm text-slate-500">
          <LoaderCircle size={18} className="animate-spin" /> Loading disbursements…
        </div>
      ) : displayMode === 'by_person' && canSeeAllSections ? (
        personBreakdowns.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
            <Users size={28} className="mx-auto text-blue-900 dark:text-yellow-400" />
            <h3 className="font-black text-slate-900 dark:text-white">No users found</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              No recipients match the current section, support type, status, or search filter.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800/80">
            {/* Clean Desktop Column Header */}
            <div className="hidden md:grid md:grid-cols-12 gap-4 px-5 py-3 bg-slate-50/80 dark:bg-slate-950/50 text-[10px] font-black uppercase tracking-wider text-slate-400">
              <div className="col-span-4">User</div>
              <div className="col-span-2">Section</div>
              <div className="col-span-3">Support Received</div>
              <div className="col-span-3 text-right">Total &amp; Actions</div>
            </div>

            {personBreakdowns.map((person) => {
              const isOpen = expandedPersonId === person.id;
              const personBuckets = getBucketsForSection(person.group);
              const selectedBucket = personSupportFilter[person.id] || 'all';
              const visiblePersonItems =
                selectedBucket === 'all'
                  ? person.items
                  : person.items.filter(
                      (item) => classifySupportForSection(person.group, item.support_type) === selectedBucket
                    );

              const activeBuckets = personBuckets.filter(
                (b) => (person.buckets[b.id]?.total || 0) > 0 || (person.buckets[b.id]?.count || 0) > 0
              );

              return (
                <div key={person.id} className="transition-colors">
                  {/* Clickable User Row */}
                  <div
                    onClick={() => setExpandedPersonId((cur) => (cur === person.id ? null : person.id))}
                    className={`px-4 sm:px-5 py-4 grid grid-cols-1 md:grid-cols-12 gap-3 md:gap-4 items-center cursor-pointer transition-colors ${
                      isOpen
                        ? 'bg-blue-50/40 dark:bg-slate-800/40'
                        : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/30'
                    }`}
                  >
                    {/* User Identity */}
                    <div className="md:col-span-4 flex items-center gap-3 min-w-0">
                      <AvatarBadge name={person.name} group={person.group} />
                      <div className="min-w-0">
                        <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {person.name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {person.email || person.university || 'Account'}
                        </p>
                      </div>
                    </div>

                    {/* Section + Pending Indicator */}
                    <div className="md:col-span-2 flex flex-wrap items-center gap-1.5">
                      <GroupBadge group={person.group} />
                      {person.pendingCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-2 py-0.5 text-[10px] font-black text-amber-800 dark:text-amber-300">
                          <Clock size={10} /> {person.pendingCount} Pending
                        </span>
                      )}
                    </div>

                    {/* Quick Preview of Role-Specific Support Types */}
                    <div className="md:col-span-3 flex flex-wrap items-center gap-1.5">
                      {activeBuckets.length === 0 ? (
                        <span className="text-xs text-slate-400">No support recorded yet</span>
                      ) : (
                        activeBuckets.slice(0, 3).map((b) => (
                          <span
                            key={b.id}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold ${b.tone}`}
                          >
                            <b.icon size={11} />
                            <span>{b.label.split(' / ')[0]}</span>
                          </span>
                        ))
                      )}
                      {activeBuckets.length > 3 && (
                        <span className="text-[10px] font-bold text-slate-400">
                          +{activeBuckets.length - 3} more
                        </span>
                      )}
                    </div>

                    {/* Total + Quick Actions */}
                    <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-2.5">
                      <div className="text-left md:text-right">
                        <span className="block text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                          {person.totalApproved.toLocaleString()} RWF
                        </span>
                        <span className="block text-[10px] font-semibold text-slate-400">
                          {person.items.length} order{person.items.length === 1 ? '' : 's'}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openCreateFormForPerson(person);
                            }}
                            className="inline-flex items-center gap-1 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 px-3 py-1.5 text-[11px] font-black text-white dark:text-slate-950 transition"
                          >
                            <Plus size={12} />
                            <span>Send</span>
                          </button>
                        )}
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
                  </div>

                  {/* Expanded Underneath Each User: Their Role-Specific Types of Support Cards + Itemized Orders */}
                  {isOpen && (
                    <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-4 sm:px-6 py-5 space-y-4">
                      {/* Per-User Role-Specific Types of Support Cards */}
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
                          className={`grid grid-cols-2 sm:grid-cols-2 gap-2.5 ${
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

                      {/* Itemized Payment Orders for This User */}
                      {visiblePersonItems.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-center space-y-2">
                          <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {person.items.length === 0
                              ? `No payment orders recorded for ${person.name} yet.`
                              : 'No records under this support type for this user.'}
                          </p>
                          {isAdmin && person.items.length === 0 && (
                            <button
                              type="button"
                              onClick={() => openCreateFormForPerson(person)}
                              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-900 dark:bg-yellow-400 px-3.5 py-2 text-xs font-black text-white dark:text-slate-950"
                            >
                              <Plus size={13} /> Create First Order for {person.name}
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {visiblePersonItems.map((record) => {
                            const isPendingCeo = record.status === 'Pending CEO Approval';
                            const isApproved = record.status === 'Approved';
                            const isRejected = record.status === 'Rejected';
                            const isDisbursed = record.status === 'Disbursed';
                            const supportTypeMeta = findSupportBucketMeta(person.group, record.support_type);
                            const accentBorder = isPendingCeo
                              ? 'border-l-amber-400'
                              : isApproved
                                ? 'border-l-blue-500'
                                : isRejected
                                  ? 'border-l-red-500'
                                  : 'border-l-emerald-500';

                            return (
                              <div
                                key={record.id}
                                className={`rounded-xl border border-slate-200 dark:border-slate-800 border-l-4 ${accentBorder} bg-white dark:bg-slate-900 p-4 space-y-3 shadow-sm`}
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      {supportTypeMeta && (
                                        <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black ${supportTypeMeta.tone}`}>
                                          <supportTypeMeta.icon size={11} />
                                          {supportTypeMeta.label}
                                        </span>
                                      )}
                                      <span className="text-sm font-black text-slate-900 dark:text-white">
                                        {record.support_type}
                                      </span>
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                        {record.disbursement_method || 'MTN Mobile Money'}
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                                      {record.support_date}
                                      {record.reference_number ? ` · Ref: ${record.reference_number}` : ''}
                                      {record.recipient_account ? ` · ${record.recipient_account}` : ''}
                                      {record.approved_by_name ? ` · Approved by ${record.approved_by_name}` : ''}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <span className="text-base font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                                      {Number(record.amount || 0).toLocaleString()} {record.currency || 'RWF'}
                                    </span>
                                    <div className="mt-1">
                                      <StatusPill value={record.status || 'Disbursed'} />
                                    </div>
                                  </div>
                                </div>

                                {record.details && (
                                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950/60 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800">
                                    <strong>Notes:</strong> {record.details}
                                  </p>
                                )}

                                {record.approval_notes && (
                                  <p className={`text-xs px-3 py-2 rounded-lg border ${
                                    isRejected
                                      ? 'bg-red-50/70 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300'
                                      : 'bg-blue-50/70 border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-200'
                                  }`}>
                                    <strong>CEO Note:</strong> {record.approval_notes}
                                  </p>
                                )}

                                {isCeo && !isDisbursed && (
                                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center gap-2">
                                    <input
                                      type="text"
                                      placeholder="Optional CEO approval/rejection note..."
                                      value={ceoNoteDrafts[record.id] ?? record.approval_notes ?? ''}
                                      onChange={(e) => setCeoNoteDrafts((prev) => ({ ...prev, [record.id]: e.target.value }))}
                                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-1.5 text-xs text-slate-800 dark:text-white outline-none"
                                    />
                                    <div className="flex items-center gap-2 shrink-0">
                                      <button
                                        type="button"
                                        disabled={busy || isApproved}
                                        onClick={() => handleCeoDecision(record.id, 'approve')}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                                      >
                                        <CheckCircle2 size={13} /> {isApproved ? 'Approved' : 'Approve'}
                                      </button>
                                      <button
                                        type="button"
                                        disabled={busy || isRejected}
                                        onClick={() => handleCeoDecision(record.id, 'reject')}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-50"
                                      >
                                        <XCircle size={13} /> {isRejected ? 'Rejected' : 'Reject'}
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {isAdmin && (
                                  <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-2">
                                      {isPendingCeo && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                                          <Clock size={13} /> Waiting for CEO approval
                                        </span>
                                      )}
                                      {isApproved && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            onChangeStatus?.(
                                              `/api/program/financial-assistance/${record.id}`,
                                              { status: 'Disbursed' },
                                              `Marked as Disbursed! ${record.beneficiary_name} has been notified.`
                                            )
                                          }
                                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                                        >
                                          <Send size={12} /> Mark as Sent / Disbursed
                                        </button>
                                      )}
                                      {isDisbursed && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                          <CheckCircle2 size={13} /> Disbursed
                                        </span>
                                      )}
                                      {isRejected && (
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            onChangeStatus?.(
                                              `/api/program/financial-assistance/${record.id}`,
                                              { status: 'Pending CEO Approval' },
                                              'Payment order resubmitted to CEO for approval.'
                                            )
                                          }
                                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold"
                                        >
                                          <RotateCcw size={12} /> Resubmit to CEO
                                        </button>
                                      )}
                                    </div>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleDeleteOrder(record)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 border border-red-200 dark:border-red-900/50"
                                    >
                                      <Trash2 size={12} /> Delete
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <CheckCircle2 size={28} className="mx-auto text-blue-900 dark:text-yellow-400" />
          <h3 className="font-black text-slate-900 dark:text-white">No payment orders found</h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {records.length === 0
              ? 'No disbursements have been recorded yet.'
              : 'No payment orders match the selected section, support type, status, or search filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRecords.map((record) => {
            const isPendingCeo = record.status === 'Pending CEO Approval';
            const isApproved = record.status === 'Approved';
            const isRejected = record.status === 'Rejected';
            const isDisbursed = record.status === 'Disbursed';
            const supportTypeMeta = findSupportBucketMeta(record.recipient_group || 'scholar', record.support_type);
            const accentBorder = isPendingCeo
              ? 'border-l-amber-400'
              : isApproved
                ? 'border-l-blue-500'
                : isRejected
                  ? 'border-l-red-500'
                  : 'border-l-emerald-500';

            return (
              <div
                key={record.id}
                className={`rounded-2xl border border-slate-200 dark:border-slate-800 border-l-4 ${accentBorder} bg-white dark:bg-slate-900/90 p-5 shadow-sm transition hover:shadow-md`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <GroupBadge group={record.recipient_group} />
                      {supportTypeMeta && (
                        <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-black ${supportTypeMeta.tone}`}>
                          <supportTypeMeta.icon size={11} />
                          {supportTypeMeta.label}
                        </span>
                      )}
                      <span className="text-base font-black text-slate-900 dark:text-white">
                        {record.support_type}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {record.disbursement_method || 'MTN Mobile Money'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                      Recipient: <strong className="text-slate-800 dark:text-slate-100">{record.beneficiary_name}</strong>
                      {record.beneficiary_email && ` (${record.beneficiary_email})`}
                      {record.beneficiary_university && ` · ${record.beneficiary_university}`}
                      {` · ${record.support_date}`}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-lg font-black text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {Number(record.amount) > 0
                        ? `${Number(record.amount).toLocaleString()} ${record.currency || 'RWF'}`
                        : 'In-Kind'}
                    </span>
                    <div className="mt-1">
                      <StatusPill value={record.status || 'Disbursed'} />
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-2.5 bg-slate-50 dark:bg-slate-950/50 p-3 rounded-xl border border-slate-100 dark:border-slate-800/80 text-xs">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Account / MoMo</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {record.recipient_account || record.beneficiary_phone || 'Not provided'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Reference #</span>
                    <span className="font-mono font-bold text-blue-900 dark:text-yellow-400">
                      {record.reference_number || 'N/A'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">Prepared By</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {record.created_by_name || record.disbursed_by || 'System Admin'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">CEO Approval</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {record.approved_by_name
                        ? `${record.approved_by_name}${record.approved_at ? ` · ${new Date(record.approved_at).toLocaleDateString()}` : ''}`
                        : isPendingCeo
                          ? 'Awaiting CEO'
                          : 'Legacy Record'}
                    </span>
                  </div>
                </div>

                {record.details && (
                  <p className="mt-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed bg-slate-50/60 dark:bg-slate-950/40 px-3 py-2 rounded-lg border border-slate-100 dark:border-slate-800">
                    <strong>Notes:</strong> {record.details}
                  </p>
                )}

                {record.approval_notes && (
                  <p className={`mt-2 text-xs leading-relaxed px-3 py-2 rounded-lg border ${
                    isRejected
                      ? 'bg-red-50/70 border-red-200 text-red-800 dark:bg-red-950/30 dark:border-red-900 dark:text-red-300'
                      : 'bg-blue-50/70 border-blue-200 text-blue-900 dark:bg-blue-950/30 dark:border-blue-900 dark:text-blue-200'
                  }`}>
                    <strong>CEO Note:</strong> {record.approval_notes}
                  </p>
                )}

                {isCeo && !isDisbursed && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <input
                      type="text"
                      placeholder="Optional CEO approval/rejection note..."
                      value={ceoNoteDrafts[record.id] ?? record.approval_notes ?? ''}
                      onChange={(e) => setCeoNoteDrafts((prev) => ({ ...prev, [record.id]: e.target.value }))}
                      className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-800 dark:text-white outline-none focus:border-blue-500"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy || isApproved}
                        onClick={() => handleCeoDecision(record.id, 'approve')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 transition"
                      >
                        <CheckCircle2 size={14} />
                        <span>{isApproved ? 'Approved' : 'Approve Payment'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || isRejected}
                        onClick={() => handleCeoDecision(record.id, 'reject')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 hover:bg-red-100 text-red-700 dark:text-red-300 text-xs font-bold disabled:opacity-50 transition"
                      >
                        <XCircle size={14} />
                        <span>{isRejected ? 'Rejected' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                )}

                {isAdmin && (
                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isPendingCeo && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                          <Clock size={14} />
                          Waiting for CEO approval before disbursement
                        </span>
                      )}
                      {isApproved && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onChangeStatus?.(
                              `/api/program/financial-assistance/${record.id}`,
                              { status: 'Disbursed' },
                              `Marked as Disbursed! ${record.beneficiary_name} has been notified.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition"
                        >
                          <Send size={13} />
                          <span>Mark as Sent / Disbursed</span>
                        </button>
                      )}
                      {isDisbursed && (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={14} />
                          Approved &amp; Disbursed
                        </span>
                      )}
                      {isRejected && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            onChangeStatus?.(
                              `/api/program/financial-assistance/${record.id}`,
                              { status: 'Pending CEO Approval' },
                              'Payment order resubmitted to CEO for approval.'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-xs font-bold hover:bg-amber-100 transition"
                        >
                          <RotateCcw size={13} />
                          <span>Resubmit to CEO</span>
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteOrder(record)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 transition border border-red-200 dark:border-red-900/50"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create Payment Order Modal (Admin Only) */}
      {isAdmin && showCreateForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4"
          onClick={() => setShowCreateForm(false)}
        >
          <form
            onSubmit={handleCreateOrderSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-black text-slate-900 dark:text-white">
                  New Payment Order
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Choose a section and recipient. All orders go to the <strong>CEO for approval</strong> before disbursement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X size={16} />
              </button>
            </div>

            {/* 4 Recipient Sections */}
            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                1. Recipient Section *
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {SECTION_TABS.filter((t) => t.id !== 'all').map((tab) => {
                  const Icon = tab.icon;
                  const active = orderForm.recipient_group === tab.id;
                  const count = (recipientsByGroup[tab.id] || []).length;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => handleGroupSwitch(tab.id)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center gap-2.5 ${
                        active
                          ? 'border-blue-900 bg-blue-50 dark:border-yellow-400 dark:bg-blue-950/60 ring-2 ring-blue-900/15 dark:ring-yellow-400/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-blue-300 bg-slate-50/50 dark:bg-slate-950/40'
                      }`}
                    >
                      <span
                        className={`p-2 rounded-lg shrink-0 ${
                          active
                            ? 'bg-blue-900 text-yellow-400 dark:bg-yellow-400 dark:text-slate-950'
                            : 'bg-white dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        <Icon size={14} />
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-black text-slate-900 dark:text-white truncate">{tab.label}</span>
                        <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">{count}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quick Section-Specific Support Type Pills */}
            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                Quick Select {activeTabMeta?.label?.replace(/s$/, '') || 'Section'} Support Type
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(PURPOSE_SUGGESTIONS[orderForm.recipient_group] || []).map((opt) => {
                  const active = orderForm.support_type === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setOrderForm((p) => ({ ...p, support_type: opt }))}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${
                        active
                          ? 'border-blue-900 bg-blue-900 text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:border-blue-300'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Payment Details */}
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  2. Select {activeTabMeta?.label?.replace(/s$/, '') || 'Recipient'} *
                </span>
                <select
                  required
                  className={inputClass}
                  value={orderForm.beneficiary_id}
                  onChange={(e) => handleRecipientChange(e.target.value)}
                >
                  <option value="">-- Choose a {orderForm.recipient_group} --</option>
                  {activeTabMeta?.bulkId && currentFormRecipients.length > 0 && (
                    <option value={activeTabMeta.bulkId}>
                      ★ {activeTabMeta.bulkLabel} ({currentFormRecipients.length})
                    </option>
                  )}
                  {currentFormRecipients.map((person) => (
                    <option key={person.id} value={person.id}>
                      {person.name} · {person.email}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Type of Support / Purpose *
                </span>
                <input
                  required
                  type="text"
                  className={inputClass}
                  list={`purpose-list-${orderForm.recipient_group}`}
                  placeholder="Choose or type support type..."
                  value={orderForm.support_type}
                  onChange={(e) => setOrderForm((p) => ({ ...p, support_type: e.target.value }))}
                />
                <datalist id={`purpose-list-${orderForm.recipient_group}`}>
                  {(PURPOSE_SUGGESTIONS[orderForm.recipient_group] || []).map((opt) => (
                    <option key={opt} value={opt} />
                  ))}
                </datalist>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Amount (RWF) *
                </span>
                <input
                  required
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 60000"
                  className={inputClass}
                  value={orderForm.amount}
                  onChange={(e) => setOrderForm((p) => ({ ...p, amount: e.target.value }))}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Payment Method
                </span>
                <select
                  className={inputClass}
                  value={orderForm.disbursement_method}
                  onChange={(e) => setOrderForm((p) => ({ ...p, disbursement_method: e.target.value }))}
                >
                  <option value="MTN Mobile Money">MTN Mobile Money (MoMo)</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Bank Transfer (Bank of Kigali)">Bank Transfer (Bank of Kigali)</option>
                  <option value="Bank Transfer (Equity Bank Rwanda)">Bank Transfer (Equity Bank Rwanda)</option>
                  <option value="Direct University Tuition Payment">Direct University Tuition Payment</option>
                  <option value="Direct Equipment Procurement">Direct Equipment Procurement</option>
                  <option value="Cash Voucher">Cash Voucher</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Recipient MoMo Phone or Bank Account
                </span>
                <input
                  className={inputClass}
                  placeholder="e.g. +250 788 123 456 or Bank Acc #"
                  value={orderForm.recipient_account}
                  onChange={(e) => setOrderForm((p) => ({ ...p, recipient_account: e.target.value }))}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Payment Reference #
                </span>
                <input
                  className={inputClass}
                  placeholder="Auto-generated if left blank"
                  value={orderForm.reference_number}
                  onChange={(e) => setOrderForm((p) => ({ ...p, reference_number: e.target.value }))}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Payment Date *
                </span>
                <input
                  required
                  type="date"
                  className={inputClass}
                  value={orderForm.support_date}
                  onChange={(e) => setOrderForm((p) => ({ ...p, support_date: e.target.value }))}
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Prepared By
                </span>
                <input
                  className={inputClass}
                  value={orderForm.disbursed_by}
                  onChange={(e) => setOrderForm((p) => ({ ...p, disbursed_by: e.target.value }))}
                />
              </label>

              <label className="block sm:col-span-2">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Justification &amp; Notes for CEO (Optional)
                </span>
                <textarea
                  rows={2}
                  className={inputClass}
                  placeholder="Provide brief context for CEO approval..."
                  value={orderForm.details}
                  onChange={(e) => setOrderForm((p) => ({ ...p, details: e.target.value }))}
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 px-5 py-2.5 text-xs font-black text-white dark:text-slate-950 transition disabled:opacity-50"
              >
                {submitting && <LoaderCircle size={15} className="animate-spin" />}
                <Send size={14} />
                <span>Submit for CEO Approval</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
