'use client';

import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

const DISMISS_KEY = 'servx_owner_install_dismissed';

// Registers the app service worker and offers to install ServX for owners and staff.
export function OwnerInstallCard() {
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHint, setIosHint] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => null);
    }
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(DISMISS_KEY)) return;

    if (/iPad|iPhone|iPod/.test(navigator.userAgent)) {
      setIosHint(true);
      setShow(true);
    }

    function onPrompt(e: Event) {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
      setShow(true);
    }
    function onInstalled() {
      localStorage.setItem(DISMISS_KEY, '1');
      setShow(false);
    }
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (!show) return null;

  function dismiss() {
    localStorage.setItem(DISMISS_KEY, '1');
    setShow(false);
  }

  async function install() {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') setShow(false);
    setInstallEvent(null);
  }

  return (
    <div className="mb-4 flex items-center gap-3 rounded-2xl border border-[#8e2b44] bg-[#35101d] p-4 text-white">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">Install ServX on this device</p>
        <p className="text-xs text-[#f7d6dc]">
          {iosHint ? (
            <>
              Tap <Share className="mx-0.5 inline h-3.5 w-3.5" aria-hidden /> Share, then &quot;Add to Home Screen&quot;.
            </>
          ) : (
            'Open your dashboard like an app from your home screen or app drawer.'
          )}
        </p>
      </div>
      {!iosHint && installEvent && (
        <button
          type="button"
          onClick={install}
          className="flex min-h-10 items-center gap-2 rounded-xl bg-[#e07a94] px-3 text-sm font-semibold text-[#280a14]"
        >
          <Download className="h-4 w-4" /> Install
        </button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[#e7b9c5] hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
