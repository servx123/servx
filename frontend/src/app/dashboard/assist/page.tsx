'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStaffLive } from '@/lib/live';

type StaffRequest = {
  id: string;
  type: string;
  status: string;
  createdAt: string;
  cart: { menuItemId: string; name: string; quantity: number }[] | null;
  tableSession: { table: { id: string; name: string }; customer: { name: string } | null };
};

const LABEL: Record<string, string> = {
  CALL_WAITER: 'Call waiter',
  WATER: 'Water',
  BILL: 'Bill',
  CUTLERY: 'Cutlery',
  ORDER_REQUEST: 'Order request',
};

// Requests waiting this long are highlighted so nothing is missed on the floor.
const LATE_MINUTES = 5;

export default function StaffAssistPage() {
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [now, setNow] = useState(0);

  const load = useCallback(() => {
    apiFetch<StaffRequest[]>('/assist')
      .then((data) => {
        setRequests(data);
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

  async function update(id: string, status: string) {
    if (busyId) return; // prevent double taps
    setBusyId(id);
    try {
      await apiFetch(`/assist/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the request');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="sv-title">Table requests</h1>
        <p className="sv-subtitle">Guests asking for help. Refreshes every 10 seconds.</p>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {requests.length === 0 && <p className="text-sm text-[#e7b9c5]">No open requests.</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {requests.map((r) => {
          const waited = now ? Math.max(0, Math.floor((now - new Date(r.createdAt).getTime()) / 60000)) : 0;
          const late = r.status === 'OPEN' && waited >= LATE_MINUTES;
          const busy = busyId === r.id;
          return (
            <div
              key={r.id}
              className={`sv-light space-y-3 p-4 sm:p-5 ${late ? 'ring-2 ring-[#b23c59]' : ''}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="sv-heading-light truncate">{r.tableSession.table.name}</p>
                  <p className="text-base font-semibold text-[#35131f]">{LABEL[r.type] ?? r.type}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      late ? 'bg-[#b23c59] text-white' : 'text-[#806a72]'
                    }`}
                  >
                    {now ? `${waited} min${late ? ' · late' : ''}` : ''}
                  </span>
                  {r.status === 'ACKNOWLEDGED' && (
                    <span className="rounded-full bg-[#f0c5d0] px-2 py-0.5 text-[11px] font-semibold text-[#8e2b44]">
                      On the way
                    </span>
                  )}
                </div>
              </div>

              {r.type === 'ORDER_REQUEST' && (
                <div className="space-y-2">
                  <ul className="space-y-1 text-sm text-[#35131f]">
                    {(r.cart ?? []).map((l, i) => (
                      <li key={i}>
                        <span className="font-semibold">{l.quantity} ×</span> {l.name}
                      </li>
                    ))}
                  </ul>
                  <Link
                    href={`/dashboard/orders/new?tableId=${r.tableSession.table.id}`}
                    className="sv-btn flex min-h-11 items-center justify-center py-2 text-sm"
                  >
                    Place order
                  </Link>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                {r.status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => update(r.id, 'ACKNOWLEDGED')}
                    className="sv-btn min-h-11 py-2 text-sm disabled:opacity-60"
                  >
                    {busy ? 'Saving…' : 'On my way'}
                  </button>
                )}
                {r.status === 'ACKNOWLEDGED' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => update(r.id, 'RESOLVED')}
                    className="sv-btn sv-btn-wine min-h-11 py-2 text-sm disabled:opacity-60"
                  >
                    {busy ? 'Saving…' : 'Done'}
                  </button>
                )}
                {r.status === 'OPEN' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => update(r.id, 'CANCELLED')}
                    className="sv-btn sv-btn-light min-h-11 py-2 text-sm disabled:opacity-60"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
