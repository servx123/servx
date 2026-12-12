'use client';

import { useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Outlet = { id: string; name: string };
type Extra = { name: string; mode: 'FIXED' | 'PERCENT'; value: string };
type Form = {
  mode: 'ESTIMATE' | 'EXACT';
  gstPercent: string;
  gstIncluded: boolean;
  serviceChargePercent: string;
  extras: Extra[];
};
type Saved = {
  mode: 'ESTIMATE' | 'EXACT';
  gstPercent: number;
  gstIncluded: boolean;
  serviceChargePercent: number;
  extras: { name: string; mode: 'FIXED' | 'PERCENT'; value: number }[];
};

const EMPTY: Form = { mode: 'ESTIMATE', gstPercent: '5', gstIncluded: false, serviceChargePercent: '0', extras: [] };

export default function BillingSetupPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState('');
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    apiFetch<Outlet[]>('/outlets')
      .then((list) => {
        setOutlets(list);
        if (list.length > 0) setOutletId(list[0].id);
      })
      .catch((e: Error) => setNotice({ type: 'error', text: e.message }));
  }, []);

  useEffect(() => {
    if (!outletId) return;
    apiFetch<{ settings: Saved }>(`/orders/billing-settings?outletId=${outletId}`)
      .then(({ settings }) =>
        setForm({
          mode: settings.mode,
          gstPercent: String(settings.gstPercent),
          gstIncluded: settings.gstIncluded,
          serviceChargePercent: String(settings.serviceChargePercent),
          extras: settings.extras.map((e) => ({
            name: e.name,
            mode: e.mode,
            value: e.mode === 'FIXED' ? String(e.value / 100) : String(e.value),
          })),
        }),
      )
      .catch((e: Error) => setNotice({ type: 'error', text: e.message }));
  }, [outletId]);

  function setExtra(i: number, patch: Partial<Extra>) {
    setForm((f) => ({ ...f, extras: f.extras.map((e, idx) => (idx === i ? { ...e, ...patch } : e)) }));
  }

  async function save() {
    setSaving(true);
    setNotice(null);
    try {
      await apiFetch('/orders/billing-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          outletId,
          settings: {
            mode: form.mode,
            gstPercent: Number(form.gstPercent),
            gstIncluded: form.gstIncluded,
            serviceChargePercent: Number(form.serviceChargePercent),
            extras: form.extras.map((e) => ({
              name: e.name,
              mode: e.mode,
              value: e.mode === 'FIXED' ? Math.round(Number(e.value) * 100) : Number(e.value),
            })),
          },
        }),
      });
      setNotice({ type: 'ok', text: 'Billing setup saved.' });
    } catch (e) {
      setNotice({ type: 'error', text: e instanceof Error ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h1 className="sv-title">Billing setup</h1>
          <p className="sv-subtitle">Choose how each outlet's bill is shown to guests and staff.</p>
        </div>
        <select value={outletId} onChange={(e) => setOutletId(e.target.value)} className="sv-input min-h-11 w-full sm:w-auto sm:min-w-[200px]">
          {outlets.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </select>
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      <div className="sv-light space-y-4 p-4 sm:p-6">
        <p className="sv-heading-light">Bill type</p>
        <label className="flex items-start gap-3 text-sm text-[#35131f]">
          <input
            type="radio"
            name="mode"
            checked={form.mode === 'ESTIMATE'}
            onChange={() => setForm((f) => ({ ...f, mode: 'ESTIMATE' }))}
            className="mt-1"
          />
          <span>
            <strong>Estimate of food only.</strong> GST and extra charges are applied at the billing counter.
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm text-[#35131f]">
          <input
            type="radio"
            name="mode"
            checked={form.mode === 'EXACT'}
            onChange={() => setForm((f) => ({ ...f, mode: 'EXACT' }))}
            className="mt-1"
          />
          <span>
            <strong>Exact bill.</strong> You set GST, service charge and extra charges, and the app calculates the full bill.
          </span>
        </label>
      </div>

      {form.mode === 'EXACT' && (
        <div className="sv-light space-y-5 p-4 sm:p-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm text-[#806a72]">
              GST percent
              <input
                type="number"
                min={0}
                max={28}
                value={form.gstPercent}
                onChange={(e) => setForm((f) => ({ ...f, gstPercent: e.target.value }))}
                className="sv-input-light min-h-11"
              />
            </label>
            <label className="space-y-1 text-sm text-[#806a72]">
              Service charge percent
              <input
                type="number"
                min={0}
                max={30}
                value={form.serviceChargePercent}
                onChange={(e) => setForm((f) => ({ ...f, serviceChargePercent: e.target.value }))}
                className="sv-input-light min-h-11"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 text-sm text-[#35131f]">
            <input
              type="checkbox"
              checked={form.gstIncluded}
              onChange={(e) => setForm((f) => ({ ...f, gstIncluded: e.target.checked }))}
            />
            GST is already included in menu prices
          </label>

          <div className="space-y-3">
            <p className="sv-heading-light">Extra charges</p>
            {form.extras.length === 0 && <p className="text-sm text-[#806a72]">None added.</p>}
            {form.extras.map((e, i) => (
              <div key={i} className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
                <input
                  value={e.name}
                  maxLength={40}
                  placeholder="Name, e.g. Packaging"
                  onChange={(ev) => setExtra(i, { name: ev.target.value })}
                  className="sv-input-light col-span-2 min-h-11 sm:col-span-1 sm:flex-1"
                />
                <select
                  value={e.mode}
                  onChange={(ev) => setExtra(i, { mode: ev.target.value as 'FIXED' | 'PERCENT' })}
                  className="sv-input-light min-h-11"
                >
                  <option value="FIXED">Fixed ₹</option>
                  <option value="PERCENT">Percent %</option>
                </select>
                <input
                  type="number"
                  min={0}
                  value={e.value}
                  onChange={(ev) => setExtra(i, { value: ev.target.value })}
                  className="sv-input-light min-h-11 sm:w-28"
                />
                <button
                  onClick={() => setForm((f) => ({ ...f, extras: f.extras.filter((_, idx) => idx !== i) }))}
                  className="sv-btn-light min-h-11 col-span-2 rounded-full px-3 py-1.5 text-xs sm:col-span-1"
                >
                  Remove
                </button>
              </div>
            ))}
            <button
              onClick={() =>
                setForm((f) => ({ ...f, extras: [...f.extras, { name: '', mode: 'FIXED', value: '' }] }))
              }
              disabled={form.extras.length >= 10}
              className="sv-btn-light min-h-11 rounded-full px-4 py-2 text-xs"
            >
              Add extra charge
            </button>
          </div>
        </div>
      )}

      <button onClick={save} disabled={saving || !outletId} className="sv-btn min-h-11 w-full sm:w-auto">
        {saving ? 'Saving…' : 'Save billing setup'}
      </button>
    </div>
  );
}
