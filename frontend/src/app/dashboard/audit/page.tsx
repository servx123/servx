'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Row = {
  id: string;
  createdAt: string;
  action: string;
  target: string | null;
  actorName: string;
  detail: Record<string, unknown> | null;
};

const LABEL: Record<string, string> = {
  ORDER_PLACED: 'Order placed',
  ORDER_STATUS_CHANGED: 'Order status changed',
  BILL_PAID: 'Bill marked settled',
  QR_GENERATED: 'QR generated',
  QR_ROTATED: 'QR rotated',
  TABLE_DELETED: 'Table deleted',
  TABLE_ARCHIVED: 'Table archived',
  BILLING_SETTINGS_SAVED: 'Billing setup saved',
};

function details(r: Row): string {
  const d = r.detail ?? {};
  if (r.action === 'ORDER_STATUS_CHANGED') return `${String(d.from)} → ${String(d.to)}`;
  if (r.action === 'BILL_PAID') {
    const method = typeof d.method === 'string' && d.method ? ` (${d.method})` : '';
    return `Settled${method}, paid outside ServX`;
  }
  if (r.action === 'ORDER_PLACED') return `${String(d.items)} item line(s)`;
  return '';
}

export default function AuditPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    const load = () =>
      apiFetch<Row[]>('/orders/audit?limit=200')
        .then((data) => {
          setRows(data);
          setError('');
        })
        .catch((e: Error) => setError(e.message));
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="sv-title">Audit log</h1>
        <p className="sv-subtitle">Who did what, newest first. Refreshes every 30 seconds.</p>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {rows.length === 0 && !error && <p className="text-sm text-[#e7b9c5]">Nothing recorded yet.</p>}

      <div className="sv-light divide-y divide-[#e7b9c5] p-2">
        {rows.map((r) => (
          <div key={r.id} className="flex flex-col gap-1 px-3 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-2 sm:px-4">
            <div>
              <p className="font-semibold text-[#35131f]">
                {LABEL[r.action] ?? r.action}
                {r.target ? ` · ${r.target}` : ''}
              </p>
              <p className="text-xs text-[#806a72]">
                {r.actorName}
                {details(r) ? ` · ${details(r)}` : ''}
              </p>
            </div>
            <p className="text-xs text-[#806a72] sm:text-right">{new Date(r.createdAt).toLocaleString('en-IN')}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
