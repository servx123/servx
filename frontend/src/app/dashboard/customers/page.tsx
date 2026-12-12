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

type Draft = { points: string; note: string };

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
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});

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

  function setDraft(id: string, patch: Partial<Draft>) {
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

  // Points inputs and the Apply button. Shared by the phone cards and the desktop table.
  // A plain function (not a component), so the inputs keep focus while typing.
  function adjustControls(c: Customer, stacked: boolean) {
    const d = drafts[c.id] ?? { points: '', note: '' };
    const canApply = !!d.points && d.note.trim().length >= 3;
    return (
      <div className={stacked ? 'grid grid-cols-1 gap-2' : 'flex flex-wrap gap-2'}>
        <input
          type="number"
          inputMode="numeric"
          placeholder="+/- points"
          aria-label={`Points to add or remove for ${c.name}`}
          value={d.points}
          onChange={(e) => setDraft(c.id, { points: e.target.value })}
          className={stacked ? 'sv-input-light min-h-11' : 'sv-input-light w-24 py-1.5'}
        />
        <input
          placeholder="Reason (3+ letters)"
          aria-label={`Reason for changing points for ${c.name}`}
          value={d.note}
          onChange={(e) => setDraft(c.id, { note: e.target.value })}
          className={stacked ? 'sv-input-light min-h-11' : 'sv-input-light w-44 py-1.5'}
        />
        <button
          type="button"
          onClick={() => apply(c.id)}
          disabled={!canApply}
          className={stacked ? 'sv-btn sv-btn-wine min-h-11 w-full' : 'sv-btn sv-btn-wine py-1.5'}
        >
          Apply
        </button>
      </div>
    );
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
            type="button"
            onClick={() => setSegment(s.value)}
            className={`sv-chip min-h-11 ${segment === s.value ? 'sv-chip-on' : ''}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {error && <p className="sv-error">{error}</p>}
      {customers.length === 0 && <p className="text-sm text-[#e7b9c5]">No customers in this group yet.</p>}

      {/* Phones: one card per guest */}
      {customers.length > 0 && (
        <div className="space-y-3 md:hidden">
          {customers.map((c) => (
            <div key={c.id} className="sv-light space-y-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#35131f]">
                    {c.name}
                    {c.points >= 500 && <span className="sv-champagne ml-2">VIP</span>}
                  </p>
                  <a href={`tel:${c.mobile}`} className="text-sm text-[#806a72] underline">
                    {c.mobile}
                  </a>
                </div>
                <p className="shrink-0 text-right text-lg font-bold text-[#8e2b44]">
                  {c.points}
                  <span className="block text-[11px] font-normal text-[#806a72]">points</span>
                </p>
              </div>
              <dl className="grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-lg bg-[#fbe4ea] p-2">
                  <dt className="text-[11px] text-[#806a72]">Visits</dt>
                  <dd className="font-semibold text-[#35131f]">{c.visits}</dd>
                </div>
                <div className="rounded-lg bg-[#fbe4ea] p-2">
                  <dt className="text-[11px] text-[#806a72]">Spend</dt>
                  <dd className="font-semibold text-[#35131f]">{rupees(c.spendPaise)}</dd>
                </div>
                <div className="rounded-lg bg-[#fbe4ea] p-2">
                  <dt className="text-[11px] text-[#806a72]">Last visit</dt>
                  <dd className="font-semibold text-[#35131f]">
                    {c.lastVisit ? new Date(c.lastVisit).toLocaleDateString('en-IN') : '—'}
                  </dd>
                </div>
              </dl>
              {adjustControls(c, true)}
            </div>
          ))}
        </div>
      )}

      {/* Tablets and desktops: the full table */}
      {customers.length > 0 && (
        <div className="sv-light hidden overflow-x-auto p-2 md:block">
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
              {customers.map((c) => (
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
                    {adjustControls(c, false)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
