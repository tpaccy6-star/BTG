import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowDownToLine,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ClipboardList,
  Clock,
  Copy,
  Eye,
  FileText,
  LoaderCircle,
  Mail,
  MapPin,
  MessageSquare,
  Paperclip,
  Play,
  Plus,
  Radio,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  Upload,
  UserCheck,
  Users,
  Video,
  X
} from 'lucide-react';
import { getSocketClient } from '../utils/socketClient';
import { useRealtimeRefresh } from '../hooks/useRealtimeRefresh';
import ScheduleDateTimePicker, {
  isPastDateTime,
  toLocalDateTimeInput
} from './ScheduleDateTimePicker';

const inputClass =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:border-blue-400 dark:focus:ring-blue-950';
const buttonClass =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50';
const quietButtonClass =
  'inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:border-blue-300 hover:text-blue-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200';

const initialForm = (mentorName = '', isMentor = false) => ({
  program_name: '',
  title: '',
  mentor_name: mentorName,
  delivery_mode: isMentor ? 'online' : 'face_to_face',
  venue: '',
  scheduled_at: '',
  goal: '',
  notes: '',
  cohort_ids: [],
  scholar_ids: [],
  has_assignment: false,
  assignment_title: '',
  assignment_instructions: '',
  assignment_due_date: '',
  assignment_grading_optional: true,
  assignment_max_score: '100'
});

