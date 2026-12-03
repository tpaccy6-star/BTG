import React, { useState, useEffect } from 'react';
import { FileText, Download, Edit, Save, CheckCircle2, Clock } from 'lucide-react';
import { motion } from 'framer-motion';

export default function MentorshipTasksSection({
  currentUser,
  userRole,
  lessons = [],
  onUpdateUser,
  activeTaskTab: controlledTab,
  onSelectTaskTab,
  setCurrentView,
  onSelectLesson,
}) {
  const [localTaskTab, setLocalTaskTab] = useState('due');
  const activeTaskTab = controlledTab || localTaskTab;
  const setActiveTaskTab = onSelectTaskTab || setLocalTaskTab;
  const [submissionsList, setSubmissionsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gradingScore, setGradingScore] = useState('');
  const [gradingFeedback, setGradingFeedback] = useState('');
  const [activeGradingId, setActiveGradingId] = useState(null);
  const [actionMessage, setActionMessage] = useState('');

  const isScholar = userRole === 'scholar' || userRole === 'beneficiary';

  useEffect(() => {
    fetchSubmissions();
  }, [userRole]);

  const fetchSubmissions = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch('/api/submissions', {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (response.ok) {
        const data = await response.json();
        setSubmissionsList(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleGradeSubmit = async (submissionId) => {
    if (!gradingScore) {
      setActionMessage('Score is required.');
      return;
    }

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/submissions/${submissionId}/grade`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          score: parseInt(gradingScore, 10),
          feedback: gradingFeedback,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to submit grade.');
      }

      setActionMessage('Grading logged successfully!');
      setActiveGradingId(null);
      setGradingScore('');
      setGradingFeedback('');
      fetchSubmissions();

      if (onUpdateUser) {
        onUpdateUser();
      }
    } catch (err) {
      setActionMessage(`Grading error: ${err.message}`);
    }
  };

  const scholarTasks = (lessons || []).map((lesson) => {
    const sub = submissionsList.find((s) => s.lessonId === lesson.id);
    return {
      id: lesson.id,
      title: lesson.title,
      pillar: lesson.pillar,
      type: 'assignment',
      status: sub ? sub.status : 'due',
      submittedAt: sub ? new Date(sub.submittedAt).toLocaleDateString() : null,
      marks: sub && sub.score !== null ? `${sub.score}/100` : null,
      feedback: sub ? sub.feedback : null,
      fileUrl: sub ? sub.fileUrl : null,
      due: 'End of Cohort',
    };
  });

  const dueTasks = scholarTasks.filter((t) => t.status === 'due');
  const completedTasks = scholarTasks.filter((t) => t.status === 'completed' || t.status === 'graded');

  const handleSwitchTaskTab = (tab) => {
    setActiveTaskTab(tab);
    window.location.hash = `#/mentorship/tasks/${tab}`;
  };

  if (isScholar) {
    const visibleTasks = activeTaskTab === 'due' ? dueTasks : completedTasks;

    return (
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Mentorship Tasks &amp; Submissions
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Submit module assignments, complete assessments, and review mentor feedback.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => handleSwitchTaskTab('due')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeTaskTab === 'due'
                  ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                  : 'text-slate-600 hover:text-blue-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Clock size={13} />
              <span>Due ({dueTasks.length})</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTaskTab('completed')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                activeTaskTab === 'completed'
                  ? 'bg-blue-900 text-white dark:bg-yellow-400 dark:text-slate-950'
                  : 'text-slate-600 hover:text-blue-900 dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <CheckCircle2 size={13} />
              <span>Completed ({completedTasks.length})</span>
            </button>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-400 dark:border-slate-800 dark:bg-slate-900">
            Loading tasks...
          </div>
        ) : visibleTasks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
            <CheckCircle2 size={24} className="mx-auto text-blue-900 dark:text-yellow-400" />
            <p className="mt-2 font-bold text-sm text-slate-900 dark:text-white">
              {activeTaskTab === 'due' ? 'All caught up! No due tasks.' : 'No completed tasks yet.'}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {activeTaskTab === 'due'
                ? 'You have completed all assigned module tasks.'
                : 'Open a learning module to submit your first assignment.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleTasks.map((task) => (
              <motion.div
                key={task.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 hover:shadow-md transition-all group"
              >
                <div className="flex items-start md:items-center space-x-4 min-w-0">
                  <div className="p-3 rounded-xl flex items-center justify-center shrink-0 bg-blue-50 dark:bg-slate-800 text-blue-900 dark:text-yellow-400">
                    <FileText size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center space-x-2 mb-1">
                      <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                        {task.pillar}
                      </span>
                      <span className="text-slate-300 dark:text-slate-700 text-xs">•</span>
                      <span className="text-[11px] font-bold text-blue-900 dark:text-yellow-400 capitalize">
                        {task.type}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white group-hover:text-blue-900 dark:group-hover:text-yellow-400 transition-colors truncate">
                      {task.title}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 md:pt-0 md:border-t-0 shrink-0">
                  {task.status === 'due' ? (
                    <>
                      <div className="sm:text-right sm:mr-2">
                        <p className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                          Deadline
                        </p>
                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 mt-0.5">{task.due}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSelectLesson && setCurrentView) {
                            onSelectLesson(task.id);
                            setCurrentView('lesson');
                            window.location.hash = '#/lesson';
                          } else {
                            window.location.hash = `#/mentorship/${task.pillar || ''}`;
                          }
                        }}
                        className="px-4 py-2.5 bg-blue-900 hover:bg-blue-800 dark:bg-slate-800 dark:hover:bg-slate-700 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all"
                      >
                        Open Workspace
                      </button>
                    </>
                  ) : (
                    <>
                      {task.status === 'graded' && (
                        <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl max-w-sm border border-slate-100 dark:border-slate-800 flex flex-col">
                          <div className="flex justify-between items-baseline mb-1.5 gap-3">
                            <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">
                              Grade
                            </span>
                            <span className="text-xs font-black text-emerald-600 dark:text-emerald-400 bg-green-50 dark:bg-emerald-950/20 px-2 py-0.5 rounded-lg border border-green-200/40 dark:border-green-900/30">
                              {task.marks}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-relaxed">
                            <span className="font-bold text-slate-900 dark:text-white">Mentor Feedback:</span> &ldquo;{task.feedback}&rdquo;
                          </p>
                        </div>
                      )}
                      <div className="flex flex-col sm:text-right sm:items-end">
                        <span
                          className={`px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest border w-fit ${
                            task.status === 'graded'
                              ? 'bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 border-emerald-200/50 dark:border-emerald-900/30'
                              : 'bg-blue-50 dark:bg-blue-950/20 text-blue-800 dark:text-blue-400 border-blue-200/50 dark:border-blue-900/30'
                          }`}
                        >
                          {task.status}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold mt-1 uppercase tracking-wide">
                          Submitted {task.submittedAt}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // Mentor / Teacher / Admin Grading Board
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
          Task Submissions &amp; Grading Panel
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Review scholar task submissions, assign scores, and provide mentorship feedback.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 p-4 sm:p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        {actionMessage && (
          <div className="mb-5 bg-blue-50 dark:bg-blue-950/30 text-blue-900 dark:text-blue-300 border border-blue-100 dark:border-blue-900/50 p-3.5 rounded-xl text-xs font-bold text-center">
            {actionMessage}
          </div>
        )}

        {loading ? (
          <div className="p-8 text-center text-slate-400 dark:text-slate-500 font-medium text-sm">
            Loading submissions...
          </div>
        ) : submissionsList.length === 0 ? (
          <div className="p-8 text-center text-slate-400 dark:text-slate-500 font-medium text-sm">
            No scholar submissions to grade.
          </div>
        ) : (
          <div className="overflow-x-auto w-full -mx-4 sm:mx-0">
            <table className="w-full text-left min-w-[700px] sm:min-w-full">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950 text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                  <th className="px-4 sm:px-6 py-3.5">Scholar</th>
                  <th className="px-4 sm:px-6 py-3.5">Module Task</th>
                  <th className="px-4 sm:px-6 py-3.5">Submitted At</th>
                  <th className="px-4 sm:px-6 py-3.5">Status / Score</th>
                  <th className="px-4 sm:px-6 py-3.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {submissionsList.map((sub) => (
                  <tr key={sub.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/20 transition-all">
                    <td className="px-4 sm:px-6 py-4 font-black text-slate-900 dark:text-white">
                      <p className="text-xs sm:text-sm">{sub.scholar?.name || 'Active Scholar'}</p>
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-300">
                      {sub.lesson?.title}
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-[10px] sm:text-xs text-slate-500 dark:text-slate-400 font-semibold">
                      {new Date(sub.submittedAt).toLocaleDateString()}
                    </td>
                    <td className="px-4 sm:px-6 py-4">
                      {sub.status === 'graded' ? (
                        <span className="text-[10px] sm:text-xs font-black text-emerald-600 dark:text-emerald-400 bg-green-50 dark:bg-emerald-950/20 px-2.5 py-1 rounded-lg border border-green-200 dark:border-green-900/30">
                          Graded: {sub.score}/100
                        </span>
                      ) : (
                        <span className="text-[10px] font-black text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/20 px-2.5 py-1 rounded-lg border border-orange-200 dark:border-orange-900/30 uppercase tracking-wider">
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-4 sm:px-6 py-4 text-right">
                      {activeGradingId === sub.id ? (
                        <div className="p-4 bg-slate-50 dark:bg-slate-950 rounded-2xl border border-slate-200 dark:border-slate-800 text-left space-y-4 max-w-sm ml-auto">
                          {sub.fileUrl && (
                            <div className="p-3 bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 rounded-xl space-y-2">
                              <span className="text-[9px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block">
                                Submitted Homework File
                              </span>
                              <div className="flex flex-col space-y-2">
                                <a
                                  href={sub.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-xs font-bold text-blue-900 dark:text-yellow-400 hover:underline flex items-center justify-between"
                                >
                                  <span className="flex items-center">
                                    <FileText size={14} className="mr-1.5 shrink-0 text-slate-400" />
                                    <span className="truncate max-w-[150px]">
                                      {sub.fileUrl.split('/').pop() || 'Open Attachment'}
                                    </span>
                                  </span>
                                  <span className="text-[9px] uppercase tracking-wider font-bold bg-blue-50 dark:bg-yellow-400/10 px-1.5 py-0.5 rounded text-blue-900 dark:text-yellow-400">
                                    Open
                                  </span>
                                </a>
                                {/\.(jpg|jpeg|png|gif|webp)$/i.test(sub.fileUrl) && (
                                  <div className="w-full h-24 overflow-hidden rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
                                    <img
                                      src={sub.fileUrl}
                                      alt="Homework thumbnail"
                                      className="h-full object-cover w-full opacity-90 hover:opacity-100 transition-opacity"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          )}
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">
                              Score (0-100)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              value={gradingScore}
                              onChange={(e) => setGradingScore(e.target.value)}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-blue-900 dark:focus:border-yellow-400"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest block mb-1">
                              Feedback
                            </label>
                            <textarea
                              value={gradingFeedback}
                              onChange={(e) => setGradingFeedback(e.target.value)}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-blue-900 dark:focus:border-yellow-400"
                              rows="3"
                            />
                          </div>
                          <div className="flex space-x-2 justify-end">
                            <button
                              type="button"
                              onClick={() => setActiveGradingId(null)}
                              className="px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 rounded-lg font-bold text-[10px] uppercase"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleGradeSubmit(sub.id)}
                              className="px-3 py-1.5 bg-blue-900 dark:bg-slate-800 hover:bg-blue-800 dark:hover:bg-slate-700 text-white rounded-lg font-bold text-[10px] uppercase flex items-center"
                            >
                              <Save size={12} className="mr-1" /> Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="inline-flex space-x-2">
                          {sub.fileUrl && (
                            <a
                              href={sub.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="px-2.5 sm:px-3 py-1.5 sm:py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-[10px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider transition-all flex items-center"
                            >
                              <Download size={12} className="mr-1" /> Homework
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setActiveGradingId(sub.id);
                              setGradingScore(sub.score || '');
                              setGradingFeedback(sub.feedback || '');
                            }}
                            className="px-2.5 sm:px-3 py-1.5 sm:py-2 bg-blue-900 hover:bg-blue-800 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg text-[10px] font-black text-white uppercase tracking-wider transition-all flex items-center"
                          >
                            <Edit size={12} className="mr-1" /> Grade
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
