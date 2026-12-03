import React, { useState } from 'react';
import { BookOpen, CheckSquare, ChevronRight, Lock, PlayCircle } from 'lucide-react';
import { motion } from 'framer-motion';

const LEARNING_PILLARS = [
  { id: 'career', title: 'Career Readiness', color: 'bg-blue-900', est: '~45 min/lesson' },
  { id: 'entrepreneur', title: 'Entrepreneurship', color: 'bg-yellow-500', est: '~60 min/lesson' },
  { id: 'english', title: 'Professional English', color: 'bg-slate-700', est: '~30 min/lesson' },
  { id: 'life', title: 'Life Skills', color: 'bg-blue-700', est: '~40 min/lesson' },
];

export default function MentorshipLearningSection({
  currentUser,
  setCurrentView,
  lessons = [],
  onSelectLesson,
  selectedPillar: controlledPillar,
  onSelectPillar,
  isScholar = true,
}) {
  const [localPillar, setLocalPillar] = useState('entrepreneur');
  const selectedPillar = controlledPillar || localPillar;
  const setSelectedPillar = onSelectPillar || setLocalPillar;

  const submissions = currentUser?.submissions || [];

  const pillarStats = LEARNING_PILLARS.map((p) => {
    const pillarLessons = lessons.filter((l) => l.pillar === p.id);
    const total = pillarLessons.length;
    const completed = submissions.filter(
      (s) => s.lesson?.pillar === p.id && (s.status === 'completed' || s.status === 'graded')
    ).length;
    const progress = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { ...p, total, completed, progress };
  });

  const activePillar = pillarStats.find((p) => p.id === selectedPillar) || pillarStats[0];
  const activeLessons = lessons.filter((l) => l.pillar === activePillar.id);

  // Sequential unlock logic for scholars:
  // - First lesson is always unlocked.
  // - Lesson index `i` is unlocked if lesson index `i-1` is completed or graded.
  const lessonsWithStatus = activeLessons.map((lesson, idx) => {
    if (!isScholar) {
      return { ...lesson, status: 'available', lockedBy: null };
    }

    const sub = submissions.find((s) => s.lessonId === lesson.id);
    let status = 'due';
    let lockedBy = null;

    if (sub) {
      status = sub.status;
    } else if (idx > 0) {
      const prevLesson = activeLessons[idx - 1];
      const prevSub = submissions.find((s) => s.lessonId === prevLesson.id);
      const prevCompleted = prevSub && (prevSub.status === 'completed' || prevSub.status === 'graded');
      if (!prevCompleted) {
        status = 'locked';
        lockedBy = prevLesson.title;
      }
    }

    return { ...lesson, status, lockedBy };
  });

  const handlePillarSelect = (pillarId) => {
    setSelectedPillar(pillarId);
    window.location.hash = `#/mentorship/${pillarId}`;
  };

  const handleLessonClick = (lesson) => {
    if (lesson.status === 'locked' || !onSelectLesson || !setCurrentView) return;
    onSelectLesson(lesson.id);
    setCurrentView('lesson');
    window.location.hash = '#/lesson';
  };

  const handleResume = () => {
    const firstOpen = lessonsWithStatus.find(
      (l) => l.status === 'due' || l.status === 'available' || l.status === 'completed' || l.status === 'graded'
    );
    if (firstOpen) {
      handleLessonClick(firstOpen);
    } else if (lessonsWithStatus.length > 0 && lessonsWithStatus[0].status !== 'locked') {
      handleLessonClick(lessonsWithStatus[0]);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
            Mentorship Learning Pillars &amp; Modules
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {isScholar
              ? 'Explore guided mentorship pillars, complete modules in sequence, and track your progress.'
              : 'Browse mentorship curriculum pillars and preview scholar learning modules.'}
          </p>
        </div>
        {isScholar && (
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
            {activePillar.completed} / {activePillar.total} Completed
          </span>
        )}
      </div>

      {/* Pillar Selector Pills */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {pillarStats.map((pillar) => {
          const isActive = pillar.id === activePillar.id;
          return (
            <button
              key={pillar.id}
              type="button"
              onClick={() => handlePillarSelect(pillar.id)}
              aria-pressed={isActive}
              className={`text-left rounded-2xl border p-4 transition-all ${
                isActive
                  ? 'border-blue-900 bg-blue-50/70 shadow-sm dark:border-yellow-400 dark:bg-slate-800/80'
                  : 'border-slate-200 bg-white hover:border-blue-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${pillar.color}`} />
                <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 tabular-nums">
                  {isScholar ? `${pillar.progress}%` : `${pillar.total} unit${pillar.total === 1 ? '' : 's'}`}
                </span>
              </div>
              <p className={`text-xs font-black truncate ${
                isActive ? 'text-blue-900 dark:text-yellow-400' : 'text-slate-800 dark:text-white'
              }`}>
                {pillar.title}
              </p>
              <p className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-1 tabular-nums">
                {isScholar ? `${pillar.completed} / ${pillar.total} modules` : pillar.est}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Active Pillar Summary Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 flex flex-col justify-between h-fit lg:sticky lg:top-24">
          <div>
            <div className="flex items-center justify-between mb-5">
              <span className="text-[9px] font-bold tracking-widest text-slate-400 dark:text-slate-500 uppercase">
                Active Pillar
              </span>
              <span className="text-[10px] font-bold px-2.5 py-1 bg-yellow-100 dark:bg-yellow-950/40 text-yellow-700 dark:text-yellow-400 rounded-full">
                {activePillar.est}
              </span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
              {activePillar.title}
            </h3>
            <p className="text-slate-500 dark:text-slate-400 font-medium text-xs leading-relaxed mb-6">
              Equip yourself with practical competencies under your mentorship journey. Complete all modules in this pillar to advance your certification.
            </p>

            {isScholar ? (
              <div className="space-y-3">
                <div className="flex justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  <span>Pillar Progress</span>
                  <span className="text-blue-900 dark:text-yellow-400 font-bold tabular-nums">
                    {activePillar.progress}%
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden border border-slate-100 dark:border-slate-800">
                  <div
                    className={`h-full rounded-full ${activePillar.color} transition-all duration-500`}
                    style={{ width: `${activePillar.progress}%` }}
                  />
                </div>
                <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tabular-nums">
                  {activePillar.completed} of {activePillar.total} lessons completed
                </p>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/40 border border-slate-100 dark:border-slate-800 p-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300">
                {activePillar.total} module{activePillar.total === 1 ? '' : 's'} available in this mentorship pillar.
              </div>
            )}
          </div>

          {lessonsWithStatus.length > 0 && (
            <button
              type="button"
              onClick={handleResume}
              className="mt-6 w-full py-3 bg-blue-900 hover:bg-blue-800 text-white rounded-xl font-bold text-xs uppercase tracking-widest shadow-sm transition-all inline-flex items-center justify-center gap-2"
            >
              <PlayCircle size={15} />
              <span>{isScholar ? 'Resume Learning' : 'Preview First Module'}</span>
            </button>
          )}
        </div>

        {/* Module Curriculum List */}
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-black text-slate-800 dark:text-white tracking-tight flex items-center gap-2">
              <BookOpen size={15} className="text-blue-900 dark:text-yellow-400" />
              <span>Module Curriculum</span>
            </h3>
            <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500">
              {lessonsWithStatus.length} module{lessonsWithStatus.length === 1 ? '' : 's'}
            </span>
          </div>

          {lessonsWithStatus.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400 dark:text-slate-500 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800">
              No modules available in this pillar yet.
            </div>
          ) : (
            lessonsWithStatus.map((mod, i) => (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                key={mod.id}
                role={mod.status === 'locked' ? undefined : 'button'}
                tabIndex={mod.status === 'locked' ? undefined : 0}
                onKeyDown={(e) => {
                  if (mod.status !== 'locked' && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    handleLessonClick(mod);
                  }
                }}
                className={`relative group/tooltip p-4 sm:p-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm transition-all flex items-center justify-between gap-4 group ${
                  mod.status === 'locked'
                    ? 'opacity-60 cursor-not-allowed'
                    : 'cursor-pointer hover:border-blue-300 dark:hover:border-slate-700 hover:shadow-md'
                }`}
                onClick={() => handleLessonClick(mod)}
              >
                {mod.status === 'locked' && (
                  <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 bg-slate-950 text-white text-[10px] font-bold rounded-xl opacity-0 group-hover/tooltip:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-30 shadow-xl border border-slate-800">
                    Unlock this module by completing &ldquo;{mod.lockedBy}&rdquo; first
                  </div>
                )}

                <div className="flex items-center space-x-3.5 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-xs shrink-0 ${
                      mod.status === 'completed' || mod.status === 'graded'
                        ? 'bg-green-50 dark:bg-green-950/40 text-green-600 dark:text-green-400'
                        : mod.status === 'due' || mod.status === 'available'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-400'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {mod.status === 'completed' || mod.status === 'graded' ? (
                      <CheckSquare size={16} />
                    ) : mod.status === 'locked' ? (
                      <Lock size={15} />
                    ) : (
                      i + 1
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="font-bold text-slate-800 dark:text-white text-sm group-hover:text-blue-900 dark:group-hover:text-yellow-400 transition-colors truncate">
                      {mod.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5 line-clamp-1">
                      {mod.duration} mins{mod.description ? ` • ${mod.description}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2.5 shrink-0">
                  <span
                    className={`px-2 py-1 rounded-lg text-[9px] font-bold uppercase tracking-wider ${
                      mod.status === 'graded'
                        ? 'bg-green-100 dark:bg-green-950/40 text-green-800 dark:text-green-400 border border-green-200 dark:border-green-800'
                        : mod.status === 'completed'
                        ? 'bg-green-50 dark:bg-green-950/40 text-green-700 dark:text-green-400 border border-green-200/50 dark:border-green-800/50'
                        : mod.status === 'due' || mod.status === 'available'
                        ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-800 dark:text-blue-300 border border-blue-200/50 dark:border-blue-800/50'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-slate-200/50 dark:border-slate-800'
                    }`}
                  >
                    {mod.status}
                  </span>
                  {mod.status !== 'locked' && <ChevronRight size={16} className="text-slate-400" />}
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
