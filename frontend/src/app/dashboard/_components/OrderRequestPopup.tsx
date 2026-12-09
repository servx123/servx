'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStaffLive } from '@/lib/live';

type Row = {
  id: string;
  type: string;
  status: string;
  cart: { name: string; quantity: number }[] | null;
  tableSession: { table: { id: string; name: string }; customer: { name: string } | null };
};

// Pops up when a guest sends a new order request. Requests already open when the page loads do not pop up;
// they stay listed on Waiter Assistance.
export function OrderRequestPopup() {
  const seen = useRef<Set<string> | null>(null);
  const [incoming, setIncoming] = useState<Row | null>(null);
  const checkRef = useRef<() => void>(() => {});
  useStaffLive(() => checkRef.current());

  useEffect(() => {
    let alive = true;
    const check = () =>
      apiFetch<Row[]>('/assist')
        .then((rows) => {
          const open = rows.filter((r) => r.type === 'ORDER_REQUEST' && r.status === 'OPEN');
          if (seen.current === null) {
            seen.current = new Set(open.map((r) => r.id));
            return;
          }
          const fresh = open.find((r) => !seen.current?.has(r.id));
          open.forEach((r) => seen.current?.add(r.id));
          if (alive && fresh) setIncoming(fresh);
        })
        .catch(() => {});
    checkRef.current = check;
    check();
    const timer = setInterval(check, 10000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (!incoming) return null;

  return (
    <div className="fixed right-6 top-6 z-50 w-80 space-y-3 rounded-2xl bg-[#fbe4ea] p-5 shadow-2xl">
      <p className="text-xs uppercase tracking-widest text-[#8e2b44]">New order request</p>
      <p className="sv-heading-light">
        {incoming.tableSession.table.name}
        {incoming.tableSession.customer ? ` · ${incoming.tableSession.customer.name}` : ''}
      </p>
      <ul className="space-y-1 text-sm text-[#35131f]">
        {(incoming.cart ?? []).map((l, i) => (
          <li key={i}>
            {l.quantity} × {l.name}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Link
          href={`/dashboard/orders/new?tableId=${incoming.tableSession.table.id}`}
          onClick={() => setIncoming(null)}
          className="sv-btn flex-1 py-2 text-center text-xs"
        >
          Open order
        </Link>
        <button onClick={() => setIncoming(null)} className="sv-btn-light flex-1 rounded-full py-2 text-xs">
          Dismiss
        </button>
      </div>
    </div>
  );
}
