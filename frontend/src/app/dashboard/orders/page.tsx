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

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function OrdersPage() {
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [error, setError] = useState('');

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
    const timer = setInterval(load, 10000); // refresh every 10 seconds
    return () => clearInterval(timer);
  }, [load]);

  async function setStatus(id: string, status: string) {
    try {
      await apiFetch(`/orders/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the order');
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="sv-title">Live orders</h1>
        <p className="sv-subtitle">Refreshes every 10 seconds. Only open orders are shown.</p>
        <div className="mt-3 flex gap-2">
          <Link href="/dashboard/orders/new" className="sv-btn py-2 text-xs">New order</Link>
          <Link href="/dashboard/orders/history" className="sv-btn-light rounded-full px-4 py-2 text-xs">Order history</Link>
        </div>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {orders.length === 0 && <p className="text-sm text-[#e7b9c5]">No open orders.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {orders.map((o) => (
          <div key={o.id} className="sv-light space-y-3 p-5">
            <div className="flex items-center justify-between">
              <p className="sv-heading-light">{o.tableSession.table.name}</p>
              <span className="rounded-full bg-[#f0c5d0] px-3 py-1 text-xs font-semibold text-[#8e2b44]">{o.status}</span>
            </div>
            <p className="sv-desc-light">
              {o.customer.name} ·{' '}
              {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
            <ul className="space-y-1 text-sm text-[#35131f]">
              {o.items.map((i, idx) => (
                <li key={idx}>
                  {i.quantity} × {i.name}
                </li>
              ))}
            </ul>
            {o.note && <p className="text-xs italic text-[#806a72]">Note: {o.note}</p>}
            <p className="text-sm font-semibold text-[#35131f]">Total {rupees(o.totalPaise)}</p>
            <div className="flex flex-wrap gap-2">
              {(NEXT[o.status] ?? []).map((s) => (
                <button key={s} onClick={() => setStatus(o.id, s)} className="sv-btn py-1.5 text-xs">
                  {ACTION_LABEL[s] ?? 'Update'}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
