'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type Item = {
  id: string;
  name: string;
  description: string | null;
  pricePaise: number;
  isVeg: boolean;
  isAvailable: boolean;
};
type Category = { id: string; name: string; isActive: boolean; items: Item[] };
type Notice = { type: 'ok' | 'error'; text: string };

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function MenuPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [newCategory, setNewCategory] = useState('');
  const [draft, setDraft] = useState({ categoryId: '', name: '', price: '', isVeg: true });

  function fail(err: unknown) {
    setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong' });
  }

  function succeed(text: string) {
    setNotice({ type: 'ok', text });
  }

  async function load() {
    const list = await apiFetch<Category[]>('/menu');
    setCategories(list);
    setDraft((prev) => ({ ...prev, categoryId: prev.categoryId || list[0]?.id || '' }));
  }

  useEffect(() => {
    setCanEdit(canManageRestaurant(getStoredUser()?.role));
    load().catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await apiFetch('/menu/categories', { method: 'POST', body: JSON.stringify({ name: newCategory }) });
      setNewCategory('');
      succeed('Category added.');
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await apiFetch('/menu/items', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: draft.categoryId,
          name: draft.name,
          price: Number(draft.price),
          isVeg: draft.isVeg,
        }),
      });
      setDraft((prev) => ({ ...prev, name: '', price: '' }));
      succeed('Item added.');
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function toggleAvailable(item: Item) {
    try {
      await apiFetch(`/menu/items/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: !item.isAvailable }),
      });
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function changePrice(item: Item) {
    const input = window.prompt(`New price for ${item.name} (in ₹)`, (item.pricePaise / 100).toString());
    if (input === null) return;
    const price = Number(input);
    if (!Number.isFinite(price) || price < 1) {
      fail(new Error('Enter a price of at least ₹1'));
      return;
    }
    try {
      await apiFetch(`/menu/items/${item.id}`, { method: 'PATCH', body: JSON.stringify({ price }) });
      succeed('Price updated.');
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function removeItem(item: Item) {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    try {
      await apiFetch(`/menu/items/${item.id}`, { method: 'DELETE' });
      succeed('Item deleted.');
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function removeCategory(category: Category) {
    if (!window.confirm(`Delete the category ${category.name}?`)) return;
    try {
      await apiFetch(`/menu/categories/${category.id}`, { method: 'DELETE' });
      succeed('Category deleted.');
      await load();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <section className="max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="sv-title">Digital Menu</h1>
          <p className="sv-subtitle">Prices and availability update instantly for guests who open the menu.</p>
        </div>
        {canEdit && (
          <Link href="/dashboard/menu/import" className="sv-btn sv-btn-ghost min-h-11">
            Import from photo
          </Link>
        )}
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      {canEdit && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={addCategory} className="sv-kpi flex flex-col gap-3 p-4 sm:flex-row sm:p-5">
            <input
              required
              minLength={2}
              placeholder="New category, e.g. Coffee"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              className="sv-input min-h-11 flex-1"
            />
            <button className="sv-btn min-h-11 w-full sm:w-auto">Add category</button>
          </form>

          <form onSubmit={addItem} className="sv-kpi grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            <select
              value={draft.categoryId}
              onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
              className="sv-input min-h-11"
              disabled={categories.length === 0}
            >
              {categories.length === 0 && <option value="">Add a category first</option>}
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              required
              minLength={2}
              placeholder="Item name"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="sv-input min-h-11"
            />
            <input
              required
              type="number"
              min={1}
              step="0.01"
              placeholder="Price in ₹"
              value={draft.price}
              onChange={(e) => setDraft({ ...draft, price: e.target.value })}
              className="sv-input min-h-11"
            />
            <label className="flex items-center gap-2 text-sm text-[#f7d6dc]">
              <input
                type="checkbox"
                checked={draft.isVeg}
                onChange={(e) => setDraft({ ...draft, isVeg: e.target.checked })}
                className="accent-[#e07a94]"
              />
              Vegetarian
            </label>
            <button disabled={categories.length === 0} className="sv-btn min-h-11 sm:col-span-2">
              Add item
            </button>
          </form>
        </div>
      )}

      {categories.length === 0 && <p className="text-[#e7b9c5]">No menu yet.</p>}

      <div className="space-y-6">
        {categories.map((category) => (
          <div key={category.id} className="sv-light p-4 sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="sv-heading-light">{category.name}</h2>
              {canEdit && category.items.length === 0 && (
                <button onClick={() => removeCategory(category)} className="text-sm font-medium text-[#b23c59] underline">
                  Delete category
                </button>
              )}
            </div>

            {category.items.length === 0 && <p className="text-sm text-[#806a72]">No items yet.</p>}

            <ul className="sv-divide">
              {category.items.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className={item.isAvailable ? '' : 'opacity-50'}>
                    <p className="font-semibold text-[#35131f]">
                      <span
                        className={`mr-2 inline-block h-2.5 w-2.5 rounded-full border ${
                          item.isVeg ? 'border-[#16a34a] bg-[#16a34a]' : 'border-[#b23c59] bg-[#b23c59]'
                        }`}
                        title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                      />
                      {item.name}
                    </p>
                    {item.description && <p className="text-sm text-[#806a72]">{item.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mr-2 font-semibold text-[#8e2b44]">{rupees(item.pricePaise)}</span>
                    {canEdit && (
                      <>
                        <button onClick={() => toggleAvailable(item)} className="sv-btn sv-btn-outline min-h-11 py-2 text-sm">
                          {item.isAvailable ? 'Mark sold out' : 'Mark available'}
                        </button>
                        <button onClick={() => changePrice(item)} className="sv-btn sv-btn-outline min-h-11 py-2 text-sm">
                          Price
                        </button>
                        <button onClick={() => removeItem(item)} className="sv-btn min-h-11 py-2 text-sm">
                          Delete
                        </button>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
