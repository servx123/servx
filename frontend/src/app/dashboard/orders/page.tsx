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

// The order's journey, shown as a simple tracker on every card.
const STEPS = ['Received', 'Accepted', 'In kitchen', 'Ready', 'Served'];
const STEP_INDEX: Record<string, number> = { PENDING: 0, ACCEPTED: 1, PREPARING: 2, READY: 3, SERVED: 4 };

// The one thing the waiter does next for each order. The server checks again.
const NEXT_ACTION: Record<string, { to: string; label: string }> = {
  PENDING: { to: 'ACCEPTED', label: 'Accept order' },
  READY: { to: 'SERVED', label: 'Mark as served' },
};

// Changes a waiter can make, only when they open "More options".
const OTHER_ACTIONS: Record<string, { to: string; label: string }[]> = {
  PENDING: [
    { to: 'REJECTED', label: 'Reject order' },
    { to: 'CANCELLED', label: 'Cancel order' },
  ],
  ACCEPTED: [{ to: 'CANCELLED', label: 'Cancel order' }],
};

// Groups in the order the waiter should act on them.
const GROUPS = [
  { title: 'Serve now', hint: 'Food is ready at these tables.', statuses: ['READY'] },
  { title: 'Confirm new orders', hint: 'These orders are waiting for you to accept them.', statuses: ['PENDING'] },
  { title: 'In the kitchen', hint: 'Nothing to do. We will show it here when the food is ready.', statuses: ['ACCEPTED', 'PREPARING'] },
];

// Orders waiting longer than this are highlighted.
const LATE_MINUTES = 15;

export default function OrdersPage() {
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openMore, setOpenMore] = useState<string | null>(null);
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
    const timer = setInterval(load, 10000);
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearInterval(timer);
      clearInterval(clock);
    };
  }, [load]);

  async function setStatus(order: StaffOrder, to: string) {
    if (busyId) return; // prevent double taps
    if (to === 'CANCELLED' || to === 'REJECTED') {
      const ok = window.confirm('Are you sure? The kitchen will be told this order is stopped.');
      if (!ok) return;
    }
    setBusyId(order.id);
    try {
      await apiFetch(`/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: to }),
      });
      setOpenMore(null);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the order');
    } finally {
      setBusyId(null);
    }
  }

  function renderCard(o: StaffOrder) {
    const waited = now ? Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 60000)) : 0;
    const late = waited >= LATE_MINUTES && o.status !== 'READY';
    const busy = busyId === o.id;
    const current = STEP_INDEX[o.status] ?? 0;
    const next = NEXT_ACTION[o.status];
    const others = OTHER_ACTIONS[o.status] ?? [];

    return (
      <div key={o.id} className={`sv-light space-y-4 p-4 sm:p-5 ${late ? 'ring-2 ring-[#b23c59]' : ''}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="sv-heading-light truncate">Table {o.tableSession.table.name}</p>
            <p className="text-xs text-[#806a72]">
              {o.customer.name} · received{' '}
              {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>
          {now > 0 && (
            <span
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                late ? 'bg-[#b23c59] text-white' : 'bg-[#f0c5d0] text-[#8e2b44]'
              }`}
            >
              {waited} min{late ? ' · late' : ''}
            </span>
          )}
        </div>

        <ol className="flex items-center gap-1" aria-label="Order progress">
          {STEPS.map((label, i) => (
            <li key={label} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span
                className={`h-2 w-full rounded-full ${i <= current ? 'bg-[#8e2b44]' : 'bg-[#e7b9c5]'}`}
                aria-hidden
              />
              <span
                className={`truncate text-[10px] ${i === current ? 'font-semibold text-[#35131f]' : 'text-[#806a72]'}`}
              >
                {label}
              </span>
            </li>
          ))}
        </ol>

        <ul className="space-y-1 text-base text-[#35131f]">
          {o.items.map((i, idx) => (
            <li key={idx}>
              <span className="font-semibold">{i.quantity} ×</span> {i.name}
            </li>
          ))}
        </ul>
        {o.note && <p className="text-sm italic text-[#806a72]">Note: {o.note}</p>}

        {next ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => setStatus(o, next.to)}
            className="sv-btn min-h-[52px] w-full py-3 text-base disabled:opacity-60"
          >
            {busy ? 'Saving…' : next.label}
          </button>
        ) : (
          <p className="text-center text-sm text-[#806a72]">
            {o.status === 'SERVED' ? 'Served. Bill is handled at the counter.' : 'Waiting for the kitchen.'}
          </p>
        )}

        {others.length > 0 && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => setOpenMore(openMore === o.id ? null : o.id)}
              className="text-sm text-[#806a72] underline decoration-dotted"
            >
              {openMore === o.id ? 'Hide options' : 'More options'}
            </button>
            {openMore === o.id && (
              <div className="mt-2 grid grid-cols-2 gap-2">
                {others.map((a) => (
                  <button
                    key={a.to}
                    type="button"
                    disabled={busy}
                    onClick={() => setStatus(o, a.to)}
                    className="sv-btn-light min-h-11 rounded-xl py-2 text-sm disabled:opacity-60"
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  const visibleGroups = GROUPS.map((g) => ({ ...g, rows: orders.filter((o) => g.statuses.includes(o.status)) }));
  const hasOpen = orders.length > 0;

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">Orders</h1>
          <p className="sv-subtitle">Start with the top section. Each order shows the one thing to do next.</p>
        </div>
        <div className="flex gap-2">
          <Link href="/dashboard/orders/new" className="sv-btn min-h-11 px-5 py-2 text-sm">
            New order
          </Link>
          <Link
            href="/dashboard/orders/history"
            className="sv-btn-light flex min-h-11 items-center justify-center rounded-full px-4 py-2 text-sm"
          >
            History
          </Link>
        </div>
      </div>

      {error && <p className="sv-error">{error}</p>}

      {!hasOpen && (
        <div className="sv-light space-y-3 p-6 text-center">
          <p className="sv-heading-light">No open orders right now.</p>
          <p className="text-sm text-[#806a72]">When a guest orders, it appears here.</p>
          <Link href="/dashboard/orders/new" className="sv-btn inline-flex min-h-11 px-5 py-2 text-sm">
            Take an order
          </Link>
        </div>
      )}

      {visibleGroups
        .filter((g) => g.rows.length > 0)
        .map((g) => (
          <section key={g.title} className="space-y-3">
            <div>
              <h2 className="sv-heading-light">
                {g.title} <span className="text-sm font-normal text-[#806a72]">({g.rows.length})</span>
              </h2>
              <p className="text-sm text-[#806a72]">{g.hint}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">{g.rows.map(renderCard)}</div>
          </section>
        ))}
    </div>
  );
}
