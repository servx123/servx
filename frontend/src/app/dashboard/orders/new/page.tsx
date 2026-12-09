'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '@/lib/api';

type SeatedTable = { tableId: string; tableName: string; guestName: string };
type MenuItem = { id: string; name: string; pricePaise: number; isAvailable?: boolean };
type Category = { id: string; name: string; items: MenuItem[] };
type Line = { menuItemId: string; name: string; pricePaise: number; quantity: number };
type AssistRow = {
  id: string;
  type: string;
  status: string;
  cart: { menuItemId: string; name: string; quantity: number }[] | null;
  tableSession: { table: { id: string; name: string } };
};

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function NewOrderPage() {
  const [seated, setSeated] = useState<SeatedTable[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [requests, setRequests] = useState<AssistRow[]>([]);
  const [tableId, setTableId] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [prefilled, setPrefilled] = useState('');
  const [note, setNote] = useState('');
  const [idemKey, setIdemKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tableId');
    if (fromUrl) setTableId(fromUrl);
    Promise.all([
      apiFetch<SeatedTable[]>('/orders/tables'),
      apiFetch<Category[]>('/menu'),
      apiFetch<AssistRow[]>('/assist'),
    ])
      .then(([t, m, r]) => {
        setSeated(t);
        setCategories(m);
        setRequests(r);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  // Keep the open requests fresh every 10 seconds.
  useEffect(() => {
    const timer = setInterval(() => {
      apiFetch<AssistRow[]>('/assist').then(setRequests).catch(() => {});
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  const prices = useMemo(
    () => new Map(categories.flatMap((c) => c.items).map((i) => [i.id, i.pricePaise])),
    [categories],
  );

  // When a table is chosen, start from the guest's cart if one is waiting. This runs once per table.
  useEffect(() => {
    if (!tableId || categories.length === 0 || prefilled === tableId) return;
    const pending = requests.find(
      (r) =>
        r.type === 'ORDER_REQUEST' &&
        r.tableSession.table.id === tableId &&
        (r.status === 'OPEN' || r.status === 'ACKNOWLEDGED'),
    );
    setLines(
      (pending?.cart ?? []).map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        quantity: c.quantity,
        pricePaise: prices.get(c.menuItemId) ?? 0,
      })),
    );
    setPrefilled(tableId);
  }, [tableId, requests, categories, prefilled, prices]);

  function setQty(menuItemId: string, next: number) {
    setIdemKey(null);
    setLines((ls) => {
      if (next <= 0) return ls.filter((l) => l.menuItemId !== menuItemId);
      if (ls.some((l) => l.menuItemId === menuItemId)) {
        return ls.map((l) => (l.menuItemId === menuItemId ? { ...l, quantity: Math.min(20, next) } : l));
      }
      const item = categories.flatMap((c) => c.items).find((i) => i.id === menuItemId);
      if (!item) return ls;
      return [...ls, { menuItemId, name: item.name, pricePaise: item.pricePaise, quantity: Math.min(20, next) }];
    });
  }

  const qtyOf = (id: string) => lines.find((l) => l.menuItemId === id)?.quantity ?? 0;
  const total = lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0);
  const seatedNow = seated.find((s) => s.tableId === tableId);

  async function send() {
    if (!tableId || lines.length === 0) return;
    setBusy(true);
    setError('');
    setMessage('');
    // The same key is reused on a retry, so a double tap cannot create two orders.
    const key = idemKey ?? crypto.randomUUID();
    setIdemKey(key);
    try {
      await apiFetch('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          tableId,
          idempotencyKey: key,
          items: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
          note: note.trim() || undefined,
        }),
      });
      setLines([]);
      setNote('');
      setIdemKey(null);
      setMessage('Order sent to the kitchen.');
      apiFetch<AssistRow[]>('/assist').then(setRequests).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not place the order. Try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">New order</h1>
          <p className="sv-subtitle">Choose a seated table, check the items, then place the order.</p>
        </div>
        <Link href="/dashboard/orders" className="sv-btn-light rounded-full px-4 py-2 text-xs">
          Back to live orders
        </Link>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {message && <p className="sv-ok">{message}</p>}

      <div className="sv-light space-y-3 p-5">
        <label htmlFor="table" className="text-sm text-[#806a72]">
          Table
        </label>
        <select id="table" value={tableId} onChange={(e) => setTableId(e.target.value)} className="sv-input-light">
          <option value="">Choose a seated table</option>
          {seated.map((s) => (
            <option key={s.tableId} value={s.tableId}>
              {s.tableName} · {s.guestName}
            </option>
          ))}
        </select>
        {seated.length === 0 && (
          <p className="text-sm text-[#806a72]">No guest is seated right now. Ask the guest to scan the table QR code.</p>
        )}
        {tableId && !seatedNow && (
          <p className="text-sm text-[#8e2b44]">No guest is seated at this table. Ask the guest to scan the QR code.</p>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-[1fr_20rem]">
        <section className="space-y-5">
          {categories.map((cat) => (
            <div key={cat.id} className="space-y-2">
              <h2 className="sv-heading-light">{cat.name}</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {cat.items
                  .filter((i) => i.isAvailable !== false)
                  .map((item) => {
                    const n = qtyOf(item.id);
                    return (
                      <div key={item.id} className="sv-light flex items-center justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#35131f]">{item.name}</p>
                          <p className="text-xs text-[#806a72]">{rupees(item.pricePaise)}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setQty(item.id, n - 1)}
                            disabled={n === 0}
                            className="grid h-8 w-8 place-items-center rounded-full border border-[#8e2b44] text-[#8e2b44] disabled:opacity-40"
                          >
                            −
                          </button>
                          <span className="w-5 text-center text-sm font-semibold text-[#35131f]">{n}</span>
                          <button
                            onClick={() => setQty(item.id, n + 1)}
                            className="grid h-8 w-8 place-items-center rounded-full bg-[#b23c59] text-white"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </section>

        <aside className="sv-light h-fit space-y-4 p-5">
          <p className="sv-heading-light">Order</p>
          {lines.length === 0 && <p className="text-sm text-[#806a72]">No items yet.</p>}
          <ul className="space-y-2">
            {lines.map((l) => (
              <li key={l.menuItemId} className="flex items-center justify-between gap-2 text-sm text-[#35131f]">
                <span className="min-w-0 truncate">{l.name}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => setQty(l.menuItemId, l.quantity - 1)}
                    className="grid h-7 w-7 place-items-center rounded-full border border-[#8e2b44] text-[#8e2b44]"
                  >
                    −
                  </button>
                  {l.quantity}
                  <button
                    onClick={() => setQty(l.menuItemId, l.quantity + 1)}
                    className="grid h-7 w-7 place-items-center rounded-full bg-[#b23c59] text-white"
                  >
                    +
                  </button>
                  <button onClick={() => setQty(l.menuItemId, 0)} className="text-xs text-[#8e2b44] underline">
                    Remove
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the kitchen (optional)"
            maxLength={200}
            className="sv-input-light"
          />
          <p className="flex justify-between text-sm font-semibold text-[#35131f]">
            <span>Total</span>
            <span>{rupees(total)}</span>
          </p>
          <button onClick={send} disabled={busy || lines.length === 0 || !seatedNow} className="sv-btn w-full">
            {busy ? 'Placing…' : 'Place order'}
          </button>
        </aside>
      </div>
    </div>
  );
}
