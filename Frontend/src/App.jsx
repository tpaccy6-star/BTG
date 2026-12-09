import React, { useState, useEffect } from 'react';
import { 
  Home, BookOpen, FileText, MessageCircle, Users, Layers, Megaphone,
  CheckCircle2, User, PanelLeftClose, PanelLeftOpen, Bell, Sun, Moon, HeartHandshake, Building2, Settings, Crown
} from 'lucide-react';
import { AnimatePresence } from 'framer-motion';

// Import modular layouts and views
import Sidebar from './components/Sidebar';
import Header from './components/Header';
import LiveClassAlertListener from './components/live/LiveClassAlertListener';
import { resetSocketClient } from './utils/socketClient';
import { resetRealtimeCache, startRealtimeCacheSync } from './utils/realtimeCache';
import LoginPage from './views/LoginPage';
import ScholarDashboard from './views/ScholarDashboard';
import TeacherDashboard from './views/TeacherDashboard';
import AdminDashboard from './views/AdminDashboard';
import CeoDashboard from './views/CeoDashboard';
import LessonView from './views/LessonView';
import DirectMessagesView from './views/DirectMessagesView';
import ProfileView from './views/ProfileView';
import LiveClassroomView from './views/LiveClassroomView';

// Newly implemented dashboard views
import ScholarsView from './views/ScholarsView';
import CohortsView from './views/CohortsView';
import CurriculumView from './views/CurriculumView';
import AnnouncementsView from './views/AnnouncementsView';
import UsersDirectoryView from './views/UsersDirectoryView';
import SettingsView from './views/SettingsView';
import ProgramWorkspace from './views/ProgramWorkspace';
import CollaboratorReportsView from './views/CollaboratorReportsView';

