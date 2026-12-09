'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GuestHomeLink } from '@/app/_components/GuestHomeLink';
import { apiFetch } from '@/lib/api';
import { downloadCsv } from '@/lib/download';
import { loadGuest } from '@/lib/guest';

type Row = {
  id: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  tableName: string;
  items: { name: string; quantity: number }[];
};

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function MyOrdersPage() {
  const [token, setToken] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code first.');
      setLoading(false);
      return;
    }
    setToken(guest.token);
    apiFetch<Row[]>('/guest/orders/history', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setRows)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  async function download() {
    if (!token) return;
    setError('');
    try {
      await downloadCsv('/guest/orders/history/export', 'my-orders.csv', token);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      <div className="flex items-center justify-between">
        <GuestHomeLink />
        <Link href="/menu" className="text-sm text-[#e07a94] underline">
          Menu
        </Link>
      </div>

      <h1 className="sv-title">My orders</h1>

      {error && <p className="sv-error">{error}</p>}
      {loading && <p className="text-sm text-[#e7b9c5]">Loading…</p>}
      {!loading && !error && rows.length === 0 && <p className="text-sm text-[#e7b9c5]">No orders yet.</p>}

      {rows.length > 0 && (
        <button onClick={download} className="sv-btn w-full">
          Download my orders (CSV)
        </button>
      )}

      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.id} className="sv-light space-y-2 p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[#35131f]">{r.tableName}</p>
              <span className="rounded-full bg-[#f0c5d0] px-3 py-1 text-xs font-semibold text-[#8e2b44]">{r.status}</span>
            </div>
            <p className="text-xs text-[#806a72]">{new Date(r.createdAt).toLocaleString('en-IN')}</p>
            <ul className="space-y-1 text-sm text-[#35131f]">
              {r.items.map((i, idx) => (
                <li key={idx}>
                  {i.quantity} × {i.name}
                </li>
              ))}
            </ul>
            <p className="text-sm font-semibold text-[#8e2b44]">{rupees(r.totalPaise)}</p>
          </div>
        ))}
      </div>
    </main>
  );
}
