'use client';

import { GuestHomeLink } from '@/app/_components/GuestHomeLink';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type Entry = {
  id: string;
  points: number;
  reason: string;
  note: string | null;
  createdAt: string;
};
type Summary = { points: number; visits: number; history: Entry[] };

const REASON: Record<string, string> = {
  ORDER_EARN: 'Order',
  MANUAL: 'Adjustment',
  REFERRAL: 'Referral',
  GAME: 'Game win',
};

export default function LoyaltyPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to see your points.');
      return;
    }
    apiFetch<Summary>('/guest/loyalty', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setSummary)
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="sv-title">Your points</h1>
        <div className="flex items-center gap-4"><GuestHomeLink /><button onClick={() => window.history.back()} className="text-sm text-[#e07a94] underline">
          Back
        </button></div>
      </div>

      {error && <p className="sv-error">{error}</p>}

      {summary && (
        <>
          {/* Loyalty card: pale blush with champagne badge and rose accents */}
          <div className="sv-blush relative overflow-hidden p-6">
            <div className="flex items-start justify-between">
              <p className="text-sm font-semibold text-[#806a72]">Points balance</p>
              <span className="sv-champagne">Gold member</span>
            </div>
            <p className="sv-num mt-2 text-[44px] text-[#8e2b44]">
              {summary.points}
            </p>
            <p className="mt-3 text-sm text-[#806a72]">
              {summary.visits} {summary.visits === 1 ? 'visit' : 'visits'} · You earn 1 point for every ₹100 spent.
            </p>
          </div>

          <section className="sv-light space-y-0 p-4">
            <h2 className="sv-heading-light mb-2">Recent activity</h2>
            {summary.history.length === 0 && (
              <p className="py-3 text-sm text-[#806a72]">No points yet. Your points appear after your order is served.</p>
            )}
            <div className="sv-divide">
              {summary.history.map((e) => (
                <div key={e.id} className="flex justify-between py-3 text-sm">
                  <span className="text-[#35131f]">
                    {REASON[e.reason] ?? e.reason}
                    {e.note ? ` · ${e.note}` : ''}
                    <span className="block text-xs text-[#806a72]">
                      {new Date(e.createdAt).toLocaleDateString('en-IN')}
                    </span>
                  </span>
                  <span className={`font-semibold ${e.points >= 0 ? 'text-[#16a34a]' : 'text-[#dc2626]'}`}>
                    {e.points >= 0 ? '+' : ''}
                    {e.points}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </main>
  );
}
