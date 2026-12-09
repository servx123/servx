'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

// "Home" takes the guest back to their table page, using the QR token saved when they scanned.
export function GuestHomeLink() {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    try {
      const token = localStorage.getItem('servx_scan_token');
      setHref(token ? `/t/${token}` : null);
    } catch {
      setHref(null);
    }
  }, []);

  if (!href) return null;
  return (
    <Link href={href} className="text-sm text-[#e07a94] underline">
      Home
    </Link>
  );
}
