'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';
import { getStoredUser } from '@/lib/session';
import { useStaffLive } from '@/lib/live';

type KitchenOrder = {
  id: string;
  status: string;
  note: string | null;
  createdAt: string;
  tableSession: { table: { name: string } };
  items: { name: string; quantity: number }[];
};

const KITCHEN_ROLES = ['KITCHEN', 'OWNER', 'MANAGER'];

// The one step the kitchen can take for each status. The server checks again.
const STEP: Record<string, { to: string; label: string }> = {
  PENDING: { to: 'ACCEPTED', label: 'Accept' },
  ACCEPTED: { to: 'PREPARING', label: 'Start preparing' },
  PREPARING: { to: 'READY', label: 'Mark ready' },
};

const COLUMNS = [
  { title: 'New', statuses: ['PENDING', 'ACCEPTED'] },
  { title: 'Preparing', statuses: ['PREPARING'] },
  { title: 'Ready to serve', statuses: ['READY'] },
];

// Orders waiting longer than this are highlighted.
const LATE_MINUTES = 15;

export default function KitchenPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [now, setNow] = useState(0);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    const u = getStoredUser();
    if (!u || !KITCHEN_ROLES.includes(u.role)) {
      router.replace('/login');
      return;
    }
    setReady(true);
  }, [router]);

  const load = useCallback(() => {
    apiFetch<KitchenOrder[]>('/orders')
      .then((rows) => {
        setOrders(rows);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useStaffLive(load);

  useEffect(() => {
    if (!ready) return;
    load();
    const refresh = setInterval(load, 10000);
    setNow(Date.now());
    const clock = setInterval(() => setNow(Date.now()), 30000);
    return () => {
      clearInterval(refresh);
      clearInterval(clock);
    };
  }, [ready, load]);

  async function advance(order: KitchenOrder) {
    const step = STEP[order.status];
    if (!step) return;
    setBusyId(order.id);
    try {
      await apiFetch(`/orders/${order.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: step.to }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the order');
    } finally {
      setBusyId(null);
    }
  }

  async function signOut() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    router.replace('/login');
  }

  const isLate = (o: KitchenOrder) =>
    o.status !== 'READY' && now > 0 && (now - new Date(o.createdAt).getTime()) / 60000 >= LATE_MINUTES;
  const lateCount = orders.filter(isLate).length;

  if (!ready) return null;

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 pb-10 sm:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">Kitchen</h1>
          <p className="sv-subtitle">Late orders go to the top of each column. Refreshes every 10 seconds.</p>
        </div>
        <button onClick={signOut} className="sv-btn-light min-h-11 rounded-full px-5 py-2 text-sm">
          Sign out
        </button>
      </div>

      {error && <p className="sv-error">{error}</p>}

      {lateCount > 0 && (
        <div className="rounded-xl bg-[#b23c59] px-4 py-3 text-base font-semibold text-white">
          {lateCount} order{lateCount === 1 ? ' is' : 's are'} late. Start {lateCount === 1 ? 'it' : 'them'} first.
        </div>
      )}

      <div className="grid gap-5 md:grid-cols-3 md:gap-6">
        {COLUMNS.map((col) => {
          const rows = orders
            .filter((o) => col.statuses.includes(o.status))
            .sort((a, b) => Number(isLate(b)) - Number(isLate(a)) || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          return (
            <section key={col.title} className="space-y-3">
              <h2 className="sv-heading-light">
                {col.title} <span className="text-sm font-normal text-[#806a72]">({rows.length})</span>
              </h2>

              {rows.length === 0 && <p className="text-sm text-[#e7b9c5]">Nothing here.</p>}

              {rows.map((o) => {
                const waited = Math.max(0, Math.floor((now - new Date(o.createdAt).getTime()) / 60000));
                const late = isLate(o);
                const step = STEP[o.status];
                return (
                  <div key={o.id} className="sv-light space-y-3 p-4 sm:p-5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xl font-bold text-[#35131f]">{o.tableSession.table.name}</p>
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-semibold ${
                          late ? 'bg-[#b23c59] text-white' : 'bg-[#f0c5d0] text-[#8e2b44]'
                        }`}
                      >
                        {late ? `Late · ${waited} min` : `${waited} min`}
                      </span>
                    </div>

                    <ul className="space-y-1 text-base text-[#35131f]">
                      {o.items.map((i, idx) => (
                        <li key={idx}>
                          <span className="font-semibold">{i.quantity} ×</span> {i.name}
                        </li>
                      ))}
                    </ul>

                    {o.note && <p className="text-sm italic text-[#806a72]">Note: {o.note}</p>}

                    {step ? (
                      <button
                        onClick={() => advance(o)}
                        disabled={busyId === o.id}
                        className="sv-btn min-h-[52px] w-full py-3 text-base"
                      >
                        {busyId === o.id ? 'Updating…' : step.label}
                      </button>
                    ) : (
                      <p className="text-center text-sm text-[#806a72]">Waiting for the waiter to serve</p>
                    )}
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </main>
  );
}
