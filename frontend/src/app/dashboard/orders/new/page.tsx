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

type Step = 'table' | 'items' | 'review' | 'sent';

const STEP_LABELS = ['Choose table', 'Add items', 'Send to kitchen'];
const STEP_NUMBER: Record<Step, number> = { table: 0, items: 1, review: 2, sent: 2 };

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function NewOrderPage() {
  const [seated, setSeated] = useState<SeatedTable[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [requests, setRequests] = useState<AssistRow[]>([]);
  const [tableId, setTableId] = useState('');
  const [step, setStep] = useState<Step>('table');
  const [lines, setLines] = useState<Line[]>([]);
  const [prefilled, setPrefilled] = useState('');
  const [note, setNote] = useState('');
  const [idemKey, setIdemKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get('tableId');
    if (fromUrl) {
      setTableId(fromUrl);
      setStep('items');
    }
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

  // The guest's waiting order request for the chosen table, if there is one.
  const guestCart = useMemo(() => {
    if (!tableId) return null;
    return (
      requests.find(
        (r) =>
          r.type === 'ORDER_REQUEST' &&
          r.tableSession.table.id === tableId &&
          (r.status === 'OPEN' || r.status === 'ACKNOWLEDGED'),
      ) ?? null
    );
  }, [tableId, requests]);

  // When a table is chosen, start from the guest's cart if one is waiting. This runs once per table.
  useEffect(() => {
    if (!tableId || categories.length === 0 || prefilled === tableId) return;
    setLines(
      (guestCart?.cart ?? []).map((c) => ({
        menuItemId: c.menuItemId,
        name: c.name,
        quantity: c.quantity,
        pricePaise: prices.get(c.menuItemId) ?? 0,
      })),
    );
    setPrefilled(tableId);
  }, [tableId, guestCart, categories, prefilled, prices]);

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

  function pickTable(id: string) {
    setTableId(id);
    setStep('items');
  }

  const qtyOf = (id: string) => lines.find((l) => l.menuItemId === id)?.quantity ?? 0;
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0);
  const seatedNow = seated.find((s) => s.tableId === tableId);
  const chosenName = seatedNow?.tableName ?? '';

  async function send() {
    if (!tableId || lines.length === 0) return;
    setBusy(true);
    setError('');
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
      setStep('sent');
      apiFetch<AssistRow[]>('/assist').then(setRequests).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not place the order. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function startAnother() {
    setTableId('');
    setPrefilled('');
    setNote('');
    setStep('table');
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-28 md:pb-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">New order</h1>
          <p className="sv-subtitle">Three steps: choose the table, add the items, send to the kitchen.</p>
        </div>
        <Link href="/dashboard/orders" className="sv-btn-light rounded-full px-4 py-2 text-xs">
          Back to orders
        </Link>
      </div>

      {/* Step indicator */}
      <ol className="grid grid-cols-3 gap-2" aria-label="Order steps">
        {STEP_LABELS.map((label, i) => {
          const current = STEP_NUMBER[step];
          const done = i < current || step === 'sent';
          const active = i === current && step !== 'sent';
          return (
            <li
              key={label}
              className={`rounded-xl px-3 py-2 text-center text-xs font-semibold ${
                active ? 'bg-[#8e2b44] text-white' : done ? 'bg-[#f0c5d0] text-[#8e2b44]' : 'bg-white/10 text-[#e7b9c5]'
              }`}
            >
              {i + 1}. {label}
            </li>
          );
        })}
      </ol>

      {error && <p className="sv-error">{error}</p>}

      {/* Step 1: table */}
      {step === 'table' && (
        <section className="space-y-3">
          <p className="text-lg font-semibold text-white">Which table is this order for?</p>
          {seated.length === 0 && (
            <div className="sv-light p-5 text-sm text-[#806a72]">
              No guest is seated right now. Ask the guest to scan the table QR code, then come back here.
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {seated.map((s) => {
              const waiting = requests.some(
                (r) =>
                  r.type === 'ORDER_REQUEST' &&
                  r.tableSession.table.id === s.tableId &&
                  (r.status === 'OPEN' || r.status === 'ACKNOWLEDGED'),
              );
              return (
                <button
                  key={s.tableId}
                  type="button"
                  onClick={() => pickTable(s.tableId)}
                  className="sv-light flex min-h-20 flex-col justify-center gap-1 p-4 text-left"
                >
                  <span className="text-lg font-bold text-[#35131f]">Table {s.tableName}</span>
                  <span className="text-sm text-[#806a72]">{s.guestName}</span>
                  {waiting && <span className="text-xs font-semibold text-[#b23c59]">Guest has an order ready</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Step 2: items */}
      {step === 'items' && (
        <>
          <div className="sv-light flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="text-sm text-[#35131f]">
              Table <span className="font-semibold">{chosenName || '—'}</span>
              {seatedNow && <span className="text-[#806a72]"> · {seatedNow.guestName}</span>}
            </p>
            <button type="button" onClick={() => setStep('table')} className="text-sm text-[#8e2b44] underline">
              Change table
            </button>
          </div>

          {guestCart && lines.length > 0 && (
            <p className="sv-ok">The guest&apos;s order is filled in below. Change anything you need before sending.</p>
          )}
          {!seatedNow && tableId && (
            <p className="sv-error">No guest is seated at this table. Ask the guest to scan the QR code.</p>
          )}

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
                                type="button"
                                onClick={() => setQty(item.id, n - 1)}
                                disabled={n === 0}
                                aria-label={`Remove one ${item.name}`}
                                className="grid h-10 w-10 place-items-center rounded-full border border-[#8e2b44] text-[#8e2b44] disabled:opacity-40"
                              >
                                −
                              </button>
                              <span className="w-5 text-center text-sm font-semibold text-[#35131f]">{n}</span>
                              <button
                                type="button"
                                onClick={() => setQty(item.id, n + 1)}
                                aria-label={`Add one ${item.name}`}
                                className="grid h-10 w-10 place-items-center rounded-full bg-[#b23c59] text-white"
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

            <aside className="sv-light hidden h-fit space-y-3 p-5 md:block">
              <p className="sv-heading-light">Your order</p>
              <p className="text-sm text-[#806a72]">{itemCount} item{itemCount === 1 ? '' : 's'}</p>
              <p className="flex justify-between text-sm font-semibold text-[#35131f]">
                <span>Total</span>
                <span>{rupees(total)}</span>
              </p>
              <button
                type="button"
                onClick={() => setStep('review')}
                disabled={lines.length === 0}
                className="sv-btn w-full disabled:opacity-50"
              >
                Review order
              </button>
            </aside>
          </div>

          {/* Phone: a bar that always shows the next step */}
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#2a0b15] p-3 md:hidden" style={{ paddingBottom: 'max(12px, env(safe-area-inset-bottom))' }}>
            <button
              type="button"
              onClick={() => setStep('review')}
              disabled={lines.length === 0}
              className="sv-btn flex min-h-[52px] w-full items-center justify-between px-5 py-3 text-base disabled:opacity-50"
            >
              <span>Review order · {itemCount} item{itemCount === 1 ? '' : 's'}</span>
              <span>{rupees(total)}</span>
            </button>
          </div>
        </>
      )}

      {/* Step 3: review and send */}
      {step === 'review' && (
        <section className="sv-light mx-auto max-w-xl space-y-4 p-5 sm:p-6">
          <div>
            <p className="sv-heading-light">Check the order for Table {chosenName}</p>
            <p className="text-sm text-[#806a72]">Once sent, the kitchen gets it straight away.</p>
          </div>

          <ul className="space-y-2 border-y border-[#e7b9c5] py-3">
            {lines.map((l) => (
              <li key={l.menuItemId} className="flex items-center justify-between gap-2 text-sm text-[#35131f]">
                <span className="min-w-0 truncate">
                  <span className="font-semibold">{l.quantity} ×</span> {l.name}
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQty(l.menuItemId, l.quantity - 1)}
                    aria-label={`Remove one ${l.name}`}
                    className="grid h-9 w-9 place-items-center rounded-full border border-[#8e2b44] text-[#8e2b44]"
                  >
                    −
                  </button>
                  <button
                    type="button"
                    onClick={() => setQty(l.menuItemId, l.quantity + 1)}
                    aria-label={`Add one ${l.name}`}
                    className="grid h-9 w-9 place-items-center rounded-full bg-[#b23c59] text-white"
                  >
                    +
                  </button>
                </span>
              </li>
            ))}
          </ul>

          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the kitchen (optional), e.g. less spicy"
            maxLength={200}
            className="sv-input-light"
          />

          <p className="flex justify-between text-base font-semibold text-[#35131f]">
            <span>Total</span>
            <span>{rupees(total)}</span>
          </p>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setStep('items')} className="sv-btn-light min-h-12 rounded-xl">
              Add more items
            </button>
            <button
              type="button"
              onClick={send}
              disabled={busy || lines.length === 0 || !seatedNow}
              className="sv-btn min-h-12 disabled:opacity-50"
            >
              {busy ? 'Sending…' : 'Send to kitchen'}
            </button>
          </div>
        </section>
      )}

      {/* Step 4: sent */}
      {step === 'sent' && (
        <section className="sv-light mx-auto max-w-xl space-y-4 p-6 text-center">
          <p className="sv-heading-light">Order sent to the kitchen</p>
          <p className="text-sm text-[#806a72]">You will see it on the orders screen. We will tell you when it is ready.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <button type="button" onClick={startAnother} className="sv-btn min-h-12">
              Take another order
            </button>
            <Link href="/dashboard/orders" className="sv-btn-light flex min-h-12 items-center justify-center rounded-xl">
              Go to orders
            </Link>
          </div>
        </section>
      )}
    </div>
  );
}
