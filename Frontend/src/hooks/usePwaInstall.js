import { useEffect, useState } from 'react';

// Capture beforeinstallprompt at module load so we never miss it before components mount
let deferredInstallPrompt = null;
const listeners = new Set();

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    notifyListeners();
  });
}

function detectStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.matchMedia?.('(display-mode: window-controls-overlay)')?.matches ||
    window.navigator?.standalone === true
  );
}

function detectIosSafari() {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(ua);
  return isIos && isSafari;
}

export function usePwaInstall() {
  const [hasPrompt, setHasPrompt] = useState(() => Boolean(deferredInstallPrompt));
  const [isInstalled, setIsInstalled] = useState(() => detectStandalone());
  const [isIosSafari] = useState(() => detectIosSafari());

  useEffect(() => {
    const sync = () => {
      setHasPrompt(Boolean(deferredInstallPrompt));
      setIsInstalled(detectStandalone());
    };
    listeners.add(sync);

    const mq = window.matchMedia?.('(display-mode: standalone)');
    const onDisplayChange = () => setIsInstalled(detectStandalone());
    mq?.addEventListener?.('change', onDisplayChange);

    sync();
    return () => {
      listeners.delete(sync);
      mq?.removeEventListener?.('change', onDisplayChange);
    };
  }, []);

  const promptInstall = async () => {
    if (!deferredInstallPrompt) return { outcome: 'unavailable' };
    try {
      await deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice;
      if (choice?.outcome === 'accepted') {
        deferredInstallPrompt = null;
        notifyListeners();
      }
      return choice || { outcome: 'dismissed' };
    } catch {
      return { outcome: 'error' };
    }
  };

  return {
    canInstallNative: !isInstalled && hasPrompt,
    canInstallIos: !isInstalled && !hasPrompt && isIosSafari,
    canInstall: !isInstalled && (hasPrompt || isIosSafari),
    isInstalled,
    promptInstall
  };
}
