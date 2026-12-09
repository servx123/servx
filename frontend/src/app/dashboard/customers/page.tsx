'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Customer = {
  id: string;
  name: string;
  mobile: string;
  marketingConsent: boolean;
  visits: number;
  spendPaise: number;
  lastVisit: string | null;
  points: number;
};

const SEGMENTS: { value: string; label: string }[] = [
  { value: 'ALL', label: 'All' },
  { value: 'ACTIVE_30', label: 'Visited in 30 days' },
  { value: 'LAPSED_30', label: 'Not seen for 30+ days' },
  { value: 'REPEAT', label: 'Repeat (2+ visits)' },
  { value: 'MARKETING', label: 'Open to offers' },
];

const rupees = (paise: number) => `₹${(paise / 100).toFixed(0)}`;

export default function CustomersPage() {
  const [segment, setSegment] = useState('ALL');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [error, setError] = useState('');
  const [drafts, setDrafts] = useState<Record<string, { points: string; note: string }>>({});

  const load = useCallback(() => {
    apiFetch<Customer[]>(`/customers?segment=${segment}`)
      .then((data) => {
        setCustomers(data);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, [segment]);

  useEffect(() => {
    load();
  }, [load]);

  function setDraft(id: string, patch: Partial<{ points: string; note: string }>) {
    setDrafts((d) => ({ ...d, [id]: { points: d[id]?.points ?? '', note: d[id]?.note ?? '', ...patch } }));
  }

  async function apply(id: string) {
    const draft = drafts[id];
    if (!draft) return;
    setError('');
    try {
      await apiFetch(`/customers/${id}/adjust`, {
        method: 'POST',
        body: JSON.stringify({ points: Number(draft.points), note: draft.note }),
      });
      setDrafts((d) => {
        const next = { ...d };
        delete next[id];
        return next;
      });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change points');
    }
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div>
        <h1 className="sv-title">Customers</h1>
        <p className="sv-subtitle">Guests who have verified their mobile number.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SEGMENTS.map((s) => (
          <button
            key={s.value}
            onClick={() => setSegment(s.value)}
            className={`sv-chip ${segment === s.value ? 'sv-chip-on' : ''}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <p className="sv-error">{error}</p>}
      {customers.length === 0 && <p className="text-sm text-[#e7b9c5]">No customers in this group yet.</p>}

      {customers.length > 0 && (
        <div className="sv-light overflow-x-auto p-2">
          <table className="sv-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Mobile</th>
                <th>Visits</th>
                <th>Spend</th>
                <th>Last visit</th>
                <th>Points</th>
                <th>Adjust points</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const d = drafts[c.id] ?? { points: '', note: '' };
                return (
                  <tr key={c.id}>
                    <td className="font-semibold">
                      {c.name}
                      {c.points >= 500 && <span className="sv-champagne ml-2">VIP</span>}
                    </td>
                    <td>{c.mobile}</td>
                    <td>{c.visits}</td>
                    <td>{rupees(c.spendPaise)}</td>
                    <td>{c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-IN') : '—'}</td>
                    <td className="font-semibold text-[#8e2b44]">{c.points}</td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="number"
                          placeholder="+/- points"
                          value={d.points}
                          onChange={(e) => setDraft(c.id, { points: e.target.value })}
                          className="sv-input-light w-24 py-1.5"
                        />
                        <input
                          placeholder="Reason (3+ letters)"
                          value={d.note}
                          onChange={(e) => setDraft(c.id, { note: e.target.value })}
                          className="sv-input-light w-44 py-1.5"
                        />
                        <button
                          onClick={() => apply(c.id)}
                          disabled={!d.points || d.note.trim().length < 3}
                          className="sv-btn sv-btn-wine py-1.5"
                        >
                          Apply
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
