import React, { useEffect, useState } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const DISMISS_KEY = 'q25_pwa_install_dismissed';

function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari(): boolean {
  const ua = window.navigator.userAgent;
  return /iphone|ipad|ipod/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
}

/**
 * Registers the service worker (vite-plugin-pwa, registerType: 'prompt') and
 * shows a small install / update prompt. Rendered once at the App root so it
 * is visible from the sign-in screen through the workspace.
 */
export const PwaInstallPrompt: React.FC = () => {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onOfflineReady() {
      // App shell is precached; nothing to surface to the user.
    },
  });
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const [standalone] = useState(isStandalone);
  const [ios] = useState(isIosSafari);

  useEffect(() => {
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      try {
        localStorage.removeItem(DISMISS_KEY);
      } catch {
        // ignore storage access issues
      }
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const dismissInstall = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore storage access issues
    }
  };

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    setDeferredPrompt(null);
    if (choice.outcome !== 'accepted') dismissInstall();
  };

  if (needRefresh && !updateDismissed) {
    return (
      <div
        role="status"
        className="no-print fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:max-w-sm z-50 bg-white dark:bg-[#141416] border border-[#C9A227]/60 shadow-[0_16px_40px_rgba(0,0,0,0.18)] p-4 flex items-start gap-3"
      >
        <img src="/icons/icon-192.png" alt="" className="w-10 h-10 shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">New version available</p>
          <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-0.5 leading-relaxed">
            Reload to use the latest Q25 Construx Letter.
          </p>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => void updateServiceWorker(true)}
              className="min-h-[40px] px-3.5 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload now</span>
            </button>
            <button
              type="button"
              onClick={() => setUpdateDismissed(true)}
              className="min-h-[40px] px-3 text-xs font-medium underline text-[#6B655E] dark:text-[#9E978E] cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (standalone || dismissed) return null;

  if (!deferredPrompt && !ios) return null;

  return (
    <div
      role="status"
      className="no-print fixed bottom-4 inset-x-4 sm:left-auto sm:right-4 sm:max-w-sm z-50 bg-white dark:bg-[#141416] border border-[#C9A227]/60 shadow-[0_16px_40px_rgba(0,0,0,0.18)] p-4 flex items-start gap-3"
    >
      <img src="/icons/icon-192.png" alt="" className="w-10 h-10 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Install Q25 Construx Letter</p>
        <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-0.5 leading-relaxed">
          {ios && !deferredPrompt
            ? 'Tap Share, then “Add to Home Screen” to install this app.'
            : 'Add it to your home screen for full-screen, offline-ready access.'}
        </p>
        {deferredPrompt && (
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              onClick={() => void handleInstall()}
              className="min-h-[40px] px-3.5 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install app</span>
            </button>
            <button
              type="button"
              onClick={dismissInstall}
              className="min-h-[40px] px-3 text-xs font-medium underline text-[#6B655E] dark:text-[#9E978E] cursor-pointer"
            >
              Not now
            </button>
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={dismissInstall}
        aria-label="Dismiss install prompt"
        className="shrink-0 p-1 text-[#6B655E] dark:text-[#9E978E] hover:text-[#181615] dark:hover:text-[#F4F1EA] cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
