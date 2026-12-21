'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { GuestHomeLink } from '@/app/_components/GuestHomeLink';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type GuestBill = {
  tableName: string;
  subtotalPaise: number;
  bill: { mode: 'ESTIMATE' | 'EXACT'; lines: { label: string; amountPaise: number }[]; totalPaise: number | null };
  orders: {
    id: string;
    status: string;
    createdAt: string;
    totalPaise: number;
    items: { name: string; quantity: number }[];
  }[];
};

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function GuestBillPage() {
  const [token, setToken] = useState<string | null>(null);
  const [bill, setBill] = useState<GuestBill | null>(null);
  const [error, setError] = useState('');
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code first.');
      return;
    }
    setToken(guest.token);
    apiFetch<GuestBill>('/guest/bill', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setBill)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function askForBill() {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/guest/assist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'BILL' }),
      });
      setRequested(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the waiter. Try again.');
    } finally {
      setBusy(false);
    }
  }

  const exact = bill?.bill.mode === 'EXACT';
  const amount = bill ? (exact ? bill.bill.totalPaise ?? 0 : bill.subtotalPaise) : 0;
  const hasOrders = (bill?.orders.length ?? 0) > 0;

  return (
    <main className="mx-auto max-w-md space-y-6 p-4 pb-16">
      <div className="flex items-center justify-between">
        <GuestHomeLink />
        <Link href="/menu" className="text-sm text-[#e07a94] underline">
          Menu
        </Link>
      </div>

      <div>
        <h1 className="sv-title">Your bill</h1>
        {bill && <p className="text-sm text-[#e7b9c5]">Table {bill.tableName}</p>}
      </div>

      {error && <p className="sv-error">{error}</p>}

      {bill && (
        <>
          {/* Step 1: what to pay. Payment happens at the counter. */}
          <section className="sv-light space-y-3 p-5">
            <p className="text-sm text-[#806a72]">{exact ? 'Total to pay at the counter' : 'Food so far (estimate)'}</p>
            <p className="text-3xl font-bold text-[#35131f]">{rupees(amount)}</p>
            {exact ? (
              <div className="space-y-1 border-t border-[#f0dde2] pt-3">
                {bill.bill.lines.map((l, i) => (
                  <p key={i} className="flex justify-between text-sm text-[#35131f]">
                    <span>{l.label}</span>
                    <span>{rupees(l.amountPaise)}</span>
                  </p>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#806a72]">
                GST and any extra charges are added at the counter.
              </p>
            )}
          </section>

          {/* Step 2: one action. Changes once the waiter has been asked. */}
          {requested ? (
            <div className="sv-light p-4 text-center">
              <p className="font-semibold text-[#35131f]">Your waiter is coming with the bill.</p>
              <p className="mt-1 text-sm text-[#806a72]">Pay at the counter. Payments are not taken in this app.</p>
            </div>
          ) : hasOrders ? (
            <button onClick={askForBill} disabled={busy} className="sv-btn min-h-14 w-full text-base">
              {busy ? 'Sending…' : 'Ask the waiter for the bill'}
            </button>
          ) : (
            <p className="text-center text-sm text-[#e7b9c5]">Order something first. Your bill will appear here.</p>
          )}

          {/* Reference: what was ordered */}
          {hasOrders && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-[#e7b9c5]">Your orders</h2>
              {bill.orders.map((o) => (
                <div key={o.id} className="sv-light space-y-2 p-4">
                  <p className="text-xs text-[#806a72]">
                    {new Date(o.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} · {o.status}
                  </p>
                  <ul className="space-y-1 text-sm text-[#35131f]">
                    {o.items.map((i, idx) => (
                      <li key={idx}>
                        {i.quantity} × {i.name}
                      </li>
                    ))}
                  </ul>
                  <p className="text-right text-sm font-semibold text-[#8e2b44]">{rupees(o.totalPaise)}</p>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </main>
  );
}
