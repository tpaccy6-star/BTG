import {
  BookOpen,
  Briefcase,
  Bus,
  FileText,
  GraduationCap,
  HeartHandshake,
  Home,
  Laptop,
  Sparkles,
  Users,
  Wallet
} from 'lucide-react';
import { classifyAssistanceBucket } from '../components/ScholarAssistanceSection';

export const SUPPORT_TYPES_BY_SECTION = {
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

export const DISBURSEMENT_SECTIONS = [
  { id: 'scholar', label: 'Scholars', singular: 'Scholar', icon: GraduationCap, accent: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800/80' },
  { id: 'teacher', label: 'Teachers', singular: 'Teacher', icon: BookOpen, accent: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/60 border-purple-200 dark:border-purple-800/80' },
  { id: 'mentor', label: 'Mentors', singular: 'Mentor', icon: HeartHandshake, accent: 'text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border-teal-200 dark:border-teal-800/80' },
  { id: 'staff', label: 'Staff', singular: 'Staff', icon: Briefcase, accent: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800/80' }
];

export function getBucketsForSection(section) {
  return SUPPORT_TYPES_BY_SECTION[section] || SUPPORT_TYPES_BY_SECTION.scholar;
}

export function classifySupportForSection(section, supportType) {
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

  if (/(salary|honorarium|payroll|wage|pay\b)/.test(text)) return 'salary';
  if (/(field|logistic|transport|fuel|travel|mission|site)/.test(text)) return 'field_logistics';
  if (/(equipment|laptop|computer|device|medical|bonus|special|emergency|welfare)/.test(text)) return 'other_staff';
  return 'operational';
}

export function findSupportBucketMeta(section, supportType) {
  const buckets = getBucketsForSection(section);
  const bucketId = classifySupportForSection(section, supportType);
  return buckets.find((b) => b.id === bucketId) || buckets[0];
}
