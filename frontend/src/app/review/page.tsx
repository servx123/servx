'use client';

import { GuestHomeLink } from '@/app/_components/GuestHomeLink';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type Config = { restaurantName: string; googleReviewUrl: string | null };

export default function ReviewPage() {
  const [token, setToken] = useState<string | null>(null);
  const [config, setConfig] = useState<Config | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to leave feedback.');
      return;
    }
    setToken(guest.token);
    apiFetch<Config>('/guest/feedback/config', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setConfig)
      .catch((e: Error) => setError(e.message));
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || rating === 0) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/guest/feedback', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify({ rating, comment: comment.trim() || undefined }),
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send feedback');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4">
      <div className="flex items-center justify-between">
        <h1 className="sv-title">Reviews &amp; feedback</h1>
        <div className="flex items-center gap-4"><GuestHomeLink /><button onClick={() => window.history.back()} className="text-sm text-[#e07a94] underline">
          Back
        </button></div>
      </div>

      {error && <p className="sv-error">{error}</p>}

      {done ? (
        <p className="sv-ok p-4">Thank you. Your feedback has reached the team.</p>
      ) : (
        config && (
          <form onSubmit={submit} className="sv-light space-y-4 p-5">
            <p className="sv-heading-light">How was your visit to {config.restaurantName}?</p>

            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`grid h-11 w-11 place-items-center rounded-full text-lg transition ${
                    n <= rating ? 'bg-[#b23c59] text-white' : 'border border-[#e8b3c0] bg-[#fbe4ea] text-[#806a72]'
                  }`}
                  aria-label={`${n} star`}
                >
                  ★
                </button>
              ))}
            </div>

            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Tell us more (optional). Only the restaurant team sees this."
              className="sv-input-light"
            />

            <button type="submit" disabled={busy || rating === 0} className="sv-btn w-full">
              {busy ? 'Sending…' : 'Send feedback'}
            </button>
          </form>
        )
      )}

      {/* Always shown, whatever the rating. Guests choose where to post. */}
      {config?.googleReviewUrl && (
        <div className="sv-blush p-5 text-center">
          <p className="text-sm text-[#35131f]">Enjoyed your visit? Share it publicly on Google.</p>
          <Link
            href={config.googleReviewUrl}
            target="_blank"
            className="sv-btn sv-btn-wine mt-3 inline-flex"
          >
            Review on Google
          </Link>
        </div>
      )}
    </main>
  );
}
