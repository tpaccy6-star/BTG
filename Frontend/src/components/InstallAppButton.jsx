import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { usePwaInstall } from '../hooks/usePwaInstall';

export default function InstallAppButton({ compact = false, isDarkMode = false, className = '' }) {
  const { canInstall, canInstallNative, canInstallIos, promptInstall } = usePwaInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  if (!canInstall) return null;

  const handleClick = async () => {
    if (canInstallNative) {
      setInstalling(true);
      try {
        await promptInstall();
      } finally {
        setInstalling(false);
      }
    } else if (canInstallIos) {
      setShowIosGuide(true);
    }
  };

  const iosModal = (
    <div className={isDarkMode ? 'dark' : ''}>
      <AnimatePresence>
        {showIosGuide && (
          <div className="fixed inset-0 z-[95] flex items-end sm:items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowIosGuide(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              aria-hidden="true"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Install Rise Her on iPhone or iPad"
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full max-w-sm rounded-2xl border border-slate-200 dark:border-[#2c405b] bg-white dark:bg-[#142033] p-5 text-slate-900 dark:text-white shadow-2xl space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src="/pwa-192x192.png"
                    alt="Rise Her"
                    className="h-11 w-11 rounded-2xl shadow-sm shrink-0"
                  />
                  <div>
                    <h3 className="text-sm font-black">Install Rise Her App</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Add to your iPhone or iPad Home Screen
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIosGuide(false)}
                  aria-label="Close install instructions"
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-[#1e2f47] hover:text-slate-700 dark:hover:text-white transition"
                >
                  <X size={16} />
                </button>
              </div>

              <ol className="space-y-3 text-xs">
                <li className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-[#18263a] p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1a365f]/10 dark:bg-[#fdc306]/15 text-[#1a365f] dark:text-[#fdc306]">
                    <Share size={14} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white">1. Tap the Share button</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Look for the Share icon at the bottom (or top) toolbar in Safari.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 rounded-xl bg-slate-50 dark:bg-[#18263a] p-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1a365f]/10 dark:bg-[#fdc306]/15 text-[#1a365f] dark:text-[#fdc306]">
                    <PlusSquare size={14} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white">2. Tap “Add to Home Screen”</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Scroll down in the Share menu, tap Add to Home Screen, then tap Add.
                    </p>
                  </div>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="w-full rounded-xl bg-[#1a365f] hover:bg-[#13294a] dark:bg-[#fdc306] dark:hover:bg-yellow-300 py-2.5 text-xs font-extrabold text-white dark:text-[#111a28] transition"
              >
                Got it
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        disabled={installing}
        title="Install Rise Her App"
        aria-label="Install Rise Her App"
        className={`inline-flex items-center gap-1.5 rounded-xl border border-blue-200/80 dark:border-[#fdc306]/35 bg-blue-50/90 dark:bg-[#fdc306]/15 hover:bg-blue-100 dark:hover:bg-[#fdc306]/25 px-2.5 sm:px-3 py-1.5 text-[11px] font-extrabold text-[#1a365f] dark:text-[#fdc306] transition shrink-0 disabled:opacity-60 ${className}`}
      >
        {canInstallIos ? <Smartphone size={14} /> : <Download size={14} />}
        <span className={compact ? 'hidden sm:inline' : ''}>
          {installing ? 'Installing…' : 'Install App'}
        </span>
      </button>

      {typeof document !== 'undefined' ? createPortal(iosModal, document.body) : null}
    </>
  );
}
