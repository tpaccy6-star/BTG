import React, { useEffect, useRef, useState } from 'react';
import {
  Home,
  BookOpen,
  FileText,
  Settings,
  MessageCircle,
  Users,
  Database,
  Shield,
  ChevronDown,
  ChevronRight,
  GraduationCap,
  HeartHandshake,
  Megaphone,
  Layers,
  Building2,
  Crown,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';

function getRoleNavTree(userRole) {
  const programChildren = [
    { id: 'academic-results', label: 'Academic Results', icon: GraduationCap, view: 'academic-results', hash: '#/academic-results' },
    { id: 'friendly-weeks', label: 'Friendly Weeks', icon: Users, view: 'friendly-weeks', hash: '#/friendly-weeks' },
    { id: 'courses', label: 'Courses', icon: BookOpen, view: 'courses', hash: '#/courses' },
    { id: 'assistance', label: 'Support & Assistance', icon: HeartHandshake, view: 'assistance', hash: '#/assistance' },
  ];

  const pillarChildren = (view, subType) => [
    { id: `${view}-career`, label: 'Career Readiness', icon: BookOpen, view, subType, subValue: 'career', hash: `#/${view}/career` },
    { id: `${view}-entrepreneur`, label: 'Entrepreneurship', icon: BookOpen, view, subType, subValue: 'entrepreneur', hash: `#/${view}/entrepreneur` },
    { id: `${view}-english`, label: 'Professional English', icon: BookOpen, view, subType, subValue: 'english', hash: `#/${view}/english` },
    { id: `${view}-life`, label: 'Life Skills', icon: BookOpen, view, subType, subValue: 'life', hash: `#/${view}/life` },
  ];

  const settingsChildren = [
    { id: 'settings-general', label: 'System Parameters', icon: Database, view: 'settings', subType: 'settings', subValue: 'general', hash: '#/settings/general' },
    { id: 'settings-users', label: 'Users CRUD', icon: Users, view: 'settings', subType: 'settings', subValue: 'users', hash: '#/settings/users' },
    { id: 'settings-lessons', label: 'Curriculum CRUD', icon: BookOpen, view: 'settings', subType: 'settings', subValue: 'lessons', hash: '#/settings/lessons' },
    { id: 'settings-announcements', label: 'Broadcasts CRUD', icon: Megaphone, view: 'settings', subType: 'settings', subValue: 'announcements', hash: '#/settings/announcements' },
    { id: 'settings-submissions', label: 'Submissions CRUD', icon: FileText, view: 'settings', subType: 'settings', subValue: 'submissions', hash: '#/settings/submissions' },
  ];

  if (userRole === 'scholar' || userRole === 'beneficiary') {
    return [
      { id: 'dashboard', icon: Home, label: 'Dashboard', view: 'dashboard', hash: '#/dashboard' },
      { id: 'programs', icon: Database, label: 'Program Suite', view: 'programs', hash: '#/programs', children: programChildren },
      { id: 'chat', icon: MessageCircle, label: 'Messages', view: 'chat', hash: '#/chat' },
    ];
  }

  if (userRole === 'ceo') {
    const ceoProgramChildren = programChildren.map((child) =>
      child.id === 'assistance' ? { ...child, label: 'Payment Approvals' } : child
    );
    return [
      { id: 'dashboard', icon: Crown, label: 'Executive Overview', view: 'dashboard', hash: '#/dashboard' },
      { id: 'cohorts', icon: Layers, label: 'Cohorts', view: 'cohorts', hash: '#/cohorts' },
      { id: 'programs', icon: Database, label: 'Program Suite', view: 'programs', hash: '#/programs', children: ceoProgramChildren },
      { id: 'school-reports', icon: Building2, label: 'School Reports', view: 'school-reports', hash: '#/school-reports' },
      { id: 'announcements', icon: Megaphone, label: 'Broadcasts', view: 'announcements', hash: '#/announcements' },
      { id: 'chat', icon: MessageCircle, label: 'Leadership Chat', view: 'chat', hash: '#/chat' },
      { id: 'settings', icon: Settings, label: 'Settings', view: 'settings', hash: '#/settings' },
    ];
  }

  if (userRole === 'collaborator') {
    return [
      { id: 'school-reports', icon: Building2, label: 'School Reports', view: 'school-reports', hash: '#/school-reports' },
      { id: 'chat', icon: MessageCircle, label: 'Messages', view: 'chat', hash: '#/chat' },
      { id: 'settings', icon: Settings, label: 'Settings', view: 'settings', hash: '#/settings' },
    ];
  }

  if (userRole === 'mentor') {
    return [
      { id: 'scholars', icon: Users, label: 'My Scholars', view: 'scholars', hash: '#/scholars' },
      { id: 'mentorship', icon: HeartHandshake, label: 'Mentorship', view: 'mentorship', hash: '#/mentorship' },
      { id: 'announcements', icon: Megaphone, label: 'Broadcasts', view: 'announcements', hash: '#/announcements' },
      { id: 'chat', icon: MessageCircle, label: 'Messages', view: 'chat', hash: '#/chat' },
    ];
  }

  if (userRole === 'teacher') {
    const teacherProgramChildren = [
      { id: 'courses', label: 'Courses', icon: BookOpen, view: 'courses', hash: '#/courses' },
      { id: 'assistance', label: 'Allowance', icon: HeartHandshake, view: 'assistance', hash: '#/assistance' },
    ];
    return [
      { id: 'dashboard', icon: Home, label: 'Global Hub', view: 'dashboard', hash: '#/dashboard' },
      { id: 'cohorts', icon: Layers, label: 'Cohorts', view: 'cohorts', hash: '#/cohorts' },
      { id: 'programs', icon: Database, label: 'Program Suite', view: 'courses', hash: '#/courses', children: teacherProgramChildren },
      { id: 'school-reports', icon: Building2, label: 'School Reports', view: 'school-reports', hash: '#/school-reports' },
      { id: 'announcements', icon: Megaphone, label: 'Broadcasts', view: 'announcements', hash: '#/announcements' },
      { id: 'chat', icon: MessageCircle, label: 'Messages', view: 'chat', hash: '#/chat' },
    ];
  }

  // Admin / Staff
  return [
    { id: 'dashboard', icon: Shield, label: 'Overview', view: 'dashboard', hash: '#/dashboard' },
    ...(userRole === 'admin' ? [{ id: 'cohorts', icon: Layers, label: 'Cohorts', view: 'cohorts', hash: '#/cohorts' }] : []),
    ...(userRole === 'admin'
      ? [{ id: 'users', icon: Users, label: 'Users', view: 'settings', subType: 'settings', subValue: 'users', hash: '#/settings/users' }]
      : []),
    { id: 'programs', icon: Database, label: 'Program Suite', view: 'programs', hash: '#/programs', children: programChildren },
    { id: 'school-reports', icon: Building2, label: 'School Reports', view: 'school-reports', hash: '#/school-reports' },
    { id: 'announcements', icon: Megaphone, label: 'Broadcasts', view: 'announcements', hash: '#/announcements' },
    { id: 'chat', icon: MessageCircle, label: 'Messages', view: 'chat', hash: '#/chat' },
    { id: 'settings', icon: Settings, label: 'Settings', view: 'settings', subType: 'settings', subValue: 'general', hash: '#/settings/general' },
  ];
}

export default function Sidebar({
  userRole,
  currentView,
  subRoutes = {},
  onNavigate,
  isDesktopSidebarOpen,
  isMobileDrawerOpen = false,
  closeMobileDrawer,
  currentUser,
  onLogout,
}) {
  const navTree = getRoleNavTree(userRole);
  const [expandedGroups, setExpandedGroups] = useState(() => ({
    programs: true,
    curriculum: currentView === 'curriculum',
    settings: currentView === 'settings' && userRole === 'admin',
  }));
  const [flyoutId, setFlyoutId] = useState(null);
  const railRef = useRef(null);

  const isChildActive = (child) => {
    if (child.subType === 'curriculum') return currentView === 'curriculum' && subRoutes.curriculum === child.subValue;
    if (child.subType === 'settings') return currentView === 'settings' && subRoutes.settings === child.subValue;
    return currentView === child.view;
  };

  const isParentActive = (item) => {
    if (item.children?.length) {
      return item.children.some((c) => isChildActive(c)) || currentView === item.view;
    }
    if (item.subType === 'settings') {
      return currentView === 'settings' && subRoutes.settings === item.subValue;
    }
    return currentView === item.view;
  };

  // Auto-expand the active Level 1 group when route changes
  useEffect(() => {
    const activeParent = navTree.find((item) => item.children?.length && isParentActive(item));
    if (activeParent) {
      setExpandedGroups((prev) => ({ ...prev, [activeParent.id]: true }));
    }
  }, [currentView, userRole]);

  // Close collapsed flyout on outside click or Escape
  useEffect(() => {
    if (!flyoutId) return undefined;
    const handleOutside = (e) => {
      if (railRef.current && !railRef.current.contains(e.target)) {
        setFlyoutId(null);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setFlyoutId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [flyoutId]);

  const handleSelectItem = (item, closeFlyout = true) => {
    if (onNavigate) {
      onNavigate({
        view: item.view,
        subType: item.subType || null,
        subValue: item.subValue || null,
        hash: item.hash,
      });
    }
    if (closeFlyout) setFlyoutId(null);
    if (closeMobileDrawer) closeMobileDrawer();
  };

  const toggleGroup = (id) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const renderTree = (expanded) => (
    <>
      <nav
        aria-label="Workspace navigation"
        className={`rise-main-nav flex-1 ${expanded ? 'overflow-y-auto pr-0.5 space-y-1.5' : 'space-y-2 flex flex-col items-center'}`}
      >
        {expanded && (
          <p className="rise-nav-label px-3 text-[10px] font-bold uppercase tracking-[0.15em] mb-2">
            Workspace
          </p>
        )}

        {navTree.map((item) => {
          const active = isParentActive(item);
          const hasChildren = Boolean(item.children?.length);
          const isGroupOpen = Boolean(expandedGroups[item.id]);

          if (expanded) {
            return (
              <div key={item.id} className="w-full">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (hasChildren) {
                        toggleGroup(item.id);
                      } else {
                        handleSelectItem(item);
                      }
                    }}
                    aria-expanded={hasChildren ? isGroupOpen : undefined}
                    className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl transition-all duration-150 ${
                      active
                        ? 'rise-nav-link-active'
                        : 'rise-nav-tile-idle text-slate-200 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center space-x-3 min-w-0">
                      <item.icon size={17} className="rise-nav-icon shrink-0" />
                      <span className="font-semibold text-xs whitespace-nowrap truncate">
                        {item.label}
                      </span>
                    </span>
                    {hasChildren && (
                      <span className="shrink-0 ml-2 opacity-80">
                        {isGroupOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                      </span>
                    )}
                  </button>
                </div>

                {/* Level 2 Indented Sub-navigation */}
                <AnimatePresence initial={false}>
                  {hasChildren && isGroupOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16 }}
                      className="rise-subnav-tree ml-5 pl-3 mt-1.5 mb-1 space-y-1 overflow-hidden"
                    >
                      {item.children.map((child) => {
                        const childActive = isChildActive(child);
                        const ChildIcon = child.icon;
                        return (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => handleSelectItem(child)}
                            aria-current={childActive ? 'page' : undefined}
                            className={`rise-subnav-item w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left text-[11px] font-semibold transition-all ${
                              childActive ? 'rise-subnav-item-active' : ''
                            }`}
                          >
                            <ChildIcon
                              size={13}
                              className={`shrink-0 ${childActive ? 'text-yellow-400' : 'opacity-70'}`}
                            />
                            <span className="truncate">{child.label}</span>
                          </button>
                        );
                      })}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          }

          // Collapsed Rail (w-20) — Hover/Click flyout shows Level 2 indented children
          const flyoutOpen = flyoutId === item.id;
          return (
            <div
              key={item.id}
              className="relative flex items-center justify-center w-full group"
              onMouseLeave={() => {
                if (flyoutOpen) setFlyoutId(null);
              }}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute -left-3 w-1 h-6 rounded-r-full bg-[#f74f22]"
                />
              )}

              <button
                type="button"
                onClick={() => {
                  if (hasChildren) {
                    setFlyoutId((cur) => (cur === item.id ? null : item.id));
                  } else {
                    handleSelectItem(item);
                  }
                }}
                onMouseEnter={() => {
                  if (hasChildren) setFlyoutId(item.id);
                }}
                title={item.label}
                aria-label={item.label}
                aria-haspopup={hasChildren ? 'menu' : undefined}
                aria-expanded={hasChildren ? flyoutOpen : undefined}
                className={`w-12 h-11 inline-flex items-center justify-center rounded-xl transition-all duration-150 ${
                  active ? 'rise-nav-link-active' : 'rise-nav-tile-idle text-slate-200 hover:text-white'
                }`}
              >
                <item.icon size={18} className="rise-nav-icon shrink-0" />
              </button>

              {/* Tooltip for leaf items */}
              {!hasChildren && (
                <span
                  role="tooltip"
                  className="pointer-events-none absolute left-full ml-3 px-2.5 py-1.5 rounded-lg bg-[#10284b] text-white border border-white/15 text-[11px] font-bold whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 shadow-xl z-50"
                >
                  {item.label}
                </span>
              )}

              {/* Flyout Submenu for Level 1 Parents when Collapsed */}
              {hasChildren && flyoutOpen && (
                <div
                  role="menu"
                  aria-label={`${item.label} submenu`}
                  className="absolute left-full top-0 ml-2.5 w-56 rounded-2xl bg-[#1a365f] dark:bg-[#000320] border border-white/15 p-2.5 shadow-2xl z-50"
                >
                  <div className="px-2.5 py-1.5 border-b border-white/15 mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-yellow-400">
                      {item.label}
                    </span>
                    <span className="text-[10px] font-semibold text-white/60">Level 2</span>
                  </div>
                  <div className="rise-subnav-tree ml-1.5 pl-2.5 space-y-1">
                    {item.children.map((child) => {
                      const childActive = isChildActive(child);
                      const ChildIcon = child.icon;
                      return (
                        <button
                          key={child.id}
                          type="button"
                          role="menuitem"
                          onClick={() => handleSelectItem(child)}
                          className={`rise-subnav-item w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs font-semibold transition-all ${
                            childActive ? 'rise-subnav-item-active' : ''
                          }`}
                        >
                          <ChildIcon
                            size={13}
                            className={`shrink-0 ${childActive ? 'text-yellow-400' : 'opacity-75'}`}
                          />
                          <span className="truncate">{child.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </>
  );

  return (
    <>
      {/* Desktop Hierarchical Sidebar */}
      <aside
        ref={railRef}
        className={`rise-sidebar hidden lg:flex flex-col border-r transition-all duration-300 ease-in-out z-40 shrink-0 px-3 py-5 ${
          isDesktopSidebarOpen ? 'w-[264px]' : 'w-20'
        }`}
      >
        <div
          className={`rise-brand-header flex min-h-[58px] items-center gap-3 border-b px-2 pb-4 mb-5 ${
            !isDesktopSidebarOpen && 'justify-center px-0 border-none'
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelectItem(
              userRole === 'collaborator'
                ? { view: 'school-reports', hash: '#/school-reports' }
                : { view: 'dashboard', hash: '#/dashboard' }
            )}
            className="rise-brand-mark flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border p-1.5 shadow-md"
          >
            <img src="/rise-logo.png" alt="Rise Her" className="h-full w-full object-contain logo-sharp" />
          </button>
          {isDesktopSidebarOpen && (
            <div className="min-w-0">
              <span className="rise-brand-name block text-sm font-bold tracking-tight leading-tight">
                Rise Her
              </span>
              <span className="rise-brand-subtitle mt-1 block text-[10px] font-semibold uppercase tracking-[0.14em]">
                Generation Rise Foundation
              </span>
            </div>
          )}
        </div>

        {renderTree(isDesktopSidebarOpen)}
      </aside>

      {/* Mobile Slide-Out Hierarchical Drawer */}
      <AnimatePresence>
        {isMobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeMobileDrawer}
              className="fixed inset-0 bg-[#000320]/60 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
              className="rise-sidebar relative z-10 flex flex-col w-72 max-w-[85vw] h-full border-r px-3.5 py-5"
            >
              <div className="rise-brand-header flex items-center justify-between gap-3 border-b px-1.5 pb-4 mb-4">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="rise-brand-mark flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border p-1.5 shadow-md">
                    <img src="/rise-logo.png" alt="Rise Her" className="h-full w-full object-contain logo-sharp" />
                  </div>
                  <div className="min-w-0">
                    <span className="rise-brand-name block text-sm font-bold tracking-tight truncate">
                      Rise Her
                    </span>
                    <span className="rise-brand-subtitle block text-[9px] font-semibold uppercase tracking-[0.12em] truncate">
                      Navigation Tree
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeMobileDrawer}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
                >
                  <X size={16} />
                </button>
              </div>

              {renderTree(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
