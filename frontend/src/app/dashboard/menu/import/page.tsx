'use client';

import Link from 'next/link';
import { useState } from 'react';
import { apiFetch, TOKEN_KEY } from '@/lib/api';

type EditItem = { key: number; name: string; price: string; isVeg: boolean };
type EditCategory = { key: number; name: string; items: EditItem[] };

let counter = 1;
const nextKey = () => counter++;

type ScanResponse = {
  rawText: string;
  categories: {
    name: string;
    items: { name: string; pricePaise: number | null; isVeg: boolean }[];
  }[];
};

export default function MenuImportPage() {
  const [file, setFile] = useState<File | null>(null);
  const [categories, setCategories] = useState<EditCategory[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function scan() {
    if (!file) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const form = new FormData();
      form.append('file', file);
      const token = localStorage.getItem(TOKEN_KEY);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/menu/import`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        throw new Error(msg || 'Scan failed');
      }
      const scanned = data as ScanResponse;
      setCategories(
        scanned.categories.map((c) => ({
          key: nextKey(),
          name: c.name,
          items: c.items.map((i) => ({
            key: nextKey(),
            name: i.name,
            price: i.pricePaise === null ? '' : String(i.pricePaise / 100),
            isVeg: i.isVeg,
          })),
        })),
      );
      if (scanned.categories.length === 0) {
        setMessage('No priced items were found. Try a clearer, straight-on photo with good light.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    } finally {
      setBusy(false);
    }
  }

  function updateCategory(catKey: number, name: string) {
    setCategories((cs) => cs.map((c) => (c.key === catKey ? { ...c, name } : c)));
  }

  function updateItem(catKey: number, itemKey: number, patch: Partial<EditItem>) {
    setCategories((cs) =>
      cs.map((c) =>
        c.key === catKey
          ? { ...c, items: c.items.map((i) => (i.key === itemKey ? { ...i, ...patch } : i)) }
          : c,
      ),
    );
  }

  function removeItem(catKey: number, itemKey: number) {
    setCategories((cs) =>
      cs.map((c) =>
        c.key === catKey ? { ...c, items: c.items.filter((i) => i.key !== itemKey) } : c,
      ),
    );
  }

  function removeCategory(catKey: number) {
    setCategories((cs) => cs.filter((c) => c.key !== catKey));
  }

  async function saveAll() {
    setBusy(true);
    setError('');
    setMessage('');
    let saved = 0;
    try {
      for (const cat of categories) {
        const valid = cat.items.filter(
          (i) => i.name.trim().length >= 2 && Number(i.price) >= 1,
        );
        if (valid.length === 0) continue;

        const created = await apiFetch<{ id: string }>('/menu/categories', {
          method: 'POST',
          body: JSON.stringify({ name: cat.name.trim().slice(0, 60) || 'Menu' }),
        });

        for (const i of valid) {
          await apiFetch('/menu/items', {
            method: 'POST',
            body: JSON.stringify({
              categoryId: created.id,
              name: i.name.trim().slice(0, 80),
              price: Number(i.price),
              isVeg: i.isVeg,
            }),
          });
          saved++;
        }
      }
      setMessage(`Saved ${saved} items. Review them on the Digital Menu page.`);
      setCategories([]);
      setFile(null);
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : 'Save failed'}. ${saved} items were saved before the error. Check Digital Menu before trying again.`,
      );
    } finally {
      setBusy(false);
    }
  }

  const itemCount = categories.reduce((n, c) => n + c.items.length, 0);

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Link href="/dashboard/menu" className="text-sm font-medium text-[#e07a94] hover:underline">
          ← Back to Digital Menu
        </Link>
        <h1 className="sv-title mt-2">Import menu from photo</h1>
        <p className="sv-subtitle">
          Upload a clear photo of your printed menu. Nothing is saved until you review and click Save.
        </p>
      </div>

      <div className="sv-light space-y-3 p-5">
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          className="block text-sm text-[#35131f]"
        />
        <p className="sv-desc-light">JPG, PNG or WEBP, up to 5 MB. Shoot straight on, in good light.</p>
        <button onClick={scan} disabled={!file || busy} className="sv-btn">
          {busy ? 'Reading menu… (first scan can take a minute)' : 'Scan menu'}
        </button>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      {categories.length > 0 && (
        <div className="space-y-4">
          <p className="text-sm text-[#e7b9c5]">
            Found {itemCount} items in {categories.length} categories. Fix any mistakes below, then save.
          </p>

          {categories.map((cat) => (
            <div key={cat.key} className="sv-light space-y-3 p-4">
              <div className="flex items-center gap-2">
                <input
                  value={cat.name}
                  onChange={(e) => updateCategory(cat.key, e.target.value)}
                  className="sv-input-light flex-1 font-semibold"
                />
                <button onClick={() => removeCategory(cat.key)} className="text-sm font-medium text-[#b23c59] underline">
                  Remove category
                </button>
              </div>

              {cat.items.map((item) => (
                <div key={item.key} className="flex flex-wrap items-center gap-2">
                  <input
                    value={item.name}
                    onChange={(e) => updateItem(cat.key, item.key, { name: e.target.value })}
                    className="sv-input-light min-w-[180px] flex-1 py-1.5"
                  />
                  <span className="text-sm text-[#35131f]">₹</span>
                  <input
                    value={item.price}
                    onChange={(e) => updateItem(cat.key, item.key, { price: e.target.value })}
                    className="sv-input-light w-24 py-1.5"
                    inputMode="decimal"
                  />
                  <label className="flex items-center gap-1 text-xs text-[#35131f]">
                    <input
                      type="checkbox"
                      checked={item.isVeg}
                      onChange={(e) => updateItem(cat.key, item.key, { isVeg: e.target.checked })}
                      className="accent-[#16a34a]"
                    />
                    Veg
                  </label>
                  <button onClick={() => removeItem(cat.key, item.key)} className="text-xs font-medium text-[#b23c59] underline">
                    Remove
                  </button>
                </div>
              ))}
            </div>
          ))}

          <button onClick={saveAll} disabled={busy || itemCount === 0} className="sv-btn sv-btn-wine">
            {busy ? 'Saving…' : `Save ${itemCount} items to menu`}
          </button>
        </div>
      )}
    </div>
  );
}
