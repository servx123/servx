'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type Branding = {
  name: string;
  slug: string;
  brandColor: string;
  logoUrl: string | null;
  welcomeMessage: string | null;
};
type Notice = { type: 'ok' | 'error'; text: string };

export default function BrandingPage() {
  const [form, setForm] = useState<Branding | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    const user = getStoredUser();
    setCanEdit(canManageRestaurant(user?.role));
    apiFetch<Branding>('/organizations/me')
      .then(setForm)
      .catch((err: Error) => setNotice({ type: 'error', text: err.message }));
  }, []);

  function update<K extends keyof Branding>(key: K, value: Branding[K]) {
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setNotice(null);
    try {
      const updated = await apiFetch<Branding>('/organizations/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: form.name,
          brandColor: form.brandColor,
          logoUrl: form.logoUrl || undefined,
          welcomeMessage: form.welcomeMessage ?? '',
        }),
      });
      setForm(updated);
      setNotice({ type: 'ok', text: 'Branding saved. Customers will see it on their next visit.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  }

  if (!form) {
    return <p className="text-[#e7b9c5]">{notice?.text ?? 'Loading branding…'}</p>;
  }

  return (
    <section className="max-w-5xl space-y-8">
      <div>
        <h1 className="sv-title">Branding</h1>
        <p className="sv-subtitle">These settings style the customer-facing app that guests see after scanning a table QR.</p>
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      <div className="grid gap-8 lg:grid-cols-2">
        <form onSubmit={handleSave} className="sv-kpi space-y-5 p-4 sm:p-6">
          <label className="block">
            <span className="text-sm text-[#f7d6dc]">Restaurant name</span>
            <input
              disabled={!canEdit}
              required
              minLength={2}
              maxLength={80}
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              className="sv-input mt-1 min-h-11"
            />
          </label>

          <label className="block">
            <span className="text-sm text-[#f7d6dc]">Brand colour</span>
            <div className="mt-1 flex items-center gap-3">
              <input
                type="color"
                disabled={!canEdit}
                value={form.brandColor}
                onChange={(e) => update('brandColor', e.target.value)}
                className="h-11 w-16 cursor-pointer rounded-lg border border-[#8e2b44] bg-[#35101d] disabled:opacity-60"
              />
              <span className="text-sm text-[#e7b9c5]">{form.brandColor.toUpperCase()}</span>
            </div>
          </label>

          <label className="block">
            <span className="text-sm text-[#f7d6dc]">Logo URL (optional)</span>
            <input
              type="url"
              disabled={!canEdit}
              placeholder="https://example.com/logo.png"
              value={form.logoUrl ?? ''}
              onChange={(e) => update('logoUrl', e.target.value)}
              className="sv-input mt-1 min-h-11"
            />
            <span className="mt-1 block text-xs text-[#e7b9c5]">File uploads come later with object storage.</span>
          </label>

          <label className="block">
            <span className="text-sm text-[#f7d6dc]">Welcome message</span>
            <textarea
              disabled={!canEdit}
              maxLength={200}
              rows={3}
              value={form.welcomeMessage ?? ''}
              onChange={(e) => update('welcomeMessage', e.target.value)}
              className="sv-input mt-1 min-h-11"
            />
          </label>

          {canEdit ? (
            <button type="submit" disabled={saving} className="sv-btn min-h-11 w-full sm:w-auto">
              {saving ? 'Saving…' : 'Save branding'}
            </button>
          ) : (
            <p className="text-sm text-[#e7b9c5]">Only owners and managers can change branding.</p>
          )}
        </form>

        <div>
          <p className="mb-3 text-sm text-[#e7b9c5]">Preview</p>
          <div className="sv-light overflow-hidden">
            <div className="px-4 py-5 sm:px-6" style={{ background: `linear-gradient(120deg, #4b0f1e, ${form.brandColor}, #b23c59)` }}>
              <p className="text-lg font-bold text-white">{form.name || 'Your restaurant'}</p>
            </div>
            <div className="space-y-4 p-4 sm:p-6">
              <p className="text-[#35131f]">
                {form.welcomeMessage || 'Welcome! Browse the menu, request service, and earn rewards.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <span className="rounded-full px-4 py-1.5 text-sm text-white" style={{ backgroundColor: form.brandColor }}>
                  Menu
                </span>
                <span className="sv-btn-outline rounded-full px-4 py-1.5 text-sm">Call waiter</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
