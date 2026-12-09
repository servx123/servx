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

function minutesSince(iso: string) {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
}

export default function StaffAssistPage() {
  const [requests, setRequests] = useState<StaffRequest[]>([]);
  const [error, setError] = useState('');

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
    const timer = setInterval(load, 10000); // refresh every 10 seconds
    return () => clearInterval(timer);
  }, [load]);

  async function update(id: string, status: string) {
    try {
      await apiFetch(`/assist/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the request');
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
        {requests.map((r) => (
          <div key={r.id} className="sv-light space-y-3 p-5">
            <div className="flex items-center justify-between">
              <p className="sv-heading-light">{r.tableSession.table.name}</p>
              <span className="text-xs text-[#806a72]">{minutesSince(r.createdAt)} min ago</span>
            </div>
            <p className="text-sm text-[#35131f]">{LABEL[r.type] ?? r.type}</p>
            {r.type === 'ORDER_REQUEST' && (
              <div className="space-y-2">
                <ul className="space-y-1 text-sm text-[#35131f]">
                  {(r.cart ?? []).map((l, i) => (
                    <li key={i}>{l.quantity} × {l.name}</li>
                  ))}
                </ul>
                <Link href={`/dashboard/orders/new?tableId=${r.tableSession.table.id}`} className="sv-btn inline-block py-1.5 text-xs">
                  Place order
                </Link>
              </div>
            )}
            <div className="flex gap-2">
              {r.status === 'OPEN' && (
                <button onClick={() => update(r.id, 'ACKNOWLEDGED')} className="sv-btn py-1.5 text-xs">
                  On my way
                </button>
              )}
              {r.status === 'ACKNOWLEDGED' && (
                <button onClick={() => update(r.id, 'RESOLVED')} className="sv-btn sv-btn-wine py-1.5 text-xs">
                  Done
                </button>
              )}
              {r.status === 'OPEN' && (
                <button onClick={() => update(r.id, 'CANCELLED')} className="sv-btn sv-btn-light py-1.5 text-xs">
                  Cancel
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
