'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Feedback = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  customer: { name: string };
};
type Summary = { average: number | null; count: number; recent: Feedback[] };

export default function StaffFeedbackPage() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [reviewUrl, setReviewUrl] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');

  const load = useCallback(() => {
    apiFetch<Summary>('/feedback')
      .then(setSummary)
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveSettings(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSaved('');
    try {
      await apiFetch('/feedback/settings', {
        method: 'PATCH',
        body: JSON.stringify({ googleReviewUrl: reviewUrl.trim() || null }),
      });
      setSaved('Google review link saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the link');
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div>
        <h1 className="sv-title">Feedback</h1>
        <p className="sv-subtitle">Private guest feedback. Only your team sees it.</p>
      </div>

      {error && <p className="sv-error">{error}</p>}

      {summary && (
        <div className="grid gap-4 md:grid-cols-2">
          {/* Average rating: dark wine KPI card */}
          <div className="sv-kpi p-5 sm:p-6">
            <p className="text-sm text-[#f7d6dc]">Average rating</p>
            <p className="sv-num mt-2 text-[40px] text-white">{summary.average ?? '—'}</p>
            <p className="mt-2 text-sm text-[#e7b9c5]">{summary.count} responses</p>
          </div>

          <form onSubmit={saveSettings} className="sv-light space-y-3 p-5 sm:p-6">
            <p className="sv-heading-light">Google review link</p>
            <p className="sv-desc-light">
              Guests see this link after they leave feedback, whatever their rating. Paste your Google review URL.
            </p>
            <input
              value={reviewUrl}
              onChange={(e) => setReviewUrl(e.target.value)}
              placeholder="https://g.page/r/..."
              className="sv-input-light min-h-11"
            />
            <button type="submit" className="sv-btn sv-btn-wine min-h-11 w-full sm:w-auto">
              Save link
            </button>
            {saved && <p className="text-sm text-[#16a34a]">{saved}</p>}
          </form>
        </div>
      )}

      {summary && summary.recent.length === 0 && <p className="text-sm text-[#e7b9c5]">No feedback yet.</p>}

      <div className="space-y-3">
        {summary?.recent.map((f) => (
          <div key={f.id} className="sv-light p-4 sm:p-5">
            <div className="flex justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold text-[#35131f]">{f.customer.name}</span>
              <span className="shrink-0 text-[#b23c59]">
                {'★'.repeat(f.rating)}
                <span className="text-[#d9c3c9]">{'☆'.repeat(5 - f.rating)}</span>
              </span>
            </div>
            {f.comment && <p className="mt-2 text-sm text-[#35131f]">{f.comment}</p>}
            <p className="mt-1 text-xs text-[#806a72]">{new Date(f.createdAt).toLocaleDateString('en-IN')}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
