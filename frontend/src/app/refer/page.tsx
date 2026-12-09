'use client';

import { GuestHomeLink } from '@/app/_components/GuestHomeLink';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type Referral = { code: string; friendsJoined: number; alreadyReferred: boolean };

export default function ReferPage() {
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Referral | null>(null);
  const [friendCode, setFriendCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to get your referral code.');
      return;
    }
    setToken(guest.token);
    apiFetch<Referral>('/guest/referral', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setData)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function claim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/guest/referral/claim', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ code: friendCode }),
      });
      setMessage('Thanks! Your friend will get their bonus when you place your first served order.');
      setData((d) => (d ? { ...d, alreadyReferred: true } : d));
      setFriendCode('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add the code');
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    if (!data) return;
    await navigator.clipboard.writeText(data.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="sv-title">Refer a friend</h1>
        <div className="flex items-center gap-4"><GuestHomeLink /><button onClick={() => window.history.back()} className="text-sm text-[#e07a94] underline">
          Back
        </button></div>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      {data && (
        <>
          {/* Referral card: burgundy to rose gradient with a champagne reward line */}
          <div className="sv-promo p-6">
            <p className="text-sm text-[#f7d6dc]">Your code</p>
            <p className="sv-num mt-1 text-[40px] tracking-[0.3em] text-white">
              {data.code}
            </p>
            <button onClick={copyCode} className="sv-btn sv-btn-ghost mt-4 text-xs">
              {copied ? 'Copied' : 'Copy code'}
            </button>
            <p className="mt-4 text-sm text-[#f7d6dc]">
              Friends who join with your code get a welcome. You get <span className="sv-champagne">50 points</span> when
              their first order is served.
            </p>
            <p className="mt-2 text-sm text-[#f7d6dc]">Friends joined: {data.friendsJoined}</p>
          </div>

          {!data.alreadyReferred && (
            <form onSubmit={claim} className="sv-light space-y-3 p-5">
              <p className="sv-heading-light">Were you referred by a friend?</p>
              <p className="sv-desc-light">Enter their code before your first served order.</p>
              <input
                value={friendCode}
                onChange={(e) => setFriendCode(e.target.value.toUpperCase())}
                maxLength={12}
                placeholder="Friend's code"
                className="sv-input-light tracking-widest"
              />
              <button type="submit" disabled={busy || friendCode.trim().length < 4} className="sv-btn w-full">
                {busy ? 'Adding…' : 'Add code'}
              </button>
            </form>
          )}
        </>
      )}
    </main>
  );
}
