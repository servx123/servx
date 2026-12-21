'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BrandLoader } from '@/components/BrandLoader';

const SCAN_KEY = 'servx_scan_token';

// Entry point for the installed ServX app. Opens the table the guest last scanned.
export default function AppEntry() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => null);
    }
    const token = localStorage.getItem(SCAN_KEY);
    if (token) {
      router.replace(`/t/${encodeURIComponent(token)}`);
      return;
    }
    setReady(true);
  }, [router]);

  if (!ready) return <BrandLoader />;

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[#4b0f1e] px-6 text-center text-white">
      <p className="text-2xl font-extrabold tracking-tight">
        Serv<span className="text-[#e07a94]">X</span>
      </p>
      <p className="max-w-xs text-sm text-[#f7d6dc]">
        Scan the QR code on your table to start ordering, calling your waiter or paying your bill.
      </p>
    </main>
  );
}
