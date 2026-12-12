'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStaffLive } from '@/lib/live';

type BillLine = { label: string; amountPaise: number };
type Bill = {
  sessionId: string;
  tableName: string;
  guestName: string;
  billRequested: boolean;
  subtotalPaise: number;
  bill: { mode: 'ESTIMATE' | 'EXACT'; lines: BillLine[]; totalPaise: number | null };
  orders: {
    id: string;
    status: string;
    createdAt: string;
    totalPaise: number;
    items: { name: string; quantity: number }[];
  }[];
};

const METHODS: { value: string; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'UPI', label: 'UPI' },
  { value: 'CARD', label: 'Card' },
  { value: 'OTHER', label: 'Other' },
];

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function BillsPage() {
  const [bills, setBills] = useState<Bill[]>([]);
  const [methods, setMethods] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    apiFetch<Bill[]>('/orders/bills')
      .then((rows) => {
        setBills(rows);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useStaffLive(load);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  async function confirmPaid(b: Bill) {
    setBusyId(b.sessionId);
    setError('');
    try {
      await apiFetch(`/orders/bills/${b.sessionId}/paid`, {
        method: 'POST',
        body: JSON.stringify({ method: methods[b.sessionId] ?? 'CASH' }),
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm the payment');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="sv-title">Bills</h1>
        <p className="sv-subtitle">
          Confirm payment here once the guest has paid. Payment is taken outside the app.
        </p>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {bills.length === 0 && <p className="text-sm text-[#e7b9c5]">No guests are seated right now.</p>}

      <div className="grid gap-4 md:grid-cols-2">
        {bills.map((b) => (
          <div key={b.sessionId} className="sv-light space-y-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <p className="sv-heading-light">
                {b.tableName} · {b.guestName}
              </p>
              {b.billRequested && (
                <span className="rounded-full bg-[#b23c59] px-3 py-1 text-xs font-semibold text-white">Bill requested</span>
              )}
            </div>

            {b.orders.length === 0 && <p className="text-sm text-[#806a72]">No orders yet.</p>}
            {b.orders.map((o) => (
              <div key={o.id} className="text-sm text-[#35131f]">
                <p className="text-xs text-[#806a72]">
                  {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {o.status}
                </p>
                <ul>
                  {o.items.map((i, idx) => (
                    <li key={idx}>
                      {i.quantity} × {i.name}
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {b.bill.mode === 'EXACT' ? (
              <div className="space-y-1 text-sm text-[#35131f]">
                {b.bill.lines.map((l, i) => (
                  <p key={i} className="flex justify-between">
                    <span>{l.label}</span>
                    <span>{rupees(l.amountPaise)}</span>
                  </p>
                ))}
                <p className="flex justify-between border-t border-[#e7b9c5] pt-1 text-lg font-bold">
                  <span>Total</span>
                  <span>{rupees(b.bill.totalPaise ?? 0)}</span>
                </p>
              </div>
            ) : (
              <p className="flex justify-between text-base font-semibold text-[#35131f]">
                <span>Food total (estimate)</span>
                <span>{rupees(b.subtotalPaise)}</span>
              </p>
            )}

            <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
              <select
                value={methods[b.sessionId] ?? 'CASH'}
                onChange={(e) => setMethods((m) => ({ ...m, [b.sessionId]: e.target.value }))}
                className="sv-input-light min-h-11 w-full sm:w-auto"
              >
                {METHODS.map((m) => (
                  <option key={m.value} value={m.value}>
                    Paid by {m.label}
                  </option>
                ))}
              </select>
              <button onClick={() => confirmPaid(b)} disabled={busyId === b.sessionId} className="sv-btn min-h-11 w-full py-2 text-sm sm:w-auto">
                {busyId === b.sessionId ? 'Confirming…' : 'Payment received'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
