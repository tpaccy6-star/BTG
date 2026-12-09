import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  Database,
  Download,
  Edit2,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Mail,
  Moon,
  Plus,
  RefreshCcw,
  Save,
  Search,
  Send,
  Shield,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User,
  Users,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import ConfirmModal from '../components/ConfirmModal';
import LegalModal from '../components/LegalModal';

const PREFS_STORAGE_KEY = 'riseher_user_preferences_v1';

const inputClass =
  'w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-900 dark:focus:border-yellow-400 focus:bg-white dark:focus:bg-slate-900 transition';

const labelClass =
  'block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5';

function getRoleBadgeClass(role) {
  switch (role) {
    case 'ceo':
      return 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-300/70 dark:border-amber-700';
    case 'admin':
      return 'bg-purple-50 dark:bg-purple-950/40 text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800';
    case 'teacher':
      return 'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border border-orange-200/70 dark:border-orange-800';
    case 'mentor':
      return 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800';
    case 'collaborator':
      return 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800';
    default:
      return 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border border-blue-200/70 dark:border-blue-800';
  }
}

function ToggleSwitch({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 ${
        checked ? 'bg-blue-900 dark:bg-yellow-400' : 'bg-slate-200 dark:bg-slate-700'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white dark:bg-slate-950 shadow-sm transition-transform duration-200 ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}

function SettingsFooterInfoCard({ setCurrentView }) {
  const currentYear = new Date().getFullYear();
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState('support');

  const openLegal = (tab) => {
    setLegalTab(tab);
    setLegalOpen(true);
  };

  return (
    <>
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              Generation Rise Foundation · Rise Her Project
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              &copy; {currentYear} All rights reserved.
            </p>
          </div>
          <div className="inline-flex items-center space-x-2 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 rounded-full border border-emerald-200/70 dark:border-emerald-800/60 w-fit">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
              Systems Operational
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button type="button" onClick={() => openLegal('support')} className="rise-link-pill !py-1.5 !px-3">
            Support
          </button>
          <button type="button" onClick={() => openLegal('privacy')} className="rise-link-pill !py-1.5 !px-3">
            Privacy Policy
          </button>
          <button type="button" onClick={() => openLegal('terms')} className="rise-link-pill !py-1.5 !px-3">
            Terms of Service
          </button>
        </div>
      </div>

      <LegalModal
        isOpen={legalOpen}
        onClose={() => setLegalOpen(false)}
        activeTab={legalTab}
        onSelectTab={setLegalTab}
        setCurrentView={setCurrentView}
      />
    </>
  );
}

export default function SettingsView({
  currentUser,
  userRole,
  onLogout,
  activeTab: controlledTab,
  onSelectTab,
  setCurrentView,
  isDarkMode = false,
  setIsDarkMode
}) {
  const [localTab, setLocalTab] = useState('general'); // 'general' | 'users'
  const activeTab = controlledTab === 'users' ? 'users' : controlledTab === 'general' ? 'general' : localTab;
  const setActiveTab = onSelectTab || setLocalTab;

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [confirmModalConfig, setConfirmModalConfig] = useState({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {}
  });

  // Persisted personal preferences (all users)
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_STORAGE_KEY) || '{}');
      return {
        emailDigest: saved.emailDigest ?? true,
        classReminders: saved.classReminders ?? true,
        chatAlerts: saved.chatAlerts ?? true
      };
    } catch {
      return { emailDigest: true, classReminders: true, chatAlerts: true };
    }
  });
  const [prefsSavedPulse, setPrefsSavedPulse] = useState(false);

  // Non-admin inline change password states
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Admin: System & Backups + Email SMTP
  const [backups, setBackups] = useState([]);
  const [backingUp, setBackingUp] = useState(false);
  const [emailStatus, setEmailStatus] = useState(null);
  const [testEmailTo, setTestEmailTo] = useState(currentUser?.email || '');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Admin: Users CRUD
  const [usersList, setUsersList] = useState([]);
  const [cohortsList, setCohortsList] = useState([]);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [userEditing, setUserEditing] = useState(null);
  const [savingUser, setSavingUser] = useState(false);

  // User form fields
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRoleField, setUserRoleField] = useState('scholar');
  const [userName, setUserName] = useState('');
  const [userUniv, setUserUniv] = useState('');
  const [userYear, setUserYear] = useState('');
  const [userStreak, setUserStreak] = useState('0');
  const [userCohortId, setUserCohortId] = useState('');
  const [userAssignedMentor, setUserAssignedMentor] = useState('');

  const updatePref = (key, value) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: value };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
    setPrefsSavedPulse(true);
    window.clearTimeout(window.__risePrefsTimer);
    window.__risePrefsTimer = window.setTimeout(() => setPrefsSavedPulse(false), 1800);
  };

  // Auto-hide banners
  useEffect(() => {
    if (!message && !error) return undefined;
    const timer = setTimeout(() => {
      setMessage('');
      setError('');
    }, 5000);
    return () => clearTimeout(timer);
  }, [message, error]);

  // Load Admin data cleanly
  useEffect(() => {
    if (userRole !== 'admin') return;
    if (activeTab === 'users') {
      fetchUsers();
      fetchCohorts();
    } else {
      fetchBackups();
      fetchEmailStatus();
      fetchUsers(true);
    }
  }, [activeTab, userRole]);

  const fetchCohorts = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/cohorts', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setCohortsList(await res.json());
    } catch (err) {
      console.error('Failed to load cohorts:', err);
    }
  };

  const fetchUsers = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/users', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setUsersList(Array.isArray(data) ? data : []);
      } else if (!silent) {
        throw new Error('Failed to load users.');
      }
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  const fetchEmailStatus = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/email-status', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) setEmailStatus(await res.json());
    } catch (err) {
      console.error('Failed to load email status:', err);
    }
  };

  const handleSendTestEmail = async (e) => {
    e.preventDefault();
    if (!testEmailTo.trim()) return;
    setSendingTestEmail(true);
    setMessage('');
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/email-test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ to: testEmailTo.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMessage(`Test email sent successfully to ${data.to}.`);
      } else {
        throw new Error(data.error || 'Could not send test email.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSendingTestEmail(false);
    }
  };

  const fetchBackups = async () => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/backups', {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setBackups(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to load backups:', err);
    }
  };

  const handleCreateBackup = async () => {
    setBackingUp(true);
    setMessage('');
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/backup', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        setMessage('Database backup snapshot created successfully.');
        fetchBackups();
      } else {
        throw new Error(data.error || 'Failed to create database backup.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBackingUp(false);
    }
  };

  const handleDownloadBackup = async (filename) => {
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/admin/backup/download/${encodeURIComponent(filename)}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) throw new Error('Failed to download backup.');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setMessage('');
    setError('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setChangingPassword(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/users/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password.');
      setMessage('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err.message);
    } finally {
      setChangingPassword(false);
    }
  };

  // --- Admin User CRUD Handlers ---
  const openUserCreate = () => {
    setUserEditing(null);
    setUserEmail('');
    setUserPassword('');
    setUserRoleField('scholar');
    setUserName('');
    setUserUniv('');
    setUserYear('');
    setUserStreak('0');
    setUserCohortId('');
    setUserAssignedMentor('');
    setModalError('');
    setIsUserModalOpen(true);
  };

  const openUserEdit = (user) => {
    setUserEditing(user);
    setUserEmail(user.email || '');
    setUserPassword('');
    setUserRoleField(user.role || 'scholar');
    setUserName(user.name || '');
    setUserUniv(user.university || '');
    setUserYear(user.yearLevel || '');
    setUserStreak(user.streakDays?.toString() || '0');
    setUserCohortId(user.cohortId?.toString() || '');
    setUserAssignedMentor(user.assignedMentorId || '');
    setModalError('');
    setIsUserModalOpen(true);
  };

  const handleUserSubmit = async (e) => {
    e.preventDefault();
    setModalError('');
    if (!userEditing && !userPassword) {
      setModalError('Password is required for new accounts.');
      return;
    }
    setSavingUser(true);
    try {
      const token = localStorage.getItem('token');
      const url = userEditing ? `/api/users/admin/${userEditing.id}` : '/api/users/admin';
      const method = userEditing ? 'PUT' : 'POST';

      const payload = {
        email: userEmail.trim(),
        role: userRoleField,
        name: userName.trim(),
        university:
          userRoleField === 'scholar' || userRoleField === 'collaborator' || userRoleField === 'ceo'
            ? userUniv.trim() || (userRoleField === 'ceo' ? 'Generation Rise Foundation' : null)
            : null,
        yearLevel:
          userRoleField === 'scholar'
            ? userYear.trim() || null
            : userRoleField === 'collaborator'
              ? userYear.trim() || 'School Program Collaborator'
              : userRoleField === 'ceo'
                ? userYear.trim() || 'Chief Executive Officer'
                : null,
        streakDays: parseInt(userStreak, 10) || 0,
        cohortId: userRoleField === 'scholar' && userCohortId ? parseInt(userCohortId, 10) : null,
        assignedMentorId: userRoleField === 'scholar' && userAssignedMentor ? userAssignedMentor : null
      };
      if (userPassword) payload.password = userPassword;

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save user.');

      setMessage(userEditing ? `Updated account for ${userName.trim()}.` : `Created account for ${userName.trim()}.`);
      setIsUserModalOpen(false);
      fetchUsers();
    } catch (err) {
      setModalError(err.message);
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = (id, name) => {
    setConfirmModalConfig({
      isOpen: true,
      title: 'Delete User Account',
      message: `Are you sure you want to permanently remove ${name || 'this user'}? This action cannot be undone.`,
      onConfirm: async () => {
        try {
          const token = localStorage.getItem('token');
          const res = await fetch(`/api/users/admin/${id}`, {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` }
          });
          if (!res.ok) {
            const data = await res.json().catch(() => ({}));
            throw new Error(data.error || 'Failed to delete user.');
          }
          setMessage('User account removed.');
          fetchUsers();
        } catch (err) {
          setError(err.message);
        }
      }
    });
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      if (!matchesRole) return false;
      if (!q) return true;
      return (
        String(u.name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.role || '').toLowerCase().includes(q) ||
        String(u.university || '').toLowerCase().includes(q) ||
        String(u.cohort?.name || '').toLowerCase().includes(q) ||
        String(u.mentor?.name || '').toLowerCase().includes(q)
      );
    });
  }, [usersList, userRoleFilter, userSearch]);

  const roleCounts = useMemo(() => {
    const counts = { all: usersList.length, scholar: 0, mentor: 0, teacher: 0, collaborator: 0, ceo: 0, admin: 0 };
    usersList.forEach((u) => {
      if (counts[u.role] !== undefined) counts[u.role] += 1;
    });
    return counts;
  }, [usersList]);

  // =========================================================================
  // 1. NON-ADMIN PERSONAL SETTINGS (Scholar, Mentor, Teacher, Collaborator, CEO)
  // =========================================================================
  if (userRole !== 'admin') {
    return (
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0 }}
        className="space-y-6 max-w-5xl"
      >
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Settings &amp; Preferences
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
              Customize your appearance, alerts, and account security.
            </p>
          </div>
          {prefsSavedPulse && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300 w-fit">
              <CheckCircle2 size={13} /> Preferences saved
            </span>
          )}
        </div>

        {/* Status Feedback */}
        {(message || error) && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
              message
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
            }`}
          >
            {message ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
            <span>{message || error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Account Identity Card */}
          <div className="space-y-4">
            <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm flex flex-col items-center text-center">
              <div className="h-20 w-20 rounded-2xl bg-blue-900 text-yellow-400 text-2xl font-black flex items-center justify-center overflow-hidden border-2 border-yellow-400/70 shadow-md mb-4">
                {currentUser?.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt={currentUser.name} className="h-full w-full object-cover" />
                ) : (
                  currentUser?.initials || 'GR'
                )}
              </div>

              <h2 className="text-base font-black text-slate-900 dark:text-white leading-tight">
                {currentUser?.name || 'Rise Her Member'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5 truncate max-w-full">
                {currentUser?.email}
              </p>

              <span className={`mt-3 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider ${getRoleBadgeClass(userRole)}`}>
                {userRole === 'ceo' && <Crown size={11} />}
                {userRole === 'collaborator' && <Building2 size={11} />}
                {userRole}
              </span>

              {currentUser?.university && (
                <p className="mt-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 px-3 py-1.5 rounded-xl border border-slate-100 dark:border-slate-700/70 w-full truncate">
                  {currentUser.university}
                </p>
              )}

              <div className="mt-6 w-full space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setCurrentView('profile');
                    window.location.hash = '#/profile';
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-2 transition"
                >
                  <User size={14} /> Edit Profile
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200/70 dark:border-red-900/50 text-red-600 dark:text-red-400 font-bold text-xs inline-flex items-center justify-center gap-2 transition"
                >
                  <LogOut size={14} /> Sign Out
                </button>
              </div>
            </div>
          </div>

          {/* Right Settings Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Appearance Card */}
            {setIsDarkMode && (
              <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <Sparkles size={17} className="text-blue-900 dark:text-yellow-400" />
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Appearance</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Choose your preferred portal theme.</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setIsDarkMode(false)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                      !isDarkMode
                        ? 'border-blue-900 bg-blue-50/70 dark:border-yellow-400 ring-2 ring-blue-900/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 shrink-0">
                      <Sun size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white">Light Mode</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Crisp daytime workspace</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsDarkMode(true)}
                    className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition ${
                      isDarkMode
                        ? 'border-yellow-400 bg-slate-800/80 ring-2 ring-yellow-400/20'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-800 text-yellow-400 shrink-0">
                      <Moon size={18} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-black text-slate-900 dark:text-white">Dark Mode</p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Low-glare evening focus</p>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Notifications Preferences Card */}
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                <Bell size={17} className="text-blue-900 dark:text-yellow-400" />
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">Notifications &amp; Alerts</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Saved automatically to this browser.</p>
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <div className="flex items-center justify-between gap-4 py-3 first:pt-0">
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-white">Email Broadcast &amp; Class Digests</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Receive email updates for announcements, mentorship classes, and reports.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.emailDigest}
                    onChange={(v) => updatePref('emailDigest', v)}
                    label="Toggle email broadcast digests"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-white">Live Session &amp; Schedule Reminders</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Show real-time alerts when online classes or mentorship sessions start.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.classReminders}
                    onChange={(v) => updatePref('classReminders', v)}
                    label="Toggle live session reminders"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 py-3 last:pb-0">
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-white">Direct Message Alerts</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Highlight unread badges and incoming direct messages in real time.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={prefs.chatAlerts}
                    onChange={(v) => updatePref('chatAlerts', v)}
                    label="Toggle direct message alerts"
                  />
                </div>
              </div>
            </div>

            {/* Inline Change Password Card */}
            <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <KeyRound size={17} className="text-blue-900 dark:text-yellow-400" />
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Change Password</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Keep your account protected with a strong password.</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowPasswords((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-blue-900 dark:text-slate-400 dark:hover:text-yellow-400"
                >
                  {showPasswords ? <EyeOff size={13} /> : <Eye size={13} />}
                  {showPasswords ? 'Hide' : 'Show'}
                </button>
              </div>

              <form onSubmit={handleChangePassword} className="space-y-3.5">
                <div>
                  <label className={labelClass}>Current Password</label>
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>New Password</label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Confirm New Password</label>
                    <input
                      type={showPasswords ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat new password"
                      className={inputClass}
                    />
                  </div>
                </div>
                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    disabled={changingPassword}
                    className="px-5 py-2.5 rounded-xl bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 font-bold text-xs inline-flex items-center gap-2 transition disabled:opacity-50"
                  >
                    <Shield size={14} />
                    {changingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>

            <SettingsFooterInfoCard setCurrentView={setCurrentView} />
          </div>
        </div>
      </motion.div>
    );
  }

  // =========================================================================
  // 2. ADMIN SETTINGS & USERS MANAGEMENT
  // =========================================================================
  const latestBackup = backups[0] || null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className="space-y-6"
    >
      <ConfirmModal
        isOpen={confirmModalConfig.isOpen}
        title={confirmModalConfig.title}
        message={confirmModalConfig.message}
        onConfirm={confirmModalConfig.onConfirm}
        onClose={() => setConfirmModalConfig({ ...confirmModalConfig, isOpen: false })}
      />

      {/* Top Header + 2-Tab Switcher */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
            {activeTab === 'users' ? 'Users Management' : 'System Settings & Backups'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 font-medium mt-0.5">
            {activeTab === 'users'
              ? 'Create, edit, and assign scholars, mentors, teachers, collaborators, CEO, and admins.'
              : 'Configure class email delivery, manage PostgreSQL backups, and review active platform controls.'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1 self-start md:self-auto shadow-sm">
          {[
            { id: 'users', label: 'Users Management', icon: Users },
            { id: 'general', label: 'System & Backups', icon: Database }
          ].map((tab) => {
            const Icon = tab.icon;
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  window.location.hash = `#/settings/${tab.id}`;
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all ${
                  selected
                    ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notifications Banner */}
      {(message || error) && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-xs font-bold flex items-center gap-2 ${
            message
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300'
          }`}
        >
          {message ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{message || error}</span>
        </div>
      )}

      {/* TAB 1: SYSTEM & BACKUPS */}
      {activeTab !== 'users' && (
        <div className="space-y-6">
          {/* 4-Card Live System Health Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Total Accounts</span>
                <Users size={15} className="text-blue-900 dark:text-yellow-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {usersList.length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {roleCounts.scholar}S · {roleCounts.mentor}M · {roleCounts.teacher}T · {roleCounts.collaborator}C
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Email Delivery</span>
                <Mail size={15} className={emailStatus?.configured ? 'text-emerald-600' : 'text-amber-500'} />
              </div>
              <p className={`mt-2 text-base sm:text-lg font-black truncate ${emailStatus?.configured ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'}`}>
                {emailStatus?.configured ? 'SMTP Live' : 'Fallback Mode'}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {emailStatus?.provider || 'Checking status...'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Backups Saved</span>
                <Database size={15} className="text-indigo-600 dark:text-indigo-400" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
                {backups.length}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                {latestBackup ? `Latest: ${new Date(latestBackup.timestamp).toLocaleDateString()}` : 'No snapshots yet'}
              </p>
            </div>

            <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Database Engine</span>
                <ShieldCheck size={15} className="text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-2 text-base sm:text-lg font-black text-slate-900 dark:text-white truncate">
                PostgreSQL
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                Connected &amp; synced
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left 2 Columns */}
            <div className="lg:col-span-2 space-y-6">
              {/* SMTP Email Configuration & Test */}
              <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-yellow-400">
                      <Mail size={17} />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        Class Announcement &amp; Reminder Email (SMTP)
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Emails scholars on broadcasts, new sessions, 1-day reminders, and live class starts.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider ${
                        emailStatus?.configured
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800'
                      }`}
                    >
                      {emailStatus?.configured ? 'SMTP Connected' : 'Console Fallback'}
                    </span>
                    <button
                      type="button"
                      onClick={fetchEmailStatus}
                      title="Refresh SMTP status"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-blue-900 dark:hover:text-yellow-400 transition"
                    >
                      <RefreshCcw size={13} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Active Provider</span>
                    <span className="mt-0.5 block font-bold text-slate-800 dark:text-white">
                      {emailStatus?.provider || 'Checking...'}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 p-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Sender Address</span>
                    <span className="mt-0.5 block font-bold text-slate-800 dark:text-white truncate">
                      {emailStatus?.from || 'Not configured'}
                    </span>
                  </div>
                </div>

                {!emailStatus?.configured && (
                  <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-[11px] text-amber-900 dark:text-amber-200 space-y-1">
                    <p className="font-black">Enable real email delivery in <code>Backend/.env</code>:</p>
                    <p>
                      Set <code>GMAIL_USER</code> &amp; <code>GMAIL_APP_PASSWORD</code> (or <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>) and restart the backend server.
                    </p>
                  </div>
                )}

                <form onSubmit={handleSendTestEmail} className="flex flex-col sm:flex-row gap-2.5 pt-1">
                  <input
                    type="email"
                    required
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Enter recipient email for a test message..."
                    className={inputClass}
                  />
                  <button
                    type="submit"
                    disabled={sendingTestEmail}
                    className="px-4 py-2.5 bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center justify-center gap-1.5 disabled:opacity-50 shrink-0 transition"
                  >
                    <Send size={13} />
                    <span>{sendingTestEmail ? 'Sending...' : 'Send Test Email'}</span>
                  </button>
                </form>
              </div>

              {/* Database Backup & Recovery */}
              <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      <Database size={17} />
                    </span>
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">Database Backup &amp; Recovery</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Snapshot scholar registries, academic results, mentorship sessions, and disbursements.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCreateBackup}
                    disabled={backingUp}
                    className="px-4 py-2 bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    <RefreshCcw size={13} className={backingUp ? 'animate-spin' : ''} />
                    <span>{backingUp ? 'Creating...' : 'Create Backup'}</span>
                  </button>
                </div>

                {backups.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-800 py-8 text-center text-xs text-slate-400 font-medium">
                    No backup snapshots created yet. Click <strong>Create Backup</strong> to generate one.
                  </div>
                ) : (
                  <div className="max-h-[240px] overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 pr-1">
                    {backups.map((b, idx) => (
                      <div key={b.filename || idx} className="flex items-center justify-between py-2.5 text-xs gap-3">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-100 truncate">{b.filename}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {new Date(b.timestamp).toLocaleString()} · {b.size}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadBackup(b.filename)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-blue-900 dark:text-yellow-400 rounded-lg text-[11px] font-bold transition shrink-0"
                        >
                          <Download size={12} /> Download
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Active Security & Automation Policies */}
              <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center gap-2.5 border-b border-slate-100 dark:border-slate-800 pb-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    <Shield size={17} />
                  </span>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">Active Platform Policies</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">Enforced server-side across all accounts.</p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {[
                    {
                      title: 'JWT Role Isolation',
                      desc: 'Strict route & chat scoping for Scholar, Mentor, Teacher, Collaborator, CEO, and Admin.'
                    },
                    {
                      title: 'Automatic Friendly Weeks',
                      desc: 'Weekly cohort round-robin pairings auto-generate and confirm every Monday.'
                    },
                    {
                      title: 'Live WebRTC Classroom',
                      desc: 'Encrypted room signaling, attendance tracking, and post-class summaries.'
                    },
                    {
                      title: 'Executive Read-Only Oversight',
                      desc: 'CEO account monitors all KPIs, finances, and reports without altering records.'
                    }
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3.5 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-black text-slate-800 dark:text-white">{item.title}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/80 dark:bg-emerald-950/60 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-700 dark:text-emerald-300">
                          <Check size={10} /> Active
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{item.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Sidebar Column */}
            <div className="space-y-6">
              {/* Admin Quick Profile & Appearance */}
              <div className="bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-xl bg-blue-900 text-yellow-400 font-black flex items-center justify-center overflow-hidden shrink-0 border border-yellow-400/60">
                    {currentUser?.avatarUrl ? (
                      <img src={currentUser.avatarUrl} alt={currentUser.name} className="h-full w-full object-cover" />
                    ) : (
                      currentUser?.initials || 'AD'
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-black text-slate-900 dark:text-white truncate">{currentUser?.name}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{currentUser?.email}</p>
                  </div>
                </div>

                {setIsDarkMode && (
                  <div className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                      {isDarkMode ? <Moon size={14} className="text-yellow-400" /> : <Sun size={14} className="text-amber-500" />}
                      {isDarkMode ? 'Dark Mode' : 'Light Mode'}
                    </span>
                    <ToggleSwitch checked={isDarkMode} onChange={setIsDarkMode} label="Toggle dark mode" />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCurrentView('profile');
                      window.location.hash = '#/profile';
                    }}
                    className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <User size={13} /> Profile
                  </button>
                  <button
                    type="button"
                    onClick={onLogout}
                    className="py-2 px-3 rounded-xl border border-red-200/70 dark:border-red-900/50 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 text-xs font-bold text-red-600 dark:text-red-400 inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <LogOut size={13} /> Sign Out
                  </button>
                </div>
              </div>

              {/* Backup Reminder */}
              <div className="rounded-2xl border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 p-5 text-xs space-y-2">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-300 font-black">
                  <AlertTriangle size={15} />
                  <span>Maintenance Best Practice</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                  Generate and download a fresh backup snapshot before bulk user imports, cohort changes, or major academic term rollovers.
                </p>
              </div>

              <SettingsFooterInfoCard setCurrentView={setCurrentView} />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS MANAGEMENT */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-sm overflow-hidden p-5 sm:p-6 space-y-5">
          {/* Toolbar: Role Pills + Search + Add User */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-1">
              {[
                { id: 'all', label: `All (${roleCounts.all})` },
                { id: 'scholar', label: `Scholars (${roleCounts.scholar})` },
                { id: 'mentor', label: `Mentors (${roleCounts.mentor})` },
                { id: 'teacher', label: `Teachers (${roleCounts.teacher})` },
                { id: 'collaborator', label: `Collaborators (${roleCounts.collaborator})` },
                { id: 'ceo', label: `CEO (${roleCounts.ceo})` },
                { id: 'admin', label: `Admins (${roleCounts.admin})` }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setUserRoleFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-all ${
                    userRoleFilter === tab.id
                      ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 sm:w-64">
                <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search name, email, school, cohort..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="w-full pl-9 pr-8 py-2 bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-semibold focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-blue-900 dark:focus:border-yellow-400 text-slate-800 dark:text-white transition"
                />
                {userSearch && (
                  <button
                    type="button"
                    onClick={() => setUserSearch('')}
                    aria-label="Clear user search"
                    className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={openUserCreate}
                className="px-4 py-2 bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 rounded-xl font-bold text-xs uppercase tracking-wider inline-flex items-center gap-1.5 shadow-sm shrink-0 transition"
              >
                <Plus size={14} /> Add User
              </button>
            </div>
          </div>

          {loading ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500 font-semibold text-xs">
              Loading accounts...
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500 font-semibold text-xs border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
              No accounts match this filter.
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto border border-slate-200/80 dark:border-slate-800 rounded-2xl">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950/60 text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider border-b border-slate-200/80 dark:border-slate-800">
                    <tr>
                      <th className="px-5 py-3.5">User</th>
                      <th className="px-4 py-3.5">Role</th>
                      <th className="px-4 py-3.5">Cohort</th>
                      <th className="px-4 py-3.5">Assigned Mentor</th>
                      <th className="px-4 py-3.5">School / Institution</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-900/10 dark:bg-blue-950 text-[11px] font-black text-blue-900 dark:text-yellow-400 overflow-hidden">
                              {u.avatarUrl ? <img src={u.avatarUrl} alt="" className="h-full w-full object-cover" /> : u.initials}
                            </div>
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">{u.name}</p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${getRoleBadgeClass(u.role)}`}>
                            {u.role}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-600 dark:text-slate-300">
                          {u.cohort?.name ? (
                            <span className="px-2.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
                              {u.cohort.name}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-600 dark:text-slate-300">
                          {u.role === 'scholar'
                            ? u.mentor?.name || (
                                <span className="inline-flex items-center rounded-md bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:text-amber-300">
                                  Unassigned
                                </span>
                              )
                            : <span className="text-slate-400">—</span>}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-slate-600 dark:text-slate-300">
                          {u.university ? (
                            <span>
                              {u.university}
                              {u.yearLevel && <span className="text-slate-400"> · {u.yearLevel}</span>}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right space-x-1.5 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openUserEdit(u)}
                            title="Edit user"
                            className="p-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg transition-colors"
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteUser(u.id, u.name)}
                            disabled={currentUser?.id === u.id}
                            title="Delete user"
                            className="p-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 dark:hover:bg-red-950/70 border border-red-200/70 dark:border-red-900/50 text-red-600 dark:text-red-400 rounded-lg transition-colors disabled:opacity-30"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="space-y-3 md:hidden">
                {filteredUsers.map((u) => (
                  <div
                    key={u.id}
                    className="bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-200/70 dark:border-slate-800 space-y-3"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="min-w-0">
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm truncate">{u.name}</h4>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                      </div>
                      <span className={`px-2.5 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider shrink-0 ${getRoleBadgeClass(u.role)}`}>
                        {u.role}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs">
                      <div>
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider">Cohort / School</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300 truncate block">
                          {u.cohort?.name || u.university || '—'}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[9px] text-slate-400 block font-bold uppercase tracking-wider">Mentor</span>
                        <span className="font-bold text-slate-700 dark:text-slate-300">
                          {u.role === 'scholar' ? u.mentor?.name || 'Unassigned' : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => openUserEdit(u)}
                        className="px-3 py-1.5 bg-white hover:bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Edit2 size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteUser(u.id, u.name)}
                        disabled={currentUser?.id === u.id}
                        className="px-3 py-1.5 bg-red-50 hover:bg-red-100 dark:bg-red-950/40 border border-red-200/70 dark:border-red-900/50 text-red-600 dark:text-red-400 rounded-lg text-xs font-bold inline-flex items-center gap-1 disabled:opacity-30"
                      >
                        <Trash2 size={12} /> Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ADD / EDIT USER MODAL */}
      <AnimatePresence>
        {isUserModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsUserModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-5 sm:p-7 max-w-xl w-full max-h-[90vh] overflow-y-auto space-y-5"
            >
              <div className="flex justify-between items-center border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    {userEditing ? 'Edit User Account' : 'Create User Account'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Configure role permissions, credentials, and school or cohort assignment.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsUserModalOpen(false)}
                  aria-label="Close modal"
                  className="p-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-500 dark:text-slate-300"
                >
                  <X size={16} />
                </button>
              </div>

              {modalError && (
                <div className="bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300 border border-red-200 dark:border-red-900/50 p-3 rounded-xl text-xs font-bold flex items-center gap-2">
                  <AlertTriangle size={14} className="shrink-0" />
                  <span>{modalError}</span>
                </div>
              )}

              <form onSubmit={handleUserSubmit} className="space-y-4">
                <div>
                  <label className={labelClass}>Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aline Mukamana"
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Email Address *</label>
                    <input
                      type="email"
                      required
                      placeholder="name@generationrise.org"
                      value={userEmail}
                      onChange={(e) => setUserEmail(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className={labelClass}>
                      {userEditing ? 'Password (leave blank to keep)' : 'Password *'}
                    </label>
                    <input
                      type="password"
                      required={!userEditing}
                      placeholder="••••••••"
                      value={userPassword}
                      onChange={(e) => setUserPassword(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={labelClass}>Account Role *</label>
                    <select
                      value={userRoleField}
                      onChange={(e) => setUserRoleField(e.target.value)}
                      className={inputClass}
                    >
                      <option value="scholar">Scholar</option>
                      <option value="mentor">Mentor</option>
                      <option value="teacher">Teacher</option>
                      <option value="collaborator">Collaborator (School Volunteer)</option>
                      <option value="ceo">CEO (Executive Oversight)</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                  {userRoleField === 'scholar' && (
                    <div>
                      <label className={labelClass}>Streak Days</label>
                      <input
                        type="number"
                        min="0"
                        value={userStreak}
                        onChange={(e) => setUserStreak(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  )}
                </div>

                {userRoleField === 'collaborator' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <div>
                      <label className={labelClass}>Assigned Volunteering School *</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Lycee de Kigali"
                        value={userUniv}
                        onChange={(e) => setUserUniv(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Program / Role Title</label>
                      <input
                        type="text"
                        placeholder="e.g. School Program Collaborator"
                        value={userYear}
                        onChange={(e) => setUserYear(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {userRoleField === 'ceo' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <div>
                      <label className={labelClass}>Organization</label>
                      <input
                        type="text"
                        placeholder="Generation Rise Foundation"
                        value={userUniv}
                        onChange={(e) => setUserUniv(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                    <div>
                      <label className={labelClass}>Executive Title</label>
                      <input
                        type="text"
                        placeholder="Chief Executive Officer"
                        value={userYear}
                        onChange={(e) => setUserYear(e.target.value)}
                        className={inputClass}
                      />
                    </div>
                  </div>
                )}

                {userRoleField === 'scholar' && (
                  <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelClass}>University / Campus</label>
                        <input
                          type="text"
                          placeholder="e.g. UR Huye Campus"
                          value={userUniv}
                          onChange={(e) => setUserUniv(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Year Level</label>
                        <input
                          type="text"
                          placeholder="e.g. Year 2 Scholar"
                          value={userYear}
                          onChange={(e) => setUserYear(e.target.value)}
                          className={inputClass}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelClass}>Assigned Cohort</label>
                        <select
                          value={userCohortId}
                          onChange={(e) => setUserCohortId(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">No Cohort (Unassigned)</option>
                          {cohortsList.map((cohort) => (
                            <option key={cohort.id} value={cohort.id}>
                              {cohort.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelClass}>Assigned Mentor</label>
                        <select
                          value={userAssignedMentor}
                          onChange={(e) => setUserAssignedMentor(e.target.value)}
                          className={inputClass}
                        >
                          <option value="">No Mentor (Unassigned)</option>
                          {usersList
                            .filter((u) => u.role === 'mentor')
                            .map((mentor) => (
                              <option key={mentor.id} value={mentor.id}>
                                {mentor.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-4 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setIsUserModalOpen(false)}
                    className="px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs uppercase hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingUser}
                    className="px-5 py-2.5 bg-blue-900 hover:bg-blue-800 dark:bg-yellow-400 dark:hover:bg-yellow-300 text-white dark:text-slate-950 rounded-xl font-bold text-xs uppercase inline-flex items-center gap-1.5 transition disabled:opacity-50"
                  >
                    <Save size={13} />
                    <span>{savingUser ? 'Saving...' : 'Save User'}</span>
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
