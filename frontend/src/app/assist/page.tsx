'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type AssistRequest = {
  id: string;
  type: string;
  status: string;
  createdAt: string;
};

const OPTIONS: { type: string; label: string; icon: string }[] = [
  { type: 'CALL_WAITER', label: 'Call waiter', icon: '🛎️' },
  { type: 'WATER', label: 'Water', icon: '💧' },
  { type: 'BILL', label: 'Bill', icon: '🧾' },
  { type: 'CUTLERY', label: 'Cutlery', icon: '🍴' },
];

const LABEL = Object.fromEntries(OPTIONS.map((o) => [o.type, o.label]));

export default function GuestAssistPage() {
  const [token, setToken] = useState<string | null>(null);
  const [requests, setRequests] = useState<AssistRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to request help.');
      return;
    }
    setToken(guest.token);
  }, []);

  useEffect(() => {
    if (!token) return;
    const load = () =>
      apiFetch<AssistRequest[]>('/guest/assist', { headers: { Authorization: `Bearer ${token}` } })
        .then(setRequests)
        .catch((e: Error) => setError(e.message));
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [token]);

  async function request(type: string) {
    if (!token) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await apiFetch<AssistRequest>('/guest/assist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ type }),
      });
      setMessage(
        res.status === 'OPEN'
          ? `${LABEL[type]} requested. Someone will be with you shortly.`
          : `${LABEL[type]} is already on its way.`,
      );
      const fresh = await apiFetch<AssistRequest[]>('/guest/assist', {
        headers: { Authorization: `Bearer ${token}` },
      });
      setRequests(fresh);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      <div className="sv-promo flex items-center justify-between p-5">
        <div>
          <p className="text-xs uppercase tracking-widest text-[#f7d6dc]">We are here</p>
          <h1 className="sv-title mt-1 text-white">Need help?</h1>
        </div>
        <Link href="/menu" className="sv-btn sv-btn-ghost text-xs">
          Menu
        </Link>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      {token && (
        <div className="grid grid-cols-2 gap-3">
          {OPTIONS.map((o) => (
            <button
              key={o.type}
              onClick={() => request(o.type)}
              disabled={busy}
              className="sv-blush flex flex-col items-center gap-2 py-5 text-sm font-semibold text-[#35131f] transition hover:-translate-y-0.5 disabled:opacity-50"
            >
              <span className="text-2xl">{o.icon}</span>
              {o.label}
            </button>
          ))}
        </div>
      )}

      {requests.length > 0 && (
        <section className="sv-light space-y-0 p-4">
          <h2 className="sv-heading-light mb-2">Your requests</h2>
          <div className="sv-divide">
            {requests.slice(0, 8).map((r) => (
              <div key={r.id} className="flex justify-between py-3 text-sm">
                <span className="text-[#35131f]">{LABEL[r.type] ?? r.type}</span>
                <span
                  className={`font-semibold ${
                    r.status === 'RESOLVED' ? 'text-[#16a34a]' : r.status === 'CANCELLED' ? 'text-[#a18b92]' : 'text-[#8e2b44]'
                  }`}
                >
                  {r.status === 'OPEN' && 'Waiting'}
                  {r.status === 'ACKNOWLEDGED' && 'Coming'}
                  {r.status === 'RESOLVED' && 'Done'}
                  {r.status === 'CANCELLED' && 'Cancelled'}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
