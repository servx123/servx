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
  const [message, setMessage] = useState('');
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
    setMessage('');
    try {
      await apiFetch('/guest/assist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'BILL' }),
      });
      setMessage('Your waiter has been asked to bring the bill.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the waiter. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4 pb-16">
      <div className="flex items-center justify-between">
        <GuestHomeLink />
        <Link href="/menu" className="text-sm text-[#e07a94] underline">
          Menu
        </Link>
      </div>

      <h1 className="sv-title">My bill</h1>

      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      {bill && (
        <>
          <p className="text-sm text-[#e7b9c5]">Table {bill.tableName}</p>

          {bill.orders.length === 0 && <p className="text-sm text-[#e7b9c5]">No orders yet.</p>}

          <div className="space-y-3">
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
          </div>

          <div className="sv-light space-y-2 p-4">
            {bill.bill.mode === 'EXACT' ? (
              <>
                {bill.bill.lines.map((l, i) => (
                  <p key={i} className="flex justify-between text-sm text-[#35131f]">
                    <span>{l.label}</span>
                    <span>{rupees(l.amountPaise)}</span>
                  </p>
                ))}
                <p className="flex justify-between border-t border-[#e7b9c5] pt-2 text-base font-semibold text-[#35131f]">
                  <span>Total</span>
                  <span>{rupees(bill.bill.totalPaise ?? 0)}</span>
                </p>
                <p className="text-xs text-[#806a72]">Pay the way the restaurant offers.</p>
              </>
            ) : (
              <>
                <p className="flex justify-between text-base font-semibold text-[#35131f]">
                  <span>Food total (estimate)</span>
                  <span>{rupees(bill.subtotalPaise)}</span>
                </p>
                <p className="text-xs text-[#806a72]">
                  This is an estimate of the food you have eaten. GST and any extra charges will be applied at the billing counter.
                </p>
              </>
            )}
          </div>

          <button onClick={askForBill} disabled={busy} className="sv-btn w-full">
            {busy ? 'Sending…' : 'Ask for the bill'}
          </button>
        </>
      )}
    </main>
  );
}