function formatDateTime(value) {
  if (!value) return 'Date & time TBA';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.valueOf())) return String(value);
  return parsed.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function formatFileSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function TeacherMentorshipSection({
  userRole,
  currentUser,
  request,
  onNotice,
  onError,
  onJoinLiveSession
}) {
  const isScholar = userRole === 'scholar' || userRole === 'beneficiary';
  const isMentor = userRole === 'mentor';
  const canManage = ['teacher', 'admin', 'mentor'].includes(userRole);

  const [sessions, setSessions] = useState([]);
  const [cohorts, setCohorts] = useState([]);
  const [allScholars, setAllScholars] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [launchingId, setLaunchingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const [modeFilter, setModeFilter] = useState(isMentor ? 'online' : 'all'); // 'all' | 'face_to_face' | 'online'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'Scheduled' | 'Completed' | 'Cancelled'
  const [searchQuery, setSearchQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showMentorExtras, setShowMentorExtras] = useState(false);
  const [form, setForm] = useState(() => initialForm(currentUser?.name || '', isMentor));
  const [initialRefFiles, setInitialRefFiles] = useState([]);
  const [initialAssignmentFile, setInitialAssignmentFile] = useState(null);

  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [sessionTab, setSessionTab] = useState({}); // { [sessionId]: 'overview' | 'attendance' | 'assignment' }
  const [attendanceDrafts, setAttendanceDrafts] = useState({}); // { [sessionId]: { [scholarId]: { status, notes } } }
  const [feedbackDrafts, setFeedbackDrafts] = useState({}); // { [submissionId]: { score, feedback } }
  const [assignmentSetupDraft, setAssignmentSetupDraft] = useState({}); // { [sessionId]: { title, instructions, due_date, max_score, grading_optional } }
  const [scholarSubmitDrafts, setScholarSubmitDrafts] = useState({}); // { [sessionId]: { notes, file } }
  const [rescheduleSessionId, setRescheduleSessionId] = useState(null);
  const [rescheduleValue, setRescheduleValue] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const sessionList = await request('/api/program/mentorship-sessions');
      setSessions(Array.isArray(sessionList) ? sessionList : []);

      if (canManage) {
        const [cohortList, scholarList] = await Promise.all([
          isMentor ? Promise.resolve([]) : request('/api/cohorts').catch(() => []),
          request('/api/program/beneficiaries').catch(() => [])
        ]);
        setCohorts(Array.isArray(cohortList) ? cohortList : []);
        setAllScholars(Array.isArray(scholarList) ? scholarList : []);
      }
    } catch (err) {
      onError?.(err.message || (isMentor ? 'Could not load mentorship sessions.' : 'Could not load courses.'));
    } finally {
      setLoading(false);
    }
  }, [canManage, isMentor, onError, request]);

  useEffect(() => {
    if (isMentor) {
      setModeFilter('online');
      setForm((prev) => ({
        ...prev,
        delivery_mode: 'online',
        venue: '',
        scholar_ids:
          prev.scholar_ids.length > 0
            ? prev.scholar_ids
            : allScholars.map((s) => s.id)
      }));
    }
  }, [isMentor, allScholars]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useRealtimeRefresh(['mentorship-sessions', 'live-sessions'], () => {
    if (!saving) loadAll();
  });

  // Real-time live classroom status updates via Socket.IO
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) return undefined;
    const socket = getSocketClient();
    const refresh = () => {
      loadAll();
    };
    socket.on('live:session-created', refresh);
    socket.on('live:session-started', refresh);
    socket.on('live:session-ended', refresh);
    socket.on('live:session-status-changed', refresh);
    return () => {
      socket.off('live:session-created', refresh);
      socket.off('live:session-started', refresh);
      socket.off('live:session-ended', refresh);
      socket.off('live:session-status-changed', refresh);
    };
  }, [loadAll]);

  const openLiveRoom = (liveSessionId) => {
    if (!liveSessionId) return;
    if (onJoinLiveSession) {
      onJoinLiveSession(liveSessionId);
    } else {
      window.location.hash = `#/live/${liveSessionId}`;
    }
  };

  const handleLaunchOrJoinLive = async (session) => {
    onError?.('');
    // If live session is already ended or already LIVE and user is scholar, jump directly
    if (session.live_session_id && (session.live_room_status === 'ENDED' || (!canManage && session.live_room_status === 'LIVE'))) {
      openLiveRoom(session.live_session_id);
      return;
    }

    setLaunchingId(session.id);
    try {
      const res = await request(`/api/program/mentorship-sessions/${session.id}/launch-live`, {
        method: 'POST'
      });
      if (res?.liveSessionId) {
        openLiveRoom(res.liveSessionId);
      } else {
        onError?.('Could not open the live classroom room.');
      }
    } catch (err) {
      onError?.(err.message || 'Could not start or join the live classroom.');
    } finally {
      setLaunchingId(null);
    }
  };

  const handleEndLiveRoom = async (session) => {
    if (!session.live_session_id) return;
    if (!window.confirm('End this live video class for all participants?')) return;
    setLaunchingId(session.id);
    onError?.('');
    try {
      await request(`/api/live-sessions/${session.live_session_id}/end`, { method: 'POST' });
      onNotice?.('Live video class ended.');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not end live class.');
    } finally {
      setLaunchingId(null);
    }
  };

  const handleCopyLiveLink = async (session) => {
    if (!session.live_session_id) return;
    const url = `${window.location.origin}/#/live/${session.live_session_id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(session.id);
      setTimeout(() => setCopiedId((cur) => (cur === session.id ? null : cur)), 2000);
    } catch {
      onError?.('Could not copy live class link.');
    }
  };

  // Scholars belonging to currently checked cohorts
  const cohortFilteredScholars = useMemo(() => {
    if (!form.cohort_ids.length) return allScholars;
    const set = new Set(form.cohort_ids.map(Number));
    return allScholars.filter((s) => set.has(Number(s.cohort_id)));
  }, [allScholars, form.cohort_ids]);

  const allCohortsSelected = cohorts.length > 0 && form.cohort_ids.length === cohorts.length;

  const toggleAllCohorts = (checked) => {
    if (checked) {
      const ids = cohorts.map((c) => Number(c.id));
      const matchingScholars = allScholars
        .filter((s) => ids.includes(Number(s.cohort_id)))
        .map((s) => s.id);
      setForm((prev) => ({
        ...prev,
        cohort_ids: ids,
        scholar_ids: matchingScholars.length ? matchingScholars : allScholars.map((s) => s.id)
      }));
    } else {
      setForm((prev) => ({ ...prev, cohort_ids: [], scholar_ids: [] }));
    }
  };

  const toggleCohort = (cohortId) => {
    const idNum = Number(cohortId);
    setForm((prev) => {
      const exists = prev.cohort_ids.includes(idNum);
      const nextCohortIds = exists
        ? prev.cohort_ids.filter((id) => id !== idNum)
        : [...prev.cohort_ids, idNum];
      const nextSet = new Set(nextCohortIds);
      const nextScholarIds = allScholars
        .filter((s) => nextSet.has(Number(s.cohort_id)))
        .map((s) => s.id);
      return {
        ...prev,
        cohort_ids: nextCohortIds,
        scholar_ids: nextScholarIds
      };
    });
  };

  const toggleScholar = (scholarId) => {
    setForm((prev) => {
      const exists = prev.scholar_ids.includes(scholarId);
      return {
        ...prev,
        scholar_ids: exists
          ? prev.scholar_ids.filter((id) => id !== scholarId)
          : [...prev.scholar_ids, scholarId]
      };
    });
  };

  const toggleAllVisibleScholars = (checked) => {
    setForm((prev) => ({
      ...prev,
      scholar_ids: checked ? cohortFilteredScholars.map((s) => s.id) : []
    }));
  };

  const handleCreateSession = async (event) => {
    event.preventDefault();
    onError?.('');
    onNotice?.('');

    const effectiveMode = isMentor ? 'online' : form.delivery_mode;

    if (isMentor) {
      if (!form.title.trim() && !form.program_name.trim()) {
        onError?.('Please enter a short session topic.');
        return;
      }
      if (!form.scholar_ids.length) {
        onError?.('Please select at least one assigned mentee.');
        return;
      }
    } else {
      if (!form.program_name.trim()) {
        onError?.('Please enter a Course Name.');
        return;
      }
      if (!form.cohort_ids.length && !form.scholar_ids.length) {
        onError?.('Please select at least one cohort or scholar.');
        return;
      }
    }
    if (effectiveMode === 'face_to_face' && !form.venue.trim()) {
      onError?.('Please enter the venue / place for this face-to-face course.');
      return;
    }
    if (effectiveMode === 'online' && !form.scheduled_at) {
      onError?.(
        isMentor
          ? 'Please pick a future date & time for this online mentorship session.'
          : 'Please select a future date & time for this online course so automatic email reminders can be scheduled.'
      );
      return;
    }
    if (form.scheduled_at && isPastDateTime(form.scheduled_at)) {
      onError?.(
        isMentor
          ? 'You cannot schedule a mentorship session in the past. Please choose a future date and time.'
          : 'You cannot schedule a course in the past. Please choose a future date and time.'
      );
      return;
    }
    if (form.has_assignment && form.assignment_due_date && isPastDateTime(form.assignment_due_date)) {
      onError?.('Assignment due date cannot be in the past. Please choose a future date and time.');
      return;
    }

    setSaving(true);
    try {
      const mentorTopic = form.title.trim() || form.program_name.trim();
      const payload = {
        program_name: isMentor ? (form.program_name.trim() || 'Online Mentorship') : form.program_name.trim(),
        title: isMentor ? mentorTopic : (form.title.trim() || form.program_name.trim()),
        mentor_name: form.mentor_name.trim() || currentUser?.name || (isMentor ? 'Rise Her Mentor' : 'Rise Her Teacher'),
        delivery_mode: effectiveMode,
        venue: effectiveMode === 'online' ? null : form.venue.trim(),
        scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
        goal: isMentor ? (form.goal.trim() || mentorTopic) : form.goal.trim(),
        notes: form.notes.trim(),
        cohort_ids: isMentor ? [] : form.cohort_ids,
        scholar_ids: form.scholar_ids,
        has_assignment: form.has_assignment,
        assignment_title: form.has_assignment ? form.assignment_title.trim() : '',
        assignment_instructions: form.has_assignment ? form.assignment_instructions.trim() : '',
        assignment_due_date:
          form.has_assignment && form.assignment_due_date
            ? new Date(form.assignment_due_date).toISOString()
            : null,
        assignment_grading_optional: form.assignment_grading_optional,
        assignment_max_score: Number(form.assignment_max_score) || 100
      };

      const created = await request('/api/program/mentorship-sessions', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      // Upload any initial reference materials
      for (const file of initialRefFiles) {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('category', 'reference');
        await request(`/api/program/mentorship-sessions/${created.id}/materials`, {
          method: 'POST',
          body: fd
        });
      }

      // Upload optional assignment brief file
      if (form.has_assignment && initialAssignmentFile) {
        const fd = new FormData();
        fd.append('file', initialAssignmentFile);
        fd.append('category', 'assignment_brief');
        await request(`/api/program/mentorship-sessions/${created.id}/materials`, {
          method: 'POST',
          body: fd
        });
      }

      onNotice?.(
        isMentor
          ? 'Online mentorship session scheduled! Selected mentees were notified and automatic email reminders (1 day before & exact time) are scheduled.'
          : effectiveMode === 'online'
            ? 'Online course created! Selected scholars were notified and automatic email reminders (1 day before & exact time) are scheduled.'
            : 'Face-to-face course created successfully.'
      );
      setForm({
        ...initialForm(currentUser?.name || '', isMentor),
        scholar_ids: isMentor ? allScholars.map((s) => s.id) : []
      });
      setInitialRefFiles([]);
      setInitialAssignmentFile(null);
      setShowMentorExtras(false);
      setShowCreateForm(false);
      setExpandedSessionId(created.id);
      await loadAll();
    } catch (err) {
      onError?.(err.message || (isMentor ? 'Could not schedule mentorship session.' : 'Could not create course.'));
    } finally {
      setSaving(false);
    }
  };

  const openSession = (session) => {
    if (expandedSessionId === session.id) {
      setExpandedSessionId(null);
      return;
    }
    setExpandedSessionId(session.id);
    setSessionTab((prev) => ({ ...prev, [session.id]: prev[session.id] || 'overview' }));

    // Seed attendance draft
    const draft = {};
    const existingMap = new Map((session.attendance || []).map((a) => [a.scholar_id, a]));
    (session.scholars || []).forEach((s) => {
      const rec = existingMap.get(s.id);
      draft[s.id] = {
        status: rec?.status || 'present',
        notes: rec?.notes || ''
      };
    });
    setAttendanceDrafts((prev) => ({ ...prev, [session.id]: draft }));

    // Seed feedback drafts
    const nextFeedback = {};
    (session.submissions || []).forEach((sub) => {
      nextFeedback[sub.id] = {
        score: sub.score ?? '',
        feedback: sub.feedback || ''
      };
    });
    setFeedbackDrafts((prev) => ({ ...prev, ...nextFeedback }));
  };

  const uploadSessionFile = async (sessionId, file, category) => {
    if (!file) return;
    setSaving(true);
    onError?.('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('category', category);
      await request(`/api/program/mentorship-sessions/${sessionId}/materials`, {
        method: 'POST',
        body: fd
      });
      onNotice?.(
        category === 'assignment_brief'
          ? 'Assignment file uploaded successfully.'
          : 'Reference material uploaded successfully.'
      );
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'File upload failed.');
    } finally {
      setSaving(false);
    }
  };

  const deleteMaterial = async (sessionId, materialId) => {
    setSaving(true);
    try {
      await request(`/api/program/mentorship-sessions/${sessionId}/materials/${materialId}`, {
        method: 'DELETE'
      });
      onNotice?.('Material removed.');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not delete material.');
    } finally {
      setSaving(false);
    }
  };

  const fetchFileBlob = async (url) => {
    const token = localStorage.getItem('token');
    // Fetch as base64 JSON so download-manager extensions (e.g. IDM) never hijack binary fetch() into 204
    const fetchUrl = url.includes('?') ? `${url}&format=base64` : `${url}?format=base64`;
    const response = await fetch(fetchUrl, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store'
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      throw new Error(payload?.detail || payload?.error || `Could not retrieve file (${response.status}).`);
    }
    const payload = await response.json();
    if (!payload?.data) {
      throw new Error('File content was empty.');
    }
    const binary = atob(payload.data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: payload.contentType || 'application/octet-stream' });
  };

  const viewFile = async (url) => {
    onError?.('');
    try {
      const blob = await fetchFileBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      window.open(blobUrl, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch (err) {
      onError?.(err.message || 'Could not open file.');
    }
  };

  const downloadFile = async (url, fileName) => {
    onError?.('');
    try {
      const blob = await fetchFileBlob(url);
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName || 'download';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
    } catch (err) {
      onError?.(err.message || 'Could not download file.');
    }
  };

  const saveAttendance = async (session) => {
    const draft = attendanceDrafts[session.id] || {};
    const records = (session.scholars || []).map((s) => ({
      scholar_id: s.id,
      status: draft[s.id]?.status || 'present',
      notes: draft[s.id]?.notes || ''
    }));
    if (!records.length) {
      onError?.(isMentor ? 'No mentees are assigned to this mentorship session.' : 'No scholars are assigned to this course.');
      return;
    }
    setSaving(true);
    onError?.('');
    try {
      await request(`/api/program/mentorship-sessions/${session.id}/attendance`, {
        method: 'PUT',
        body: JSON.stringify({ records })
      });
      onNotice?.('Attendance saved successfully.');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not save attendance.');
    } finally {
      setSaving(false);
    }
  };

  const markAllAttendance = (session, status) => {
    setAttendanceDrafts((prev) => {
      const current = { ...(prev[session.id] || {}) };
      (session.scholars || []).forEach((s) => {
        current[s.id] = { ...(current[s.id] || {}), status };
      });
      return { ...prev, [session.id]: current };
    });
  };

  const enableAssignmentForSession = async (session) => {
    const draft = assignmentSetupDraft[session.id] || {};
    if (draft.due_date && isPastDateTime(draft.due_date)) {
      onError?.('Assignment due date cannot be in the past. Please choose a future date and time.');
      return;
    }
    setSaving(true);
    onError?.('');
    try {
      await request(`/api/program/mentorship-sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          has_assignment: true,
          assignment_title: draft.title?.trim() || `${session.program_name} Assignment`,
          assignment_instructions: draft.instructions?.trim() || '',
          assignment_due_date: draft.due_date ? new Date(draft.due_date).toISOString() : null,
          assignment_grading_optional: draft.grading_optional !== false,
          assignment_max_score: Number(draft.max_score) || 100
        })
      });
      onNotice?.(isMentor ? 'Assignment added to mentorship session.' : 'Assignment added to course.');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not save assignment details.');
    } finally {
      setSaving(false);
    }
  };

  const saveSubmissionFeedback = async (sessionId, submissionId) => {
    const draft = feedbackDrafts[submissionId] || {};
    setSaving(true);
    onError?.('');
    try {
      await request(`/api/program/mentorship-sessions/${sessionId}/submissions/${submissionId}/feedback`, {
        method: 'PATCH',
        body: JSON.stringify({
          feedback: draft.feedback || '',
          score: draft.score === '' || draft.score === undefined ? null : Number(draft.score)
        })
      });
      onNotice?.('Feedback saved and scholar notified.');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not save feedback.');
    } finally {
      setSaving(false);
    }
  };

  const handleScholarSubmitAssignment = async (event, sessionId) => {
    event.preventDefault();
    const draft = scholarSubmitDrafts[sessionId] || {};
    if (!draft.file && !(draft.notes || '').trim()) {
      onError?.('Please upload your assignment file or enter your written response.');
      return;
    }
    setSaving(true);
    onError?.('');
    try {
      const fd = new FormData();
      if (draft.file) fd.append('file', draft.file);
      if (draft.notes) fd.append('notes', draft.notes);
      await request(`/api/program/mentorship-sessions/${sessionId}/submissions`, {
        method: 'POST',
        body: fd
      });
      onNotice?.('Assignment submitted successfully! Your teacher will review and share feedback.');
      setScholarSubmitDrafts((prev) => ({ ...prev, [sessionId]: { notes: '', file: null } }));
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not submit assignment.');
    } finally {
      setSaving(false);
    }
  };

  const updateSessionStatus = async (sessionId, status) => {
    setSaving(true);
    try {
      await request(`/api/program/mentorship-sessions/${sessionId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      onNotice?.(`${isMentor ? 'Mentorship session' : 'Course'} marked as ${status}.`);
      await loadAll();
    } catch (err) {
      onError?.(err.message || `Could not update ${isMentor ? 'session' : 'course'} status.`);
    } finally {
      setSaving(false);
    }
  };

  const openReschedule = (session) => {
    if (rescheduleSessionId === session.id) {
      setRescheduleSessionId(null);
      setRescheduleValue('');
      return;
    }
    const existing = session.scheduled_at ? new Date(session.scheduled_at) : null;
    const initialVal =
      existing && !Number.isNaN(existing.valueOf()) && existing.getTime() > Date.now()
        ? toLocalDateTimeInput(existing)
        : '';
    setRescheduleSessionId(session.id);
    setRescheduleValue(initialVal);
    setSessionTab((p) => ({ ...p, [session.id]: 'overview' }));
  };

  const saveReschedule = async (session) => {
    onError?.('');
    if (!rescheduleValue) {
      onError?.('Please pick a future date and time to reschedule.');
      return;
    }
    if (isPastDateTime(rescheduleValue)) {
      onError?.('Cannot reschedule to a past date and time. Please select an upcoming slot.');
      return;
    }
    setSaving(true);
    try {
      await request(`/api/program/mentorship-sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          scheduled_at: new Date(rescheduleValue).toISOString()
        })
      });
      onNotice?.(`${isMentor ? 'Mentorship session' : 'Course'} rescheduled successfully.`);
      setRescheduleSessionId(null);
      setRescheduleValue('');
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not reschedule session.');
    } finally {
      setSaving(false);
    }
  };

  const deleteSession = async (sessionId) => {
    if (
      !window.confirm(
        isMentor
          ? 'Delete this mentorship session and its uploaded materials?'
          : 'Delete this course and its uploaded materials?'
      )
    ) return;
    setSaving(true);
    try {
      await request(`/api/program/mentorship-sessions/${sessionId}`, { method: 'DELETE' });
      onNotice?.(isMentor ? 'Mentorship session deleted.' : 'Course deleted.');
      if (expandedSessionId === sessionId) setExpandedSessionId(null);
      await loadAll();
    } catch (err) {
      onError?.(err.message || (isMentor ? 'Could not delete mentorship session.' : 'Could not delete course.'));
    } finally {
      setSaving(false);
    }
  };

  const triggerManualReminder = async (sessionId) => {
    setSaving(true);
    onError?.('');
    try {
      const res = await request(`/api/program/mentorship-sessions/${sessionId}/send-reminder`, {
        method: 'POST',
        body: JSON.stringify({ type: 'scheduled' })
      });
      const count = res?.dispatch?.sentCount ?? 0;
      onNotice?.(`Email reminder dispatched to ${count} scholar(s).`);
      await loadAll();
    } catch (err) {
      onError?.(err.message || 'Could not send email reminder.');
    } finally {
      setSaving(false);
    }
  };

  const visibleBaseSessions = useMemo(
    () => (isMentor ? sessions.filter((s) => s.delivery_mode === 'online') : sessions),
    [isMentor, sessions]
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return visibleBaseSessions.filter((s) => {
      if (!isMentor && modeFilter !== 'all' && s.delivery_mode !== modeFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        s.title,
        s.program_name,
        s.mentor_name,
        s.venue,
        s.goal,
        ...(s.cohorts || []).map((c) => c.name)
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [isMentor, modeFilter, searchQuery, statusFilter, visibleBaseSessions]);

  const activeLiveSessions = useMemo(
    () => visibleBaseSessions.filter((s) => s.delivery_mode === 'online' && s.live_room_status === 'LIVE'),
    [visibleBaseSessions]
  );

  const summaryStats = useMemo(() => {
    const total = visibleBaseSessions.length;
    const onlineCount = visibleBaseSessions.filter((s) => s.delivery_mode === 'online').length;
    const f2fCount = visibleBaseSessions.filter((s) => s.delivery_mode === 'face_to_face').length;
    const scheduledCount = visibleBaseSessions.filter((s) => s.status === 'Scheduled').length;
    const completedCount = visibleBaseSessions.filter((s) => s.status === 'Completed').length;
    const totalMaterials = visibleBaseSessions.reduce(
      (sum, s) => sum + (s.reference_materials?.length || 0),
      0
    );
    const assignmentCount = visibleBaseSessions.filter((s) => s.has_assignment).length;
    const pendingReviews = visibleBaseSessions.reduce(
      (sum, s) =>
        sum + (s.submissions || []).filter((sub) => sub.status === 'submitted').length,
      0
    );
    const totalSubmissions = visibleBaseSessions.reduce(
      (sum, s) => sum + (s.submission_count || s.submissions?.length || 0),
      0
    );
    return {
      total,
      onlineCount,
      f2fCount,
      scheduledCount,
      completedCount,
      totalMaterials,
      assignmentCount,
      pendingReviews,
      totalSubmissions
    };
  }, [visibleBaseSessions]);

  return (
    <div className="space-y-5">
      {/* Executive KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all');
            if (!isMentor) setModeFilter('all');
          }}
          className="text-left rounded-[20px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm hover:border-blue-300 dark:hover:border-slate-700 transition group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
              {isMentor ? 'My Sessions' : 'Total Courses'}
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-yellow-400">
              {isMentor ? <Video size={15} /> : <BookOpen size={15} />}
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : summaryStats.total}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {isMentor
              ? 'Online mentorship only'
              : `${summaryStats.onlineCount} online · ${summaryStats.f2fCount} in-person`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((cur) => (cur === 'Scheduled' ? 'all' : 'Scheduled'))}
          className={`text-left rounded-[20px] border p-4 shadow-sm transition ${
            activeLiveSessions.length > 0
              ? 'border-emerald-300 bg-emerald-50/60 dark:border-emerald-800 dark:bg-emerald-950/30'
              : statusFilter === 'Scheduled'
                ? 'border-blue-900 bg-blue-50/40 dark:border-yellow-400 dark:bg-blue-950/30'
                : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {activeLiveSessions.length > 0 ? 'Live & Active' : 'Scheduled'}
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                activeLiveSessions.length > 0
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
              }`}
            >
              {activeLiveSessions.length > 0 ? <Radio size={15} className="animate-pulse" /> : <Calendar size={15} />}
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : activeLiveSessions.length > 0 ? activeLiveSessions.length : summaryStats.scheduledCount}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {activeLiveSessions.length > 0
              ? `${activeLiveSessions.length} live now · ${summaryStats.scheduledCount} scheduled`
              : `${summaryStats.completedCount} completed`}
          </p>
        </button>

        <div className="rounded-[20px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-400">
              Study Resources
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-yellow-400">
              <Paperclip size={15} />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : summaryStats.totalMaterials}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {summaryStats.assignmentCount} with assignment{summaryStats.assignmentCount === 1 ? '' : 's'}
          </p>
        </div>

        <div
          className={`rounded-[20px] border p-4 shadow-sm ${
            canManage && summaryStats.pendingReviews > 0
              ? 'border-amber-200 bg-amber-50/60 dark:border-amber-800/70 dark:bg-amber-950/30'
              : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
              {canManage ? 'Submissions' : 'Assignments'}
            </span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                canManage && summaryStats.pendingReviews > 0
                  ? 'bg-amber-500 text-white'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              <ClipboardCheck size={15} />
            </span>
          </div>
          <p className="mt-2.5 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {loading ? '—' : canManage ? summaryStats.pendingReviews : summaryStats.totalSubmissions}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
            {canManage
              ? summaryStats.pendingReviews > 0
                ? `Awaiting feedback · ${summaryStats.totalSubmissions} total`
                : `${summaryStats.totalSubmissions} total submitted`
              : `Submitted across ${summaryStats.assignmentCount} task${summaryStats.assignmentCount === 1 ? '' : 's'}`}
          </p>
        </div>
      </div>

      {/* Priority Live Online Class Banner */}
      {activeLiveSessions.length > 0 && (
        <div className="rounded-[22px] border-2 border-emerald-300/80 dark:border-emerald-800/80 bg-gradient-to-r from-emerald-50 via-white to-indigo-50 dark:from-emerald-950/50 dark:via-slate-900 dark:to-indigo-950/40 p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-ping" />
            <Radio size={14} />
            <span>
              {isMentor ? 'Live Online Mentorship In Progress' : 'Live Online Course In Progress'} ({activeLiveSessions.length})
            </span>
          </div>
          <div className="space-y-2.5">
            {activeLiveSessions.map((liveItem) => (
              <div
                key={liveItem.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-white/95 dark:bg-slate-900/90 p-3.5 shadow-sm"
              >
                <div className="min-w-0">
                  <p className="text-sm font-black text-slate-900 dark:text-white truncate">{liveItem.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {liveItem.program_name} · Facilitator: {liveItem.mentor_name}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={launchingId === liveItem.id}
                  onClick={() => handleLaunchOrJoinLive(liveItem)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-4 py-2.5 text-xs font-black text-white shadow-sm shrink-0 transition"
                >
                  {launchingId === liveItem.id ? <LoaderCircle size={14} className="animate-spin" /> : <Video size={14} />}
                  <span>{canManage ? 'Rejoin Live Room' : 'Join Live Class Now'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Unified Control & Filter Toolbar */}
      <div className="rounded-[22px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 sm:p-4 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap sm:flex-nowrap items-center gap-2.5 min-w-0">
            {canManage && (
              <button
                type="button"
                onClick={() => setShowCreateForm((v) => !v)}
                className={`${showCreateForm ? quietButtonClass : 'rise-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black tracking-wide'} shrink-0`}
              >
                {showCreateForm ? <X size={15} /> : <Plus size={15} />}
                <span>
                  {showCreateForm
                    ? 'Close Form'
                    : isMentor
                      ? 'Schedule Online Mentorship'
                      : 'Create Course'}
                </span>
              </button>
            )}

            <div className="relative flex-1 min-w-[200px]">
              <Search size={14} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isMentor
                    ? 'Search your online mentorship sessions, topics, or goals…'
                    : 'Search courses, topics, cohorts, facilitators, or venues…'
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/60 pl-9 pr-8 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-900 dark:focus:border-yellow-400 focus:bg-white dark:focus:bg-slate-950 transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                >
                  <X size={13} />
                </button>
              )}
            </div>
          </div>

          {isMentor ? (
            <div className="inline-flex items-center gap-1.5 self-start lg:self-auto rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 px-3 py-2 text-xs font-bold text-indigo-800 dark:text-indigo-300 shrink-0">
              <Video size={13} />
              <span>Online Mentorship Only ({filteredSessions.length})</span>
            </div>
          ) : (
            <div className="inline-flex self-start lg:self-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1 shrink-0">
              {[
                { id: 'all', label: `All (${summaryStats.total})` },
                { id: 'online', label: `Online (${summaryStats.onlineCount})` },
                { id: 'face_to_face', label: `In-Person (${summaryStats.f2fCount})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setModeFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    modeFilter === tab.id
                      ? 'bg-[#1a365f] text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Secondary Status Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80 pt-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-1">
              Status:
            </span>
            {[
              { id: 'all', label: 'All' },
              { id: 'Scheduled', label: 'Scheduled' },
              { id: 'Completed', label: 'Completed' },
              { id: 'Cancelled', label: 'Cancelled' }
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setStatusFilter(st.id)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                  statusFilter === st.id
                    ? 'bg-blue-50 text-blue-900 border border-blue-200 dark:bg-blue-950 dark:text-yellow-400 dark:border-blue-800'
                    : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-transparent'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
            Showing {filteredSessions.length} of {visibleBaseSessions.length} {isMentor ? 'session' : 'course'}
            {visibleBaseSessions.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {/* Create Course / Online Mentorship Form */}
      <AnimatePresence initial={false}>
      {canManage && showCreateForm && (
        <motion.form
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.18 }}
          onSubmit={handleCreateSession}
          className="rounded-[24px] border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-md overflow-hidden"
        >
          <div className="relative bg-gradient-to-r from-[#0f2447] via-[#1a365f] to-[#10284b] px-5 py-4 sm:px-6 sm:py-5 text-white flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-yellow-400 text-[#10284b] shadow-sm">
                {isMentor ? <Video size={18} /> : <BookOpen size={18} />}
              </span>
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  {isMentor ? 'Quick Online Mentorship' : 'Create New Course'}
                </h2>
                <p className="text-xs text-blue-100/80 mt-0.5 leading-relaxed">
                  {isMentor
                    ? 'Pick a topic, your mentee(s), and an upcoming time — your Live Classroom & reminders are created automatically.'
                    : 'Choose Face-to-Face or Online, select one or multiple cohorts, upload reference materials, and optionally attach an assignment.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              aria-label="Close form"
              className="rounded-xl bg-white/10 hover:bg-white/20 p-2 text-white transition shrink-0"
            >
              <X size={16} />
            </button>
          </div>

          {isMentor ? (
            <div className="p-5 sm:p-6 space-y-5">
              {/* Quick Topic + 1-Tap Chips */}
              <div className="space-y-2">
                <label className="block">
                  <span className="mb-1.5 block text-xs font-black text-slate-700 dark:text-slate-200">
                    Session Topic *
                  </span>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Weekly Check-in, Career Guidance, CV Review..."
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                    className={inputClass}
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'Weekly Check-in',
                    'Career Guidance',
                    'Academic Support',
                    'CV & Interview Prep',
                    'Leadership Coaching'
                  ].map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, title: topic }))}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                        form.title === topic
                          ? 'border-[#1a365f] bg-[#1a365f] text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:border-blue-400'
                      }`}
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </div>

              {/* Assigned Mentees Pills (Pre-selected) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                    Mentees * ({form.scholar_ids.length}/{allScholars.length})
                  </span>
                  {allScholars.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        toggleAllVisibleScholars(
                          !allScholars.every((s) => form.scholar_ids.includes(s.id))
                        )
                      }
                      className="text-[11px] font-bold text-blue-900 dark:text-yellow-400 hover:underline"
                    >
                      {allScholars.every((s) => form.scholar_ids.includes(s.id))
                        ? 'Clear all'
                        : 'Select all'}
                    </button>
                  )}
                </div>
                {allScholars.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-500">
                    No mentees are assigned to your account yet. Contact staff to assign mentees.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {allScholars.map((scholar) => {
                      const checked = form.scholar_ids.includes(scholar.id);
                      return (
                        <button
                          key={scholar.id}
                          type="button"
                          onClick={() => toggleScholar(scholar.id)}
                          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                            checked
                              ? 'border-[#1a365f] bg-blue-50 text-[#1a365f] dark:border-yellow-400 dark:bg-blue-950/50 dark:text-yellow-300'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          <span
                            className={`flex h-4 w-4 items-center justify-center rounded-md border ${
                              checked
                                ? 'border-[#1a365f] bg-[#1a365f] text-white dark:border-yellow-400 dark:bg-yellow-400 dark:text-slate-950'
                                : 'border-slate-300 dark:border-slate-600'
                            }`}
                          >
                            {checked && <Check size={11} />}
                          </span>
                          <span>{scholar.full_name || scholar.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Compact Future-Only Schedule Picker */}
              <ScheduleDateTimePicker
                compact
                required
                isOnline
                value={form.scheduled_at}
                onChange={(nextVal) => setForm((p) => ({ ...p, scheduled_at: nextVal }))}
                label="Date & Time"
                helperText="Online-only live room · automatic 1-day & start-time reminders."
              />

              {/* Optional Quick Note */}
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                  Short Agenda / Note (Optional)
                </span>
                <input
                  type="text"
                  placeholder="Optional talking points or prep note..."
                  value={form.goal}
                  onChange={(e) => setForm((p) => ({ ...p, goal: e.target.value }))}
                  className={inputClass}
                />
              </label>

              {/* Collapsible Optional Extras (Materials & Follow-up Assignment) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 p-3">
                <button
                  type="button"
                  onClick={() => setShowMentorExtras((v) => !v)}
                  className="w-full flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Paperclip size={13} className="text-blue-900 dark:text-yellow-400" />
                    <span>Add reference file or follow-up assignment (optional)</span>
                  </span>
                  {showMentorExtras ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                </button>

                {showMentorExtras && (
                  <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                        Reference File(s) (Optional)
                      </span>
                      <input
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                        onChange={(e) => setInitialRefFiles(Array.from(e.target.files || []))}
                        className={inputClass}
                      />
                    </label>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.has_assignment}
                        onChange={(e) => setForm((p) => ({ ...p, has_assignment: e.target.checked }))}
                        className="rounded border-slate-300 text-blue-900"
                      />
                      <span>Include optional follow-up assignment</span>
                    </label>
                    {form.has_assignment && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          placeholder="Assignment title"
                          value={form.assignment_title}
                          onChange={(e) => setForm((p) => ({ ...p, assignment_title: e.target.value }))}
                          className={inputClass}
                        />
                        <input
                          type="datetime-local"
                          min={toLocalDateTimeInput(new Date())}
                          value={form.assignment_due_date}
                          onChange={(e) => setForm((p) => ({ ...p, assignment_due_date: e.target.value }))}
                          className={inputClass}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCreateForm(false)}
                  className={quietButtonClass}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    saving ||
                    !form.scheduled_at ||
                    isPastDateTime(form.scheduled_at) ||
                    (form.has_assignment && isPastDateTime(form.assignment_due_date))
                  }
                  className="rise-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black tracking-wide disabled:opacity-50"
                >
                  {saving && <LoaderCircle size={15} className="animate-spin" />}
                  <span>Schedule Session</span>
                </button>
              </div>
            </div>
          ) : (
          <div className="p-5 sm:p-6 space-y-6">
          {/* STEP 1: Format & Schedule */}
          <div className="space-y-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a365f] text-[11px] font-black text-yellow-400">
                1
              </span>
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">
                {isMentor ? 'Online Mentorship Schedule' : 'Format & Schedule'}
              </h3>
            </div>

          {/* Delivery Mode Selector (Teachers / Admins only — Mentors are strictly Online) */}
          {!isMentor && (
            <div className="space-y-2">
              <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                Course Format *
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, delivery_mode: 'face_to_face' }))}
                  className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                    form.delivery_mode === 'face_to_face'
                      ? 'border-blue-900 bg-blue-50/70 dark:border-yellow-400 dark:bg-blue-950/30 ring-2 ring-blue-900/15'
                      : 'border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="p-2.5 rounded-xl bg-blue-900 text-yellow-400 shrink-0">
                    <MapPin size={18} />
                  </span>
                  <div>
                    <span className="block text-sm font-black text-slate-900 dark:text-white">
                      Face-to-Face (Offline)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Specify physical venue, upload reference materials, take attendance &amp; optional assignment.
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, delivery_mode: 'online', venue: '' }))}
                  className={`p-4 rounded-2xl border text-left transition-all flex items-start gap-3 ${
                    form.delivery_mode === 'online'
                      ? 'border-blue-900 bg-blue-50/70 dark:border-yellow-400 dark:bg-blue-950/30 ring-2 ring-blue-900/15'
                      : 'border-slate-200 dark:border-slate-700 hover:border-blue-300'
                  }`}
                >
                  <span className="p-2.5 rounded-xl bg-indigo-600 text-white shrink-0">
                    <Video size={18} />
                  </span>
                  <div>
                    <span className="block text-sm font-black text-slate-900 dark:text-white">
                      Online Course
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Integrated Live Video Classroom (camera, mic, screen share, chat &amp; reactions), automatic email reminders, materials, attendance &amp; assignment.
                    </span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {(isMentor || form.delivery_mode === 'online') && (
            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/80 dark:bg-indigo-950/30 p-3.5 flex items-start gap-3">
              <Video size={18} className="text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
              <div className="text-xs text-indigo-950 dark:text-indigo-200 space-y-1">
                <p className="font-black">
                  {isMentor ? 'Online Mentorship · Integrated Live Classroom' : 'Integrated Rise Her Live Classroom Ready'}
                </p>
                <p>
                  {isMentor
                    ? 'Mentor sessions are online-only. Saving automatically creates a live WebRTC classroom for your assigned mentees with automatic email reminders '
                    : 'Saving this course automatically creates a live WebRTC video classroom with screen sharing, live chat, hand-raising, reactions, and automatic attendance sync. Invited scholars receive a direct room link by email and automatic reminders '}
                  <strong>1 day before</strong> and at the <strong>exact start time</strong>.
                </p>
              </div>
            </div>
          )}

          {/* Visual Future-Only Schedule Picker */}
          <ScheduleDateTimePicker
            value={form.scheduled_at}
            onChange={(nextVal) => setForm((p) => ({ ...p, scheduled_at: nextVal }))}
            required={isMentor || form.delivery_mode === 'online'}
            isOnline={isMentor || form.delivery_mode === 'online'}
            label={isMentor ? 'Mentorship Date & Time' : 'Course Date & Time'}
            helperText={
              isMentor || form.delivery_mode === 'online'
                ? 'Required for live room scheduling and automatic reminders. Past dates and times are blocked.'
                : 'Choose an upcoming date & time for this face-to-face course. Past slots are blocked.'
            }
          />

          {!isMentor && form.delivery_mode === 'face_to_face' && (
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Venue / Place *
              </span>
              <input
                type="text"
                required
                placeholder="e.g. UR CST Main Hall, Room 204"
                value={form.venue}
                onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                className={inputClass}
              />
            </label>
          )}
          </div>

          {/* STEP 2: Course / Session Details */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a365f] text-[11px] font-black text-yellow-400">
                2
              </span>
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">
                {isMentor ? 'Mentorship Details' : 'Course Details'}
              </h3>
            </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {isMentor ? 'Mentorship Focus / Program *' : 'Course Name *'}
              </span>
              <input
                type="text"
                required
                list="mentorship-program-suggestions"
                placeholder={
                  isMentor
                    ? 'e.g. 1-on-1 Career Mentorship, Academic Coaching'
                    : 'e.g. Career Readiness, Leadership & Entrepreneurship'
                }
                value={form.program_name}
                onChange={(e) => setForm((p) => ({ ...p, program_name: e.target.value }))}
                className={inputClass}
              />
              <datalist id="mentorship-program-suggestions">
                {isMentor ? (
                  <>
                    <option value="1-on-1 Career Mentorship" />
                    <option value="Academic Coaching & Study Check-in" />
                    <option value="Leadership & Confidence Coaching" />
                    <option value="CV & Interview Preparation" />
                    <option value="Personal Development Check-in" />
                  </>
                ) : (
                  <>
                    <option value="Career Readiness Course" />
                    <option value="Entrepreneurship & Innovation" />
                    <option value="Professional English & Communication" />
                    <option value="Life Skills & Leadership" />
                    <option value="STEM & Academic Excellence" />
                  </>
                )}
              </datalist>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {isMentor ? 'Session Topic / Title' : 'Course Topic / Title'}
              </span>
              <input
                type="text"
                placeholder="e.g. CV Clinic & Mock Interviews (optional)"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className={inputClass}
              />
            </label>
          </div>
          </div>

          {/* STEP 3: Audience */}
          <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a365f] text-[11px] font-black text-yellow-400">
                3
              </span>
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">
                {isMentor ? 'Assigned Mentees' : 'Target Cohorts & Scholars'}
              </h3>
            </div>

          {/* Cohort Checkboxes (Teacher/Admin) & Assigned Mentees / Scholars Selection */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 p-4 space-y-3">
            {!isMentor ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Select Cohorts *
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Check one, multiple, or all cohorts to include in this course.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs font-bold text-blue-900 dark:text-yellow-400">
                    <input
                      type="checkbox"
                      checked={allCohortsSelected}
                      onChange={(e) => toggleAllCohorts(e.target.checked)}
                      className="rounded border-slate-300 text-blue-900 focus:ring-blue-500"
                    />
                    <span>Select All Cohorts ({cohorts.length})</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {cohorts.map((cohort) => {
                    const checked = form.cohort_ids.includes(Number(cohort.id));
                    const count = allScholars.filter((s) => Number(s.cohort_id) === Number(cohort.id)).length;
                    return (
                      <label
                        key={cohort.id}
                        className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'border-blue-900 bg-blue-50 dark:border-yellow-400 dark:bg-blue-950/40'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-blue-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCohort(cohort.id)}
                          className="rounded border-slate-300 text-blue-900 focus:ring-blue-500"
                        />
                        <div className="min-w-0">
                          <span className="block text-xs font-bold text-slate-800 dark:text-white truncate">
                            {cohort.name}
                          </span>
                          <span className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {count} registered scholar{count === 1 ? '' : 's'}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </>
            ) : (
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  Select Assigned Mentee(s) *
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Mentors can only schedule online sessions with their assigned mentee(s). Only sessions you schedule appear here.
                </p>
                {cohortFilteredScholars.length === 0 && (
                  <p className="mt-2 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-3 text-xs text-slate-500">
                    No mentees are assigned to your account yet. Contact staff if you need mentee assignments updated.
                  </p>
                )}
              </div>
            )}

            {/* Individual Scholars Selection (for attendance & online automatic email reminders) */}
            {cohortFilteredScholars.length > 0 && (
              <div className={`${isMentor ? '' : 'pt-3 border-t border-slate-200/80 dark:border-slate-800'} space-y-2`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    {isMentor ? 'Selected Mentees' : 'Selected Scholars'} ({form.scholar_ids.length} of {cohortFilteredScholars.length})
                    {form.delivery_mode === 'online' && (
                      <span className="ml-2 text-indigo-700 dark:text-indigo-300">
                        · Email reminders will be sent automatically to these scholars
                      </span>
                    )}
                  </span>
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-900 dark:text-yellow-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={
                        cohortFilteredScholars.length > 0 &&
                        cohortFilteredScholars.every((s) => form.scholar_ids.includes(s.id))
                      }
                      onChange={(e) => toggleAllVisibleScholars(e.target.checked)}
                      className="rounded border-slate-300 text-blue-900"
                    />
                    <span>Select All Listed Scholars</span>
                  </label>
                </div>
                <div className="max-h-40 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pr-1">
                  {cohortFilteredScholars.map((scholar) => {
                    const checked = form.scholar_ids.includes(scholar.id);
                    return (
                      <label
                        key={scholar.id}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs cursor-pointer ${
                          checked
                            ? 'border-blue-300 bg-white dark:border-blue-800 dark:bg-slate-900'
                            : 'border-transparent bg-white/50 dark:bg-slate-900/40 opacity-75'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleScholar(scholar.id)}
                          className="rounded border-slate-300 text-blue-900"
                        />
                        <div className="min-w-0">
                          <span className="block font-bold text-slate-800 dark:text-white truncate">
                            {scholar.full_name || scholar.name}
                          </span>
                          <span className="block text-[10px] text-slate-400 truncate">
                            {scholar.email}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </div>

          {/* STEP 4: Objectives, Materials & Optional Assignment */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#1a365f] text-[11px] font-black text-yellow-400">
                4
              </span>
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-slate-700 dark:text-slate-200">
                Objectives, Materials &amp; Assignment
              </h3>
            </div>

          {/* Goal & Notes */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                {isMentor ? 'Session Goal & Objectives *' : 'Course Goal & Learning Objectives *'}
              </span>
              <textarea
                required
                rows={3}
                placeholder={isMentor ? 'What will your mentee(s) achieve in this online mentorship session?' : 'What will scholars achieve in this course?'}
                value={form.goal}
                onChange={(e) => setForm((p) => ({ ...p, goal: e.target.value }))}
                className={inputClass}
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-600 dark:text-slate-300">
                Additional Notes (Optional)
              </span>
              <textarea
                rows={3}
                placeholder="Preparation instructions, agenda items, or follow-up details..."
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                className={inputClass}
              />
            </label>
          </div>

          {/* Reference Material Upload */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Upload size={14} className="text-blue-900 dark:text-yellow-400" />
              Reference Materials Used in This Lesson (Optional — you can also upload more later)
            </span>
            <input
              type="file"
              multiple
              accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
              onChange={(e) => setInitialRefFiles(Array.from(e.target.files || []))}
              className={inputClass}
            />
            {initialRefFiles.length > 0 && (
              <p className="text-[11px] font-semibold text-blue-900 dark:text-yellow-400">
                Ready to upload: {initialRefFiles.map((f) => f.name).join(', ')}
              </p>
            )}
          </div>

          {/* Optional Assignment Toggle & Config */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={form.has_assignment}
                onChange={(e) => setForm((p) => ({ ...p, has_assignment: e.target.checked }))}
                className="rounded border-slate-300 text-blue-900 focus:ring-blue-500"
              />
              <div>
                <span className="block text-xs font-black text-slate-800 dark:text-white">
                  Include Assignment (Optional)
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                  Scholars can upload their completed assignment, and you can review &amp; give feedback (marking/score is optional).
                </span>
              </div>
            </label>

            {form.has_assignment && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Assignment Title
                  </span>
                  <input
                    type="text"
                    placeholder="e.g. Career Action Plan Reflection"
                    value={form.assignment_title}
                    onChange={(e) => setForm((p) => ({ ...p, assignment_title: e.target.value }))}
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Due Date (Optional · Future Only)
                  </span>
                  <input
                    type="datetime-local"
                    min={toLocalDateTimeInput(new Date())}
                    value={form.assignment_due_date}
                    onChange={(e) => setForm((p) => ({ ...p, assignment_due_date: e.target.value }))}
                    className={inputClass}
                  />
                  {form.assignment_due_date && isPastDateTime(form.assignment_due_date) && (
                    <span className="mt-1 block text-[11px] font-bold text-red-600 dark:text-red-400">
                      Due date cannot be in the past.
                    </span>
                  )}
                </label>

                <label className="block sm:col-span-2">
                  <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Assignment Instructions
                  </span>
                  <textarea
                    rows={2}
                    placeholder="Describe what scholars should submit..."
                    value={form.assignment_instructions}
                    onChange={(e) => setForm((p) => ({ ...p, assignment_instructions: e.target.value }))}
                    className={inputClass}
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600 dark:text-slate-300">
                    Upload Assignment Handout / File (Optional)
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                    onChange={(e) => setInitialAssignmentFile(e.target.files?.[0] || null)}
                    className={inputClass}
                  />
                </label>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.assignment_grading_optional}
                      onChange={(e) => setForm((p) => ({ ...p, assignment_grading_optional: e.target.checked }))}
                      className="rounded border-slate-300 text-blue-900"
                    />
                    <span>Marking is Optional (feedback-first)</span>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[11px] font-bold text-slate-500">
                      Optional Max Score (when marking)
                    </span>
                    <input
                      type="number"
                      min="1"
                      max="1000"
                      value={form.assignment_max_score}
                      onChange={(e) => setForm((p) => ({ ...p, assignment_max_score: e.target.value }))}
                      className={inputClass}
                    />
                  </label>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className={quietButtonClass}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                saving ||
                isPastDateTime(form.scheduled_at) ||
                (form.has_assignment && isPastDateTime(form.assignment_due_date))
              }
              className="rise-btn-primary inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-black tracking-wide disabled:opacity-50"
            >
              {saving && <LoaderCircle size={15} className="animate-spin" />}
              <span>Save Course</span>
            </button>
          </div>
          </div>
          </div>
          )}
        </motion.form>
      )}
      </AnimatePresence>

      {/* Sessions / Courses List */}
      {loading ? (
        <div className="space-y-3.5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-[22px] border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-sm animate-pulse space-y-3"
            >
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-slate-200/80 dark:bg-slate-800 shrink-0" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-40 rounded-full bg-slate-200/80 dark:bg-slate-800" />
                  <div className="h-4 w-2/3 rounded-full bg-slate-200/80 dark:bg-slate-800" />
                </div>
              </div>
              <div className="flex gap-2">
                <div className="h-6 w-28 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-6 w-32 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
                <div className="h-6 w-24 rounded-lg bg-slate-100 dark:bg-slate-800/70" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredSessions.length === 0 ? (
        <div className="rounded-[24px] border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-yellow-400">
            {searchQuery || statusFilter !== 'all' || (!isMentor && modeFilter !== 'all') ? (
              <Search size={24} />
            ) : isMentor ? (
              <Video size={24} />
            ) : (
              <BookOpen size={24} />
            )}
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              {searchQuery || statusFilter !== 'all' || (!isMentor && modeFilter !== 'all')
                ? `No matching ${isMentor ? 'sessions' : 'courses'} found`
                : isMentor
                  ? 'No online mentorship sessions scheduled yet'
                  : 'No courses scheduled yet'}
            </h3>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              {searchQuery || statusFilter !== 'all' || (!isMentor && modeFilter !== 'all')
                ? 'Try clearing your search or status filter to view all available items.'
                : canManage
                  ? isMentor
                    ? 'Click "Schedule Online Mentorship" to schedule an online session with your assigned mentee(s).'
                    : 'Click "Create Course" to schedule an Online or Face-to-Face course for one or more cohorts.'
                  : 'Your upcoming Online and Face-to-Face courses will appear here.'}
            </p>
          </div>
          {(searchQuery || statusFilter !== 'all' || (!isMentor && modeFilter !== 'all')) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
                if (!isMentor) setModeFilter('all');
              }}
              className={quietButtonClass}
            >
              Reset Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSessions.map((session) => {
            const isOnline = session.delivery_mode === 'online';
            const isLiveNow = isOnline && session.live_room_status === 'LIVE';
            const isExpanded = expandedSessionId === session.id;
            const activeTab = sessionTab[session.id] || 'overview';
            const mySubmission = isScholar
              ? (session.submissions || []).find((s) => s.scholar_id === currentUser?.id)
              : null;
            const myAttendance = isScholar
              ? (session.attendance || []).find((a) => a.scholar_id === currentUser?.id)
              : null;
            const attendancePresent = session.attendance_summary?.present || 0;
            const attendanceTotal = session.scholar_count || 0;
            const attendancePct = attendanceTotal > 0 ? Math.round((attendancePresent / attendanceTotal) * 100) : 0;
            const pendingCount = (session.submissions || []).filter((s) => s.status === 'submitted').length;
            const materialsCount = session.reference_materials?.length || 0;

            const accentBar = isLiveNow
              ? 'from-emerald-500 via-teal-400 to-emerald-500'
              : session.status === 'Cancelled'
                ? 'from-red-400 via-rose-400 to-slate-300'
                : session.status === 'Completed'
                  ? 'from-emerald-500 to-blue-800'
                  : isOnline
                    ? 'from-indigo-600 via-blue-700 to-sky-400'
                    : 'from-[#1a365f] via-[#f74f22] to-[#fdc306]';

            return (
              <article
                key={session.id}
                className={`rounded-[22px] border bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-all overflow-hidden ${
                  isLiveNow
                    ? 'border-emerald-300 dark:border-emerald-700/80'
                    : isExpanded
                      ? 'border-blue-300 dark:border-blue-800'
                      : 'border-slate-200/85 dark:border-slate-800'
                }`}
              >
                {/* Top visual status accent strip */}
                <div className={`h-1 w-full bg-gradient-to-r ${accentBar}`} />

                {/* Course / Session Header Card */}
                <div className="p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 sm:gap-4 min-w-0 flex-1">
                    {/* Format Icon Badge */}
                    <div
                      className={`hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-sm ${
                        isLiveNow
                          ? 'bg-emerald-600 text-white'
                          : isOnline
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800'
                            : 'bg-[#1a365f] text-[#fdc306]'
                      }`}
                    >
                      {isLiveNow ? (
                        <Radio size={20} className="animate-pulse" />
                      ) : isOnline ? (
                        <Video size={20} />
                      ) : (
                        <MapPin size={20} />
                      )}
                    </div>

                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                            isOnline
                              ? isLiveNow
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                                : session.live_room_status === 'ENDED'
                                  ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                                  : 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800'
                              : 'bg-orange-50 text-orange-800 dark:bg-orange-950/50 dark:text-orange-300 border border-orange-200/80 dark:border-orange-800'
                          }`}
                        >
                          {isOnline ? (
                            isLiveNow ? (
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
                            ) : (
                              <Video size={10} />
                            )
                          ) : (
                            <MapPin size={10} />
                          )}
                          {isOnline
                            ? isLiveNow
                              ? 'Online · LIVE NOW'
                              : session.live_room_status === 'ENDED'
                                ? 'Online · Live Ended'
                                : 'Online · Live Classroom'
                            : 'Face-to-Face'}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-900 dark:bg-blue-950 dark:text-yellow-400 border border-blue-200/60 dark:border-blue-900">
                          {session.program_name}
                        </span>
                        {!isMentor && session.session_kind === 'mentorship' && (
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-purple-50 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800">
                            Mentor Session
                          </span>
                        )}
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-black ${
                            session.status === 'Completed'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                              : session.status === 'Cancelled'
                                ? 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                          }`}
                        >
                          {session.status}
                        </span>
                      </div>

                      <div>
                        <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                          {session.title}
                        </h3>
                        {session.goal && !isExpanded && (
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2 max-w-3xl leading-relaxed">
                            {session.goal}
                          </p>
                        )}
                      </div>

                      {/* Scannable Metadata Pills */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px] font-semibold">
                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-1 text-slate-600 dark:text-slate-300">
                          <Calendar size={12} className="text-slate-400" />
                          {formatDateTime(session.scheduled_at)}
                        </span>

                        {isOnline ? (
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 ${
                              isLiveNow
                                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-700 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-300'
                                : session.live_room_status === 'ENDED'
                                  ? 'bg-slate-50 border-slate-200/70 text-slate-500 dark:bg-slate-800/60 dark:border-slate-700 dark:text-slate-400'
                                  : 'bg-indigo-50/70 border-indigo-200/70 text-indigo-700 dark:bg-indigo-950/40 dark:border-indigo-800 dark:text-indigo-300'
                            }`}
                          >
                            {isLiveNow ? <Radio size={12} /> : <Video size={12} />}
                            {isLiveNow
                              ? session.live_active_scholars?.length
                                ? `Live · ${session.live_active_scholars.length} in room`
                                : 'Live Room Active'
                              : session.live_room_status === 'ENDED'
                                ? `Ended${session.live_joined_count ? ` · ${session.live_joined_count} joined` : ''}`
                                : 'Live Classroom Ready'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-1 text-slate-700 dark:text-slate-200">
                            <MapPin size={12} className="text-[#f74f22]" />
                            {session.venue || 'Venue TBA'}
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-1 text-slate-600 dark:text-slate-300 tabular-nums">
                          <Users size={12} className="text-slate-400" />
                          {session.scholar_count} {isMentor ? (session.scholar_count === 1 ? 'Mentee' : 'Mentees') : (session.scholar_count === 1 ? 'Scholar' : 'Scholars')}
                        </span>

                        {materialsCount > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-1 text-slate-600 dark:text-slate-300 tabular-nums">
                            <Paperclip size={11} className="text-slate-400" />
                            {materialsCount} file{materialsCount === 1 ? '' : 's'}
                          </span>
                        )}

                        {!isScholar && (session.attendance_summary?.marked || 0) > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/70 px-2.5 py-1 text-emerald-700 dark:text-emerald-300 tabular-nums">
                            <UserCheck size={12} />
                            {attendancePresent}/{attendanceTotal} present ({attendancePct}%)
                          </span>
                        )}

                        {session.has_assignment && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 tabular-nums ${
                              canManage && pendingCount > 0
                                ? 'bg-amber-50 border-amber-200 text-amber-800 dark:bg-amber-950/50 dark:border-amber-800 dark:text-amber-300'
                                : 'bg-blue-50/70 border-blue-200/70 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800 dark:text-yellow-400'
                            }`}
                          >
                            <FileText size={11} />
                            Assignment · {session.submission_count} submitted
                            {canManage && pendingCount > 0 ? ` (${pendingCount} new)` : ''}
                          </span>
                        )}
                      </div>

                      {session.cohorts?.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {session.cohorts.map((c) => (
                            <span
                              key={c.id}
                              className="px-2 py-0.5 rounded-md bg-slate-100/90 dark:bg-slate-800 text-[10px] font-bold text-slate-600 dark:text-slate-300"
                            >
                              {c.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 xl:pl-3">
                    {isOnline && (
                      <>
                        {isLiveNow ? (
                          <button
                            type="button"
                            disabled={launchingId === session.id}
                            onClick={() => handleLaunchOrJoinLive(session)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2.5 text-xs font-black text-white shadow-sm transition disabled:opacity-50"
                          >
                            {launchingId === session.id ? <LoaderCircle size={14} className="animate-spin" /> : <Video size={14} />}
                            <span>{canManage ? 'Rejoin Live' : 'Join Live Now'}</span>
                          </button>
                        ) : session.live_room_status === 'ENDED' ? (
                          <button
                            type="button"
                            disabled={launchingId === session.id}
                            onClick={() => handleLaunchOrJoinLive(session)}
                            className={quietButtonClass}
                          >
                            <ClipboardList size={14} />
                            <span>Live Summary</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={launchingId === session.id || session.status === 'Cancelled'}
                            onClick={() => handleLaunchOrJoinLive(session)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3.5 py-2.5 text-xs font-black text-white shadow-sm transition disabled:opacity-50"
                          >
                            {launchingId === session.id ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={13} />}
                            <span>{canManage ? 'Start Live Class' : 'Enter Live Room'}</span>
                          </button>
                        )}
                        {canManage && isLiveNow && (
                          <button
                            type="button"
                            disabled={launchingId === session.id}
                            onClick={() => handleEndLiveRoom(session)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/30 px-3 py-2.5 text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-950/60 transition disabled:opacity-50"
                          >
                            <Square size={12} />
                            <span>End Live</span>
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => openSession(session)}
                      className={
                        isExpanded
                          ? 'inline-flex items-center justify-center gap-1.5 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/50 px-4 py-2.5 text-xs font-black text-blue-900 dark:text-yellow-400 transition'
                          : 'rise-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-black transition'
                      }
                    >
                      <span>
                        {isExpanded
                          ? 'Hide Workspace'
                          : canManage
                            ? isMentor ? 'Manage Session' : 'Manage Course'
                            : isMentor ? 'Open Session' : 'Open Course'}
                      </span>
                      {isExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                    </button>
                  </div>
                </div>

                {/* Expanded Interactive Workspace */}
                {isExpanded && (
                  <div className="border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/30 p-5 space-y-5">
                    {/* Sub-tabs */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap gap-2">
                        {[
                          { id: 'overview', label: 'Details & Materials', icon: Paperclip },
                          { id: 'attendance', label: `Attendance (${session.attendance_summary?.present || 0}/${session.scholar_count})`, icon: ClipboardCheck },
                          { id: 'assignment', label: `Assignment & Feedback (${session.submission_count})`, icon: MessageSquare }
                        ].map((tab) => {
                          const Icon = tab.icon;
                          const selected = activeTab === tab.id;
                          return (
                            <button
                              key={tab.id}
                              type="button"
                              onClick={() => setSessionTab((p) => ({ ...p, [session.id]: tab.id }))}
                              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                                selected
                                  ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-blue-300'
                              }`}
                            >
                              <Icon size={14} />
                              <span>{tab.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {canManage && (
                        <div className="flex flex-wrap gap-1.5">
                          {session.status === 'Scheduled' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => openReschedule(session)}
                              className={quietButtonClass}
                            >
                              <Calendar size={13} />
                              <span>{rescheduleSessionId === session.id ? 'Close Reschedule' : 'Reschedule'}</span>
                            </button>
                          )}
                          {session.status !== 'Completed' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => updateSessionStatus(session.id, 'Completed')}
                              className={quietButtonClass}
                            >
                              Mark Completed
                            </button>
                          )}
                          {session.status !== 'Cancelled' && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => updateSessionStatus(session.id, 'Cancelled')}
                              className={quietButtonClass}
                            >
                              Cancel Session
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => deleteSession(session.id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/50 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Inline Reschedule Studio */}
                    {canManage && rescheduleSessionId === session.id && (
                      <div className="rounded-2xl border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
                        <ScheduleDateTimePicker
                          compact
                          required
                          isOnline={isOnline}
                          value={rescheduleValue}
                          onChange={setRescheduleValue}
                          label={`Reschedule ${isMentor ? 'Online Mentorship' : 'Course'}`}
                          helperText="Select a new future date and time. Past slots are disabled."
                        />
                        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => {
                              setRescheduleSessionId(null);
                              setRescheduleValue('');
                            }}
                            className={quietButtonClass}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={saving || !rescheduleValue || isPastDateTime(rescheduleValue)}
                            onClick={() => saveReschedule(session)}
                            className="rise-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black disabled:opacity-50"
                          >
                            {saving && <LoaderCircle size={13} className="animate-spin" />}
                            <span>Save New Schedule</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* TAB 1: Overview, Reference Materials, and Online Email Reminders */}
                    {activeTab === 'overview' && (
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                          <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                            {isMentor ? 'Session Overview' : 'Course Overview'}
                          </h4>
                          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 whitespace-pre-wrap">
                            {session.goal}
                          </p>
                          {session.notes && (
                            <p className="text-xs text-slate-600 dark:text-slate-400 whitespace-pre-wrap border-t border-slate-100 dark:border-slate-800 pt-2.5">
                              {session.notes}
                            </p>
                          )}

                          {isOnline ? (
                            <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/30 p-3.5 text-xs space-y-3">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="flex items-start gap-2.5 text-indigo-950 dark:text-indigo-200">
                                  <Video size={16} className="shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" />
                                  <div>
                                    <p className="font-black">
                                      Rise Her Live Video Classroom ·{' '}
                                      {session.live_room_status === 'LIVE'
                                        ? 'Live Now'
                                        : session.live_room_status === 'ENDED'
                                          ? 'Ended'
                                          : 'Ready to Launch'}
                                    </p>
                                    <p className="mt-0.5 text-indigo-800/80 dark:text-indigo-300/80">
                                      Native WebRTC classroom with audio, video, screen share, live chat, reactions, hand-raising, and automatic attendance sync.
                                    </p>
                                  </div>
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <button
                                  type="button"
                                  disabled={launchingId === session.id || session.status === 'Cancelled'}
                                  onClick={() => handleLaunchOrJoinLive(session)}
                                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black text-white transition disabled:opacity-50 ${
                                    session.live_room_status === 'LIVE'
                                      ? 'bg-emerald-600 hover:bg-emerald-700'
                                      : session.live_room_status === 'ENDED'
                                        ? 'bg-slate-700 hover:bg-slate-800'
                                        : 'bg-indigo-600 hover:bg-indigo-700'
                                  }`}
                                >
                                  {launchingId === session.id ? (
                                    <LoaderCircle size={13} className="animate-spin" />
                                  ) : session.live_room_status === 'ENDED' ? (
                                    <ClipboardList size={13} />
                                  ) : (
                                    <Video size={13} />
                                  )}
                                  <span>
                                    {session.live_room_status === 'LIVE'
                                      ? canManage ? 'Rejoin Live Classroom' : 'Join Live Classroom Now'
                                      : session.live_room_status === 'ENDED'
                                        ? 'View Live Attendance Summary'
                                        : canManage ? 'Start Live Classroom' : 'Open Live Classroom'}
                                  </span>
                                </button>
                                {session.live_session_id && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyLiveLink(session)}
                                    className={quietButtonClass}
                                  >
                                    {copiedId === session.id ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                                    <span>{copiedId === session.id ? 'Link Copied' : 'Copy Room Link'}</span>
                                  </button>
                                )}
                                {canManage && session.live_room_status === 'LIVE' && (
                                  <button
                                    type="button"
                                    disabled={launchingId === session.id}
                                    onClick={() => handleEndLiveRoom(session)}
                                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                                  >
                                    <Square size={12} /> End Live Room
                                  </button>
                                )}
                              </div>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs flex items-center gap-2 text-slate-700 dark:text-slate-200 font-semibold">
                              <MapPin size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span>Venue: {session.venue || 'Not specified'}</span>
                            </div>
                          )}

                          {/* Online Email Reminders Status Panel */}
                          {isOnline && canManage && (
                            <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-3.5 space-y-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-black text-indigo-900 dark:text-indigo-200">
                                  <Mail size={14} /> Automatic Email Reminders
                                </span>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => triggerManualReminder(session.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white text-[11px] font-bold"
                                >
                                  <Bell size={12} /> Send Email Now
                                </button>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/50">
                                  <p className="font-bold text-slate-700 dark:text-slate-200">1 Day Before Reminder</p>
                                  <p className={`mt-0.5 font-semibold ${session.reminder_day_before_sent ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                    {session.reminder_day_before_sent
                                      ? `Sent · ${formatDateTime(session.reminder_day_before_sent_at)}`
                                      : session.scheduled_at
                                        ? `Auto-scheduled · ${formatDateTime(new Date(new Date(session.scheduled_at).getTime() - 86400000))}`
                                        : 'Scheduled automatically'}
                                  </p>
                                </div>
                                <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/50">
                                  <p className="font-bold text-slate-700 dark:text-slate-200">Exact-Time Reminder</p>
                                  <p className={`mt-0.5 font-semibold ${session.reminder_exact_time_sent ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
                                    {session.reminder_exact_time_sent
                                      ? `Sent · ${formatDateTime(session.reminder_exact_time_sent_at)}`
                                      : `Auto-scheduled · ${formatDateTime(session.scheduled_at)}`}
                                  </p>
                                </div>
                              </div>
                              {session.reminder_logs?.length > 0 && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  Last dispatch: {session.reminder_logs[session.reminder_logs.length - 1].type.replace('_', ' ')} to{' '}
                                  {session.reminder_logs[session.reminder_logs.length - 1].recipientsCount} scholar(s) on{' '}
                                  {formatDateTime(session.reminder_logs[session.reminder_logs.length - 1].sentAt)}
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Reference Materials Box */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-black uppercase tracking-wider text-slate-400">
                              Reference Materials ({session.reference_materials?.length || 0})
                            </h4>
                            {canManage && (
                              <label className={`${quietButtonClass} cursor-pointer`}>
                                <Upload size={13} />
                                <span>Upload Material</span>
                                <input
                                  type="file"
                                  className="hidden"
                                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                                  onChange={(e) => {
                                    const chosen = e.target.files?.[0];
                                    if (chosen) uploadSessionFile(session.id, chosen, 'reference');
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            )}
                          </div>

                          {!(session.reference_materials || []).length ? (
                            <p className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                              No reference materials uploaded yet.
                            </p>
                          ) : (
                            <div className="space-y-2">
                              {session.reference_materials.map((mat) => (
                                <div
                                  key={mat.id}
                                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                                >
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-900 dark:bg-blue-950/60 dark:text-yellow-400">
                                      <FileText size={14} />
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                        {mat.file_name}
                                      </p>
                                      <p className="text-[10px] text-slate-400">{formatFileSize(mat.file_size)}</p>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        viewFile(`/api/program/mentorship-sessions/materials/${mat.id}/download`)
                                      }
                                      className={quietButtonClass}
                                    >
                                      <Eye size={13} /> Read
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadFile(`/api/program/mentorship-sessions/materials/${mat.id}/download`, mat.file_name)
                                      }
                                      className={quietButtonClass}
                                    >
                                      <ArrowDownToLine size={13} /> Download
                                    </button>
                                    {canManage && (
                                      <button
                                        type="button"
                                        onClick={() => deleteMaterial(session.id, mat.id)}
                                        className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                                        title="Remove file"
                                      >
                                        <Trash2 size={14} />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* TAB 2: Attendance */}
                    {activeTab === 'attendance' && (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                        {isScholar ? (
                          <div className="text-xs space-y-2">
                            <p className="font-black uppercase tracking-wider text-slate-400">Your Attendance Status</p>
                            {myAttendance ? (
                              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between">
                                <span className="font-bold text-slate-800 dark:text-white capitalize">
                                  Status: {myAttendance.status}
                                </span>
                                {myAttendance.notes && (
                                  <span className="text-slate-500">{myAttendance.notes}</span>
                                )}
                              </div>
                            ) : (
                              <p className="text-slate-500">Attendance has not been recorded yet for this session.</p>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                  {isMentor ? 'Session Attendance' : 'Course Attendance'} ({session.scholars?.length || 0} {isMentor ? 'Mentees' : 'Scholars'})
                                </h4>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  Present: {session.attendance_summary?.present || 0} · Late: {session.attendance_summary?.late || 0} · Absent: {session.attendance_summary?.absent || 0} · Excused: {session.attendance_summary?.excused || 0}
                                </p>
                              </div>
                              <div className="flex flex-wrap gap-2">
                                <button
                                  type="button"
                                  onClick={() => markAllAttendance(session, 'present')}
                                  className={quietButtonClass}
                                >
                                  Mark All Present
                                </button>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => saveAttendance(session)}
                                  className={buttonClass}
                                >
                                  {saving && <LoaderCircle size={14} className="animate-spin" />}
                                  <span>Save Attendance</span>
                                </button>
                              </div>
                            </div>

                            {/* Visual Attendance Progress Bar */}
                            {attendanceTotal > 0 && (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between text-[11px] font-bold">
                                  <span className="text-slate-500 dark:text-slate-400">Attendance Rate</span>
                                  <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">{attendancePct}% present</span>
                                </div>
                                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
                                    style={{ width: `${attendancePct}%` }}
                                  />
                                </div>
                              </div>
                            )}

                            {!(session.scholars || []).length ? (
                              <p className="text-xs text-slate-400 py-6 text-center">
                                No scholars are enrolled in the selected cohorts for this session.
                              </p>
                            ) : (
                              <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                                {session.scholars.map((scholar) => {
                                  const row = attendanceDrafts[session.id]?.[scholar.id] || { status: 'present', notes: '' };
                                  return (
                                    <div
                                      key={scholar.id}
                                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800"
                                    >
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                                          {scholar.name}
                                        </p>
                                        <p className="text-[10px] text-slate-400 truncate">
                                          {scholar.email}{scholar.cohort_name ? ` · ${scholar.cohort_name}` : ''}
                                        </p>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {['present', 'late', 'absent', 'excused'].map((st) => (
                                          <button
                                            key={st}
                                            type="button"
                                            onClick={() =>
                                              setAttendanceDrafts((prev) => ({
                                                ...prev,
                                                [session.id]: {
                                                  ...(prev[session.id] || {}),
                                                  [scholar.id]: { ...row, status: st }
                                                }
                                              }))
                                            }
                                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase transition-colors ${
                                              row.status === st
                                                ? st === 'present'
                                                  ? 'bg-emerald-600 text-white'
                                                  : st === 'late'
                                                    ? 'bg-amber-500 text-white'
                                                    : st === 'absent'
                                                      ? 'bg-red-600 text-white'
                                                      : 'bg-blue-700 text-white'
                                                : 'bg-white dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-700'
                                            }`}
                                          >
                                            {st}
                                          </button>
                                        ))}
                                        <input
                                          type="text"
                                          placeholder="Note (optional)"
                                          value={row.notes || ''}
                                          onChange={(e) =>
                                            setAttendanceDrafts((prev) => ({
                                              ...prev,
                                              [session.id]: {
                                                ...(prev[session.id] || {}),
                                                [scholar.id]: { ...row, notes: e.target.value }
                                              }
                                            }))
                                          }
                                          className="w-36 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] text-slate-700 dark:text-slate-200 outline-none"
                                        />
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* TAB 3: Optional Assignment, Scholar Uploads & Feedback */}
                    {activeTab === 'assignment' && (
                      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
                        {!session.has_assignment ? (
                          canManage ? (
                            <div className="space-y-3">
                              <div>
                                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                  No Assignment Attached Yet (Optional)
                                </h4>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  Add an optional assignment below so scholars can upload their work and receive your feedback (marking is optional).
                                </p>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <input
                                  type="text"
                                  placeholder="Assignment Title"
                                  value={assignmentSetupDraft[session.id]?.title || ''}
                                  onChange={(e) =>
                                    setAssignmentSetupDraft((p) => ({
                                      ...p,
                                      [session.id]: { ...(p[session.id] || {}), title: e.target.value }
                                    }))
                                  }
                                  className={inputClass}
                                />
                                <input
                                  type="datetime-local"
                                  min={toLocalDateTimeInput(new Date())}
                                  value={assignmentSetupDraft[session.id]?.due_date || ''}
                                  onChange={(e) =>
                                    setAssignmentSetupDraft((p) => ({
                                      ...p,
                                      [session.id]: { ...(p[session.id] || {}), due_date: e.target.value }
                                    }))
                                  }
                                  className={inputClass}
                                />
                                <textarea
                                  rows={2}
                                  placeholder="Assignment instructions..."
                                  value={assignmentSetupDraft[session.id]?.instructions || ''}
                                  onChange={(e) =>
                                    setAssignmentSetupDraft((p) => ({
                                      ...p,
                                      [session.id]: { ...(p[session.id] || {}), instructions: e.target.value }
                                    }))
                                  }
                                  className={`${inputClass} sm:col-span-2`}
                                />
                              </div>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={() => enableAssignmentForSession(session)}
                                className={buttonClass}
                              >
                                <Plus size={14} /> Add Assignment to Session
                              </button>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 py-4 text-center">
                              {isMentor
                                ? 'No assignment was attached to this mentorship session.'
                                : 'No assignment was attached to this course.'}
                            </p>
                          )
                        ) : (
                          <>
                            {/* Assignment Header & Handout Files */}
                            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="text-sm font-black text-slate-900 dark:text-white">
                                    {session.assignment_title || `${session.program_name} Assignment`}
                                  </h4>
                                  <span className="px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950 text-blue-900 dark:text-yellow-400 text-[10px] font-bold">
                                    {session.assignment_grading_optional
                                      ? `Optional Marking (Max ${session.assignment_max_score || 100})`
                                      : `Graded (Max ${session.assignment_max_score || 100})`}
                                  </span>
                                </div>
                                {session.assignment_due_date && (
                                  <p className="text-xs text-slate-500 flex items-center gap-1">
                                    <Clock size={12} /> Due: {formatDateTime(session.assignment_due_date)}
                                  </p>
                                )}
                                {session.assignment_instructions && (
                                  <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap pt-1">
                                    {session.assignment_instructions}
                                  </p>
                                )}
                              </div>

                              {canManage && (
                                <label className={`${quietButtonClass} cursor-pointer`}>
                                  <Upload size={13} />
                                  <span>Upload Assignment File</span>
                                  <input
                                    type="file"
                                    className="hidden"
                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                                    onChange={(e) => {
                                      const chosen = e.target.files?.[0];
                                      if (chosen) uploadSessionFile(session.id, chosen, 'assignment_brief');
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                            </div>

                            {session.assignment_materials?.length > 0 && (
                              <div className="flex flex-wrap gap-2">
                                {session.assignment_materials.map((file) => (
                                  <div
                                    key={file.id}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-xs"
                                  >
                                    <button
                                      type="button"
                                      onClick={() =>
                                        downloadFile(`/api/program/mentorship-sessions/materials/${file.id}/download`, file.file_name)
                                      }
                                      className="inline-flex items-center gap-1.5 font-bold text-blue-900 dark:text-yellow-400 hover:underline"
                                    >
                                      <ArrowDownToLine size={13} />
                                      <span>{file.file_name}</span>
                                    </button>
                                    {canManage && (
                                      <button
                                        type="button"
                                        onClick={() => deleteMaterial(session.id, file.id)}
                                        className="text-slate-400 hover:text-red-500 ml-1"
                                      >
                                        <Trash2 size={12} />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}

                            {/* Scholar Submission Form */}
                            {isScholar && (
                              <div className="space-y-3 pt-2">
                                {mySubmission && (
                                  <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 space-y-2 text-xs">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="font-black text-emerald-800 dark:text-emerald-300">
                                        Your Submission ({mySubmission.status})
                                      </span>
                                      <span className="text-[11px] text-slate-500">
                                        Submitted {formatDateTime(mySubmission.submitted_at)}
                                      </span>
                                    </div>
                                    {mySubmission.file_name && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          downloadFile(
                                            `/api/program/mentorship-sessions/submissions/${mySubmission.id}/download`,
                                            mySubmission.file_name
                                          )
                                        }
                                        className={quietButtonClass}
                                      >
                                        <ArrowDownToLine size={13} /> {mySubmission.file_name}
                                      </button>
                                    )}
                                    {mySubmission.notes && (
                                      <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">{mySubmission.notes}</p>
                                    )}
                                    {(mySubmission.feedback || mySubmission.score !== null) && (
                                      <div className="mt-2 p-3 rounded-xl bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-900 space-y-1">
                                        <p className="text-[11px] font-black uppercase text-blue-900 dark:text-yellow-400">
                                          Teacher Feedback
                                          {mySubmission.score !== null && ` · Mark: ${mySubmission.score}/${session.assignment_max_score || 100}`}
                                        </p>
                                        <p className="text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                                          {mySubmission.feedback || 'Reviewed'}
                                        </p>
                                      </div>
                                    )}
                                  </div>
                                )}

                                <form
                                  onSubmit={(e) => handleScholarSubmitAssignment(e, session.id)}
                                  className="space-y-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800"
                                >
                                  <p className="text-xs font-black text-slate-800 dark:text-white">
                                    {mySubmission ? 'Update / Resubmit Assignment' : 'Upload Your Assignment'}
                                  </p>
                                  <input
                                    type="file"
                                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.csv,.png,.jpg,.jpeg,.zip"
                                    onChange={(e) =>
                                      setScholarSubmitDrafts((p) => ({
                                        ...p,
                                        [session.id]: { ...(p[session.id] || {}), file: e.target.files?.[0] || null }
                                      }))
                                    }
                                    className={inputClass}
                                  />
                                  <textarea
                                    rows={2}
                                    placeholder="Write notes or your assignment answer (optional if uploading a file)..."
                                    value={scholarSubmitDrafts[session.id]?.notes || ''}
                                    onChange={(e) =>
                                      setScholarSubmitDrafts((p) => ({
                                        ...p,
                                        [session.id]: { ...(p[session.id] || {}), notes: e.target.value }
                                      }))
                                    }
                                    className={inputClass}
                                  />
                                  <button type="submit" disabled={saving} className={buttonClass}>
                                    <Send size={13} /> {mySubmission ? 'Resubmit Assignment' : 'Submit Assignment'}
                                  </button>
                                </form>
                              </div>
                            )}

                            {/* Teacher View: Uploaded Scholar Assignments & Feedback / Optional Marking */}
                            {canManage && (
                              <div className="space-y-3">
                                <h5 className="text-xs font-black uppercase tracking-wider text-slate-400">
                                  Scholar Submissions &amp; Feedback ({session.submissions?.length || 0} uploaded)
                                </h5>

                                {!(session.submissions || []).length ? (
                                  <p className="text-xs text-slate-400 py-6 text-center border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                                    No scholars have uploaded this assignment yet. Once scholars submit, you can view/download their work and give feedback (with an optional mark) here.
                                  </p>
                                ) : (
                                  <div className="space-y-3">
                                    {session.submissions.map((sub) => {
                                      const draft = feedbackDrafts[sub.id] || {
                                        score: sub.score ?? '',
                                        feedback: sub.feedback || ''
                                      };
                                      return (
                                        <div
                                          key={sub.id}
                                          className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700 space-y-3"
                                        >
                                          <div className="flex flex-wrap items-start justify-between gap-2">
                                            <div>
                                              <p className="text-sm font-bold text-slate-900 dark:text-white">
                                                {sub.scholar_name}
                                              </p>
                                              <p className="text-[11px] text-slate-500">
                                                {sub.scholar_email} · Submitted {formatDateTime(sub.submitted_at)}
                                              </p>
                                            </div>
                                            <span
                                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                sub.status === 'graded' || sub.status === 'reviewed'
                                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                                                  : 'bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                              }`}
                                            >
                                              {sub.status}
                                              {sub.score !== null ? ` · ${sub.score}/${session.assignment_max_score || 100}` : ''}
                                            </span>
                                          </div>

                                          {sub.notes && (
                                            <p className="text-xs text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 p-3 rounded-lg border border-slate-100 dark:border-slate-800 whitespace-pre-wrap">
                                              {sub.notes}
                                            </p>
                                          )}

                                          {sub.file_name && (
                                            <div>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  downloadFile(
                                                    `/api/program/mentorship-sessions/submissions/${sub.id}/download`,
                                                    sub.file_name
                                                  )
                                                }
                                                className={quietButtonClass}
                                              >
                                                <ArrowDownToLine size={13} /> Download Scholar Upload: {sub.file_name}
                                              </button>
                                            </div>
                                          )}

                                          {/* Feedback & Optional Mark Controls */}
                                          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700">
                                            <label className="block sm:col-span-1">
                                              <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                                                Mark (Optional / {session.assignment_max_score || 100})
                                              </span>
                                              <input
                                                type="number"
                                                min="0"
                                                max={session.assignment_max_score || 100}
                                                step="any"
                                                placeholder="Optional"
                                                value={draft.score}
                                                onChange={(e) =>
                                                  setFeedbackDrafts((p) => ({
                                                    ...p,
                                                    [sub.id]: { ...draft, score: e.target.value }
                                                  }))
                                                }
                                                className={inputClass}
                                              />
                                            </label>
                                            <label className="block sm:col-span-3">
                                              <span className="mb-1 block text-[10px] font-bold uppercase text-slate-400">
                                                Feedback to Scholar
                                              </span>
                                              <div className="flex flex-col sm:flex-row gap-2">
                                                <input
                                                  type="text"
                                                  placeholder="Write constructive feedback..."
                                                  value={draft.feedback}
                                                  onChange={(e) =>
                                                    setFeedbackDrafts((p) => ({
                                                      ...p,
                                                      [sub.id]: { ...draft, feedback: e.target.value }
                                                    }))
                                                  }
                                                  className={inputClass}
                                                />
                                                <button
                                                  type="button"
                                                  disabled={saving}
                                                  onClick={() => saveSubmissionFeedback(session.id, sub.id)}
                                                  className={`${buttonClass} shrink-0`}
                                                >
                                                  <Send size={13} /> Send Feedback
                                                </button>
                                              </div>
                                            </label>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
