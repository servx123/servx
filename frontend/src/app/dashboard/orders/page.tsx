'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStaffLive } from '@/lib/live';

type StaffOrder = {
  id: string;
  status: string;
  totalPaise: number;
  note: string | null;
  createdAt: string;
  customer: { name: string };
  tableSession: { table: { name: string } };
  items: { name: string; quantity: number }[];
};

// Mirrors the server rules. The server checks again, so this is only for showing buttons.
const NEXT: Record<string, string[]> = {
  PENDING: ['ACCEPTED', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY'],
  READY: ['SERVED'],
};

const ACTION_LABEL: Record<string, string> = {
  ACCEPTED: 'Accept',
  PREPARING: 'Start preparing',
  READY: 'Mark ready',
  SERVED: 'Mark served',
  REJECTED: 'Reject',
  CANCELLED: 'Cancel',
};

// Orders waiting longer than this are highlighted.
const LATE_MINUTES = 15;

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function OrdersPage() {
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(() => {
    apiFetch<StaffOrder[]>('/orders')
      .then((data) => {
        setOrders(data);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useStaffLive(load);

  useEffect(() => {
    load();
    setNow(Date.now());
    const timer = setInterval(load, 10000); // refresh every 10 seconds
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [load]);

  async function setStatus(id: string, status: string) {
    if (busyId) return; // prevent double taps
    setBusyId(id);
    try {
      await apiFetch(`/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the order');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="sv-title">Live orders</h1>
        <p className="sv-subtitle">Refreshes every 10 seconds. Only open orders are shown.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex">
          <Link href="/dashboard/orders/new" className="sv-btn min-h-11 py-2 text-sm">New order</Link>
          <Link href="/dashboard/orders/history" className="sv-btn-light flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm">
            Order history
          </Link>
        </div>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {orders.length === 0 && <p className="text-sm text-[#e7b9c5]">No open orders.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {orders.map((o) => {
          const waited = now ? Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 60000)) : 0;
          const late = waited >= LATE_MINUTES && o.status !== 'READY';
          const busy = busyId === o.id;
          return (
            <div
              key={o.id}
              className={`sv-light space-y-3 p-4 sm:p-5 ${late ? 'ring-2 ring-[#b23c59]' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="sv-heading-light truncate">{o.tableSession.table.name}</p>
                  <p className="text-xs text-[#806a72]">
                    {o.customer.name} ·{' '}
                    {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="rounded-full bg-[#f0c5d0] px-3 py-1 text-xs font-semibold text-[#8e2b44]">{o.status}</span>
                  {now > 0 && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        late ? 'bg-[#b23c59] text-white' : 'text-[#806a72]'
                      }`}
                    >
                      {waited} min{late ? ' · late' : ''}
                    </span>
                  )}
                </div>
              </div>

              <ul className="space-y-1 text-sm text-[#35131f]">
                {o.items.map((i, idx) => (
                  <li key={idx}>
                    <span className="font-semibold">{i.quantity} ×</span> {i.name}
                  </li>
                ))}
              </ul>
              {o.note && <p className="text-xs italic text-[#806a72]">Note: {o.note}</p>}
              <p className="text-sm font-semibold text-[#35131f]">Total {rupees(o.totalPaise)}</p>

              {(NEXT[o.status] ?? []).length > 0 && (
                <div className="grid grid-cols-2 gap-2">
                  {(NEXT[o.status] ?? []).map((s) => (
                    <button
                      key={s}
                      type="button"
                      disabled={busy}
                      onClick={() => setStatus(o.id, s)}
                      className="sv-btn min-h-11 py-2 text-sm disabled:opacity-60"
                    >
                      {busy ? 'Saving…' : ACTION_LABEL[s] ?? 'Update'}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