const programWorkspaceViews = new Set([
  'academic-results',
  'friendly-weeks',
  'courses',
  'mentorship',
  'assistance',
]);

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [userRole, setUserRole] = useState('scholar');
  const [currentView, setCurrentView] = useState('dashboard');
  const [activeLiveSessionId, setActiveLiveSessionId] = useState(null);
  const [curriculumPillar, setCurriculumPillar] = useState('career');
  const [settingsTab, setSettingsTab] = useState('general');
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) return saved === 'dark';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      // Auto-adapt if user hasn't explicitly set their override in localStorage
      if (!localStorage.getItem('theme')) {
        setIsDarkMode(e.matches);
      }
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, []);
  
  // Active curriculum elements
  const [lessons, setLessons] = useState([]);
  const [selectedLessonId, setSelectedLessonId] = useState('entrepreneur-1');
  const [loadingSession, setLoadingSession] = useState(true);

  // --- 1. Session check on load ---
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem('token');
      if (!token) {
        setLoadingSession(false);
        return;
      }

      try {
        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        const data = await response.json();
        
        if (response.ok && data.user) {
          setCurrentUser(data.user);
          setUserRole(data.user.role);
          setIsLoggedIn(true);
        } else {
          // Token expired or invalid
          handleLogout();
        }
      } catch (err) {
        console.error('Session verification error:', err);
      } finally {
        setLoadingSession(false);
      }
    };

    verifySession();
  }, []);

  // --- 2. Synchronize navigation state with window hash ---
  useEffect(() => {
    const validViews = [
      'dashboard', 'lesson',
      'chat', 'profile', 'scholars', 'users',
      'curriculum', 'academic-results', 'friendly-weeks',
      'courses', 'mentorship', 'assistance', 'settings', 'cohorts', 'announcements', 'school-reports'
    ];
    const validPillars = ['career', 'entrepreneur', 'english', 'life'];
    const validTaskTabs = ['due', 'completed'];
    const validSettingsTabs = ['general', 'users', 'lessons', 'announcements', 'submissions'];

    const handleHashChange = () => {
      const hash = window.location.hash;
      if (hash && hash !== '#/login' && hash !== '#/home') {
        const clean = hash.replace(/^#\//, '');
        const [view, sub, sub2] = clean.split('/');
        if (view === 'live' && sub) {
          setActiveLiveSessionId(sub);
          setCurrentView('live-room');
          if (!localStorage.getItem('token')) {
            sessionStorage.setItem('pendingLiveSessionId', sub);
          }
          return;
        }
        if (view === 'live-classroom') {
          setCurrentView('courses');
          window.location.hash = '#/courses';
          return;
        }
        if (view === 'programs' || view === 'reports') {
          setCurrentView('dashboard');
          window.location.hash = '#/dashboard';
          return;
        }
        if (view === 'users') {
          setCurrentView('settings');
          setSettingsTab('users');
          window.location.hash = '#/settings/users';
          return;
        }
        if (view === 'catalog' || view === 'tasks' || view === 'grading' || view === 'curriculum') {
          setCurrentView('courses');
          window.location.hash = '#/courses';
          return;
        }
        if (validViews.includes(view)) {
          setCurrentView(view);
          if (view === 'settings') {
            setSettingsTab(sub === 'users' ? 'users' : 'general');
          }
        }
      }
    };

    window.addEventListener('hashchange', handleHashChange);
    handleHashChange(); // Sync initial mount
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (!isLoggedIn && !loadingSession && window.location.hash !== '#/login') {
      window.location.hash = '#/login';
    }
  }, [isLoggedIn, loadingSession]);

  useEffect(() => {
    if (!isLoggedIn || userRole === 'mentor' || userRole === 'collaborator' || userRole === 'ceo') return;
    if (currentView === 'mentorship') {
      setCurrentView('courses');
      window.location.hash = '#/courses';
      return;
    }
    if (userRole !== 'admin' && userRole !== 'teacher') {
      if (currentView === 'cohorts') {
        setCurrentView('dashboard');
        window.location.hash = '#/dashboard';
      }
    }
  }, [isLoggedIn, userRole, currentView]);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'ceo') return;
    if (currentView === 'mentorship') {
      setCurrentView('courses');
      window.location.hash = '#/courses';
      return;
    }
    const allowedCeoViews = [
      'dashboard', 'cohorts', 'academic-results', 'friendly-weeks',
      'courses', 'assistance', 'school-reports', 'announcements',
      'chat', 'profile', 'settings'
    ];
    if (!allowedCeoViews.includes(currentView)) {
      setCurrentView('dashboard');
      window.location.hash = '#/dashboard';
    }
  }, [isLoggedIn, userRole, currentView]);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'collaborator') return;
    const allowedCollaboratorViews = ['school-reports', 'chat', 'profile', 'settings'];
    if (!allowedCollaboratorViews.includes(currentView)) {
      setCurrentView('school-reports');
      window.location.hash = '#/school-reports';
    }
  }, [isLoggedIn, userRole, currentView]);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'mentor') return;
    if (currentView === 'courses') {
      setCurrentView('mentorship');
      window.location.hash = '#/mentorship';
      return;
    }
    const allowedMentorViews = [
      'chat', 'profile', 'settings', 'announcements', 'scholars',
      'mentorship', 'lesson', 'live-room'
    ];
    if (!allowedMentorViews.includes(currentView)) {
      setCurrentView('scholars');
      window.location.hash = '#/scholars';
    }
  }, [isLoggedIn, userRole, currentView]);

  useEffect(() => {
    if (!isLoggedIn || userRole !== 'teacher') return;
    if (currentView === 'mentorship') {
      setCurrentView('courses');
      window.location.hash = '#/courses';
      return;
    }
    const allowedTeacherViews = [
      'dashboard', 'cohorts', 'courses', 'assistance',
      'announcements', 'chat', 'profile', 'settings',
      'live-room', 'school-reports'
    ];
    if (!allowedTeacherViews.includes(currentView)) {
      const fallback = ['reports', 'academic-results', 'friendly-weeks'].includes(currentView)
        ? 'courses'
        : 'dashboard';
      setCurrentView(fallback);
      window.location.hash = `#/${fallback}`;
    }
  }, [isLoggedIn, userRole, currentView]);

  // --- 3. Connect real-time DB cache sync & load curriculum lessons once authenticated ---
  useEffect(() => {
    if (!isLoggedIn) return undefined;
    return startRealtimeCacheSync();
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isLoggedIn) return;

    const fetchLessons = async () => {
      try {
        const token = localStorage.getItem('token');
        const response = await fetch('/api/lessons', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        if (response.ok) {
          const data = await response.json();
          setLessons(data);
          if (data.length > 0) {
            setSelectedLessonId(data[0].id);
          }
        }
      } catch (err) {
        console.error('Failed to load lessons:', err);
      }
    };

    fetchLessons();
  }, [isLoggedIn, userRole]);

  // Refresh user object (e.g. following task upload or profile update)
  const refreshUserSession = async () => {
    const token = localStorage.getItem('token');
    if (!token) return;
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setCurrentUser(data.user);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const openLiveSession = (sessionId) => {
    if (!sessionId) return;
    setActiveLiveSessionId(sessionId);
    setCurrentView('live-room');
    window.location.hash = `#/live/${sessionId}`;
  };

  const handleLoginSuccess = (data) => {
    resetRealtimeCache();
    localStorage.setItem('token', data.token);
    resetSocketClient();
    setCurrentUser(data.user);
    setUserRole(data.user.role);
    setIsLoggedIn(true);
    const pendingLiveId = sessionStorage.getItem('pendingLiveSessionId');
    if (pendingLiveId) {
      sessionStorage.removeItem('pendingLiveSessionId');
      openLiveSession(pendingLiveId);
      return;
    }
    const landingView = data.user.role === 'collaborator'
      ? 'school-reports'
      : data.user.role === 'mentor'
        ? 'chat'
        : 'dashboard';
    setCurrentView(landingView);
    window.location.hash = `#/${landingView}`;
  };

  const handleLogout = () => {
    resetSocketClient();
    resetRealtimeCache();
    localStorage.removeItem('token');
    sessionStorage.removeItem('pendingLiveSessionId');
    setActiveLiveSessionId(null);
    setCurrentUser(null);
    setIsLoggedIn(false);
    setCurrentView('dashboard');
    window.location.hash = '#/login';
  };

  const toggleDesktopSidebar = () => setIsDesktopSidebarOpen(!isDesktopSidebarOpen);

  const handleTreeNavigate = ({ view, subType, subValue, hash }) => {
    setCurrentView(view);
    if (subType === 'curriculum' && subValue) setCurriculumPillar(subValue);
    if (subType === 'settings' && subValue) setSettingsTab(subValue);
    window.location.hash = hash || `#/${view}`;
  };

  // Render loading screen during initial session verification
  if (loadingSession) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-slate-400">
        <div className="w-12 h-12 bg-white rounded-2xl flex items-center justify-center shadow-inner border border-slate-100 mb-4 animate-pulse">
          <BookOpen size={24} className="text-blue-900" />
        </div>
        <p className="text-xs font-bold uppercase tracking-widest">Verifying Connection...</p>
      </div>
    );
  }

  // --- Auth layout guards ---
  if (!isLoggedIn) {
    return <LoginPage onLoginSuccess={handleLoginSuccess} isDarkMode={isDarkMode} setIsDarkMode={setIsDarkMode} />;
  }

  // Standalone full-screen Live Classroom Room (no Sidebar, Header, or MobileNavbar)
  if (currentView === 'live-room' && activeLiveSessionId) {
    return (
      <div className={isDarkMode ? 'dark' : ''}>
        <LiveClassroomView
          sessionId={activeLiveSessionId}
          currentUser={currentUser}
          onExit={() => {
            setActiveLiveSessionId(null);
            const returnView = userRole === 'mentor' ? 'mentorship' : 'courses';
            setCurrentView(returnView);
            window.location.hash = `#/${returnView}`;
          }}
        />
      </div>
    );
  }

  // Mobile Bottom Navigation Component
  const MobileNavbar = () => {
    let items = [];
    if (userRole === 'ceo') {
      items = [
        { id: 'dashboard', icon: Crown, label: 'Executive' },
        { id: 'cohorts', icon: Layers, label: 'Cohorts' },
        { id: 'school-reports', icon: Building2, label: 'Reports' },
        { id: 'announcements', icon: Megaphone, label: 'Broadcasts' },
        { id: 'chat', icon: MessageCircle, label: 'Chat' }
      ];
    } else if (userRole === 'collaborator') {
      items = [
        { id: 'school-reports', icon: Building2, label: 'Reports' },
        { id: 'chat', icon: MessageCircle, label: 'Staff Chat' },
        { id: 'settings', icon: Settings, label: 'Settings' },
        { id: 'profile', icon: User, label: 'Profile' }
      ];
    } else if (userRole === 'mentor') {
      items = [
        { id: 'scholars', icon: Users, label: 'Scholars' },
        { id: 'mentorship', icon: HeartHandshake, label: 'Mentorship' },
        { id: 'announcements', icon: Megaphone, label: 'Notices' },
        { id: 'chat', icon: MessageCircle, label: 'Messages' },
        { id: 'profile', icon: User, label: 'Profile' }
      ];
    } else if (userRole === 'scholar' || userRole === 'beneficiary') {
      items = [
        { id: 'dashboard', icon: Home, label: 'Dashboard' },
        { id: 'academic-results', icon: BookOpen, label: 'Results' },
        { id: 'assistance', icon: HeartHandshake, label: 'Support' },
        { id: 'chat', icon: MessageCircle, label: 'Chat' },
        { id: 'profile', icon: User, label: 'Profile' }
      ];
    } else if (userRole === 'teacher') {
      items = [
        { id: 'dashboard', icon: Home, label: 'Hub' },
        { id: 'cohorts', icon: Layers, label: 'Cohorts' },
        { id: 'courses', icon: BookOpen, label: 'Courses' },
        { id: 'announcements', icon: Megaphone, label: 'Notices' },
        { id: 'chat', icon: MessageCircle, label: 'DMs' }
      ];
    } else {
      // Admin/Staff
      items = [
        { id: 'dashboard', icon: Home, label: 'Hub' },
        { id: 'academic-results', icon: BookOpen, label: 'Results' },
        { id: 'assistance', icon: HeartHandshake, label: 'Support' },
        { id: 'chat', icon: MessageCircle, label: 'DMs' },
        { id: 'profile', icon: User, label: 'Profile' }
      ];
    }

    return (
      <div className="rise-mobile-nav lg:hidden fixed bottom-0 left-0 right-0 border-t pb-safe z-50 transition-all duration-200">
        <nav
          aria-label="Mobile navigation"
          className="flex h-16 items-stretch justify-around px-1"
        >
          {items.map((item) => {
            const isActive = currentView === item.id
              || ((item.id === 'courses' || item.id === 'mentorship') && currentView === 'lesson');
            return (
              <button
                key={item.id}
                type="button"
                aria-label={item.id === 'dashboard' ? 'Home' : item.label}
                aria-current={isActive ? 'page' : undefined}
                title={item.id === 'dashboard' ? 'Home' : item.label}
                onClick={() => {
                  setCurrentView(item.id);
                  window.location.hash = `#/${item.id}`;
                }}
                className={`flex h-full min-w-0 flex-1 flex-col items-center justify-center gap-1 px-1 text-center transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-blue-500 ${
                  isActive ? 'text-blue-900 dark:text-yellow-400' : 'text-slate-400'
                }`}
              >
                <span className={`inline-flex items-center justify-center w-8 h-7 rounded-xl transition-colors ${
                  isActive ? 'bg-[#fff0eb] dark:bg-[#20324a]' : ''
                }`}>
                  <item.icon size={18} />
                </span>
                <span className="w-full truncate text-[10px] font-bold leading-tight">
                  {item.id === 'dashboard' ? 'Home' : item.label}
                </span>
              </button>
            );
          })}

        </nav>
      </div>
    );
  };

  return (
    <div className={`rise-app flex h-[100dvh] font-sans overflow-hidden transition-colors duration-200 ${
      isDarkMode ? 'dark' : ''
    }`}>
      <LiveClassAlertListener
        isSuppressed={currentView === 'live-room'}
        onJoinSession={openLiveSession}
      />
      
      <Sidebar
        userRole={userRole}
        currentView={currentView}
        subRoutes={{
          curriculum: curriculumPillar,
          settings: settingsTab,
        }}
        onNavigate={handleTreeNavigate}
        isDesktopSidebarOpen={isDesktopSidebarOpen}
        isMobileDrawerOpen={isMobileDrawerOpen}
        closeMobileDrawer={() => setIsMobileDrawerOpen(false)}
        currentUser={currentUser}
        onLogout={handleLogout}
      />

      {/* Main Container Area */}
      <main className="flex-1 flex flex-col h-[100dvh] min-w-0 relative overflow-hidden">
        <Header 
          currentUser={currentUser}
          userRole={userRole}
          currentView={currentView}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
          toggleDesktopSidebar={toggleDesktopSidebar}
          onOpenMobileMenu={() => setIsMobileDrawerOpen(true)}
          setCurrentView={setCurrentView}
          onLogout={handleLogout}
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
        />
        
        {/* Scrollable Workspace (locked edge-to-edge on chat view to prevent double scrollbars) */}
        <div className={`flex-1 min-h-0 flex flex-col ${currentView === 'chat' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          <div
            className={
              currentView === 'chat'
                ? 'flex-1 min-h-0 p-0 sm:p-3 lg:p-5 pb-16 lg:pb-5 flex flex-col'
                : 'flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8'
            }
          >
            <div className={`w-full max-w-[1440px] mx-auto ${currentView === 'chat' ? 'flex-1 min-h-0 flex flex-col' : 'h-full'}`}>
              <AnimatePresence mode="wait">
                {currentView === 'dashboard' && (userRole === 'scholar' || userRole === 'beneficiary') && (
                  <ScholarDashboard
                    currentUser={currentUser}
                    setCurrentView={setCurrentView}
                    onJoinLiveSession={openLiveSession}
                    key="scholar-dash"
                  />
                )}
                {currentView === 'dashboard' && userRole === 'teacher' && (
                  <TeacherDashboard
                    currentUser={currentUser}
                    setCurrentView={setCurrentView}
                    onJoinLiveSession={openLiveSession}
                    key="teacher-dash"
                  />
                )}
                {currentView === 'dashboard' && userRole === 'ceo' && (
                  <CeoDashboard currentUser={currentUser} setCurrentView={setCurrentView} key="ceo-dash" />
                )}
                {currentView === 'dashboard' && (userRole === 'admin' || userRole === 'staff') && (
                  <AdminDashboard
                    currentUser={currentUser}
                    setCurrentView={setCurrentView}
                    onSelectSettingsTab={setSettingsTab}
                    onJoinLiveSession={openLiveSession}
                    key="admin-dash"
                  />
                )}
                {currentView === 'dashboard' && userRole === 'mentor' && (
                  <ScholarsView currentUser={currentUser} setCurrentView={setCurrentView} lessons={lessons} key="mentor-dash" />
                )}
                
                {currentView === 'lesson' && (
                  <LessonView currentUser={currentUser} lessons={lessons} selectedLessonId={selectedLessonId} setCurrentView={setCurrentView} onUpdateUser={refreshUserSession} key="lesson" />
                )}
                {currentView === 'scholars' && (
                  <ScholarsView currentUser={currentUser} setCurrentView={setCurrentView} lessons={lessons} key="scholars" />
                )}
                {currentView === 'chat' && (
                  <DirectMessagesView
                    currentUser={currentUser}
                    userRole={userRole}
                    isDarkMode={isDarkMode}
                    setIsDarkMode={setIsDarkMode}
                    key="chat"
                  />
                )}
                {currentView === 'profile' && (
                  <ProfileView currentUser={currentUser} onLogout={handleLogout} onUpdateUser={refreshUserSession} key="profile" />
                )}

                {/* Dynamic fully-implemented views */}
                {currentView === 'cohorts' && ['admin', 'teacher', 'ceo'].includes(userRole) && (
                  <CohortsView currentUser={currentUser} userRole={userRole} key="cohorts" />
                )}
                {currentView === 'curriculum' && (
                  <CurriculumView lessons={lessons} onUpdateUser={refreshUserSession} selectedPillar={curriculumPillar} onSelectPillar={setCurriculumPillar} key="curriculum" />
                )}
                {currentView === 'announcements' && (
                  <AnnouncementsView currentUser={currentUser} userRole={userRole} key="announcements" />
                )}
                {currentView === 'users' && (
                  <UsersDirectoryView key="users" />
                )}
                {currentView === 'settings' && (
                  <SettingsView
                    currentUser={currentUser}
                    userRole={userRole}
                    onLogout={handleLogout}
                    onUpdateUser={refreshUserSession}
                    activeTab={settingsTab}
                    onSelectTab={setSettingsTab}
                    setCurrentView={setCurrentView}
                    isDarkMode={isDarkMode}
                    setIsDarkMode={setIsDarkMode}
                    key="settings"
                  />
                )}

                {currentView === 'school-reports' && ['collaborator', 'admin', 'teacher', 'staff', 'ceo'].includes(userRole) && (
                  <CollaboratorReportsView currentUser={currentUser} userRole={userRole} key="school-reports" />
                )}

                {programWorkspaceViews.has(currentView) && (
                  <ProgramWorkspace
                    currentView={currentView}
                    setCurrentView={setCurrentView}
                    userRole={userRole}
                    currentUser={currentUser}
                    onJoinLiveSession={openLiveSession}
                    onOpenSidebarLevels={() => {
                      if (window.innerWidth >= 1024) setIsDesktopSidebarOpen(true);
                      else setIsMobileDrawerOpen(true);
                    }}
                    key="program-workspace"
                  />
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Mobile bottom nav layout */}
        <MobileNavbar />
      </main>
    </div>
  );
}
