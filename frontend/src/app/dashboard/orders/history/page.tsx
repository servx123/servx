'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { downloadCsv } from '@/lib/download';

type TableOption = { id: string; name: string };
type Row = {
  id: string;
  createdAt: string;
  status: string;
  tableName: string;
  guestName: string;
  placedByName: string;
  totalPaise: number;
  note: string | null;
  items: { name: string; quantity: number }[];
};

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

function query(tableId: string, from: string, to: string) {
  const p = new URLSearchParams();
  if (tableId) p.set('tableId', tableId);
  if (from) p.set('from', from);
  if (to) p.set('to', to);
  const q = p.toString();
  return q ? `?${q}` : '';
}

export default function OrderHistoryPage() {
  const [tables, setTables] = useState<TableOption[]>([]);
  const [tableId, setTableId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<TableOption[]>('/tables').then(setTables).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    apiFetch<Row[]>(`/orders/history${query(tableId, from, to)}`)
      .then(setRows)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [tableId, from, to]);

  async function download() {
    setError('');
    try {
      await downloadCsv(`/orders/history/export${query(tableId, from, to)}`, 'order-history.csv');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">Order history</h1>
          <p className="sv-subtitle">Filter by table or date, then download the list as CSV.</p>
        </div>
        <Link href="/dashboard/orders" className="sv-btn-light rounded-full px-4 py-2 text-xs">
          Live orders
        </Link>
      </div>

      {error && <p className="sv-error">{error}</p>}

      <div className="sv-light grid gap-3 p-5 md:grid-cols-4">
        <select value={tableId} onChange={(e) => setTableId(e.target.value)} className="sv-input-light">
          <option value="">All tables</option>
          {tables.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="sv-input-light" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="sv-input-light" />
        <button onClick={download} disabled={rows.length === 0} className="sv-btn w-full">
          Download CSV
        </button>
      </div>

      {loading && <p className="text-sm text-[#e7b9c5]">Loading…</p>}
      {!loading && rows.length === 0 && <p className="text-sm text-[#e7b9c5]">No orders for these filters.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {rows.map((r) => (
          <div key={r.id} className="sv-light space-y-2 p-5">
            <div className="flex items-center justify-between">
              <p className="sv-heading-light">{r.tableName}</p>
              <span className="rounded-full bg-[#f0c5d0] px-3 py-1 text-xs font-semibold text-[#8e2b44]">{r.status}</span>
            </div>
            <p className="sv-desc-light">
              {r.guestName} · {new Date(r.createdAt).toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-[#806a72]">Placed by {r.placedByName}</p>
            <ul className="space-y-1 text-sm text-[#35131f]">
              {r.items.map((i, idx) => (
                <li key={idx}>
                  {i.quantity} × {i.name}
                </li>
              ))}
            </ul>
            {r.note && <p className="text-xs italic text-[#806a72]">Note: {r.note}</p>}
            <p className="text-sm font-semibold text-[#35131f]">Total {rupees(r.totalPaise)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
