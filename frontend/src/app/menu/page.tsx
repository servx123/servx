'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { GuestHomeLink } from '@/app/_components/GuestHomeLink';
import { apiFetch } from '@/lib/api';
import { loadGuest } from '@/lib/guest';

type MenuItem = { id: string; name: string; description: string | null; pricePaise: number; isVeg: boolean };
type Category = { id: string; name: string; items: MenuItem[] };
type Menu = { categories: Category[] };
type AssistRow = { id: string; type: string; status: string };

const CART_KEY = 'servx_cart';
const SENT_KEY = 'servx_cart_sent';
const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`;

export default function GuestMenuPage() {
  const [token, setToken] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  const [sent, setSent] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const guest = loadGuest();
    if (!guest) {
      setError('Scan the table QR code to open the menu.');
      return;
    }
    setToken(guest.token);
    try {
      setQty(JSON.parse(localStorage.getItem(CART_KEY) ?? '{}'));
      setSent(localStorage.getItem(SENT_KEY) === '1');
    } catch {
      // A damaged saved cart is ignored.
    }
    setLoaded(true);
    apiFetch<Menu>('/guest/menu', { headers: { Authorization: `Bearer ${guest.token}` } })
      .then(setMenu)
      .catch((e: Error) => setError(e.message));
  }, []);

  // Save the cart only after it has loaded, so the first empty render cannot wipe it.
  useEffect(() => {
    if (loaded) localStorage.setItem(CART_KEY, JSON.stringify(qty));
  }, [qty, loaded]);

  // When the waiter places the order, the request resolves and the cart clears for the next round.
  useEffect(() => {
    if (!token) return;
    const check = () =>
      apiFetch<AssistRow[]>('/guest/assist', { headers: { Authorization: `Bearer ${token}` } })
        .then((rows) => {
          const latest = rows.find((r) => r.type === 'ORDER_REQUEST');
          if (latest?.status === 'RESOLVED' && localStorage.getItem(SENT_KEY) === '1') {
            setQty({});
            setSent(false);
            localStorage.removeItem(SENT_KEY);
            setMessage('The waiter has placed your order. Add dishes again for your next round.');
          }
        })
        .catch(() => {});
    check();
    const timer = setInterval(check, 10000);
    return () => clearInterval(timer);
  }, [token]);

  const allItems = useMemo(() => menu?.categories.flatMap((c) => c.items) ?? [], [menu]);
  const lines = allItems
    .filter((i) => (qty[i.id] ?? 0) > 0)
    .map((i) => ({ menuItemId: i.id, name: i.name, pricePaise: i.pricePaise, quantity: qty[i.id] }));
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);
  const total = lines.reduce((sum, l) => sum + l.pricePaise * l.quantity, 0);

  function change(itemId: string, next: number) {
    setQty((q) => ({ ...q, [itemId]: Math.max(0, Math.min(20, next)) }));
    setMessage('');
  }

  async function callWaiter() {
    if (!token || lines.length === 0) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/guest/assist', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'ORDER_REQUEST',
          items: lines.map((l) => ({ menuItemId: l.menuItemId, quantity: l.quantity })),
          note: note.trim() || undefined,
        }),
      });
      localStorage.setItem(SENT_KEY, '1');
      setSent(true);
      setMessage('The waiter has your list. You can still change it before they place the order.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not reach the waiter. Try again.');
    } finally {
      setBusy(false);
    }
  }

  if (error && !menu) {
    return (
      <main className="mx-auto max-w-md p-6">
        <p className="sv-error">{error}</p>
        <div className="mt-4">
          <GuestHomeLink />
        </div>
      </main>
    );
  }

  if (!menu) {
    return <main className="mx-auto max-w-md p-6 text-sm text-[#e7b9c5]">Loading menu…</main>;
  }

  return (
    <main className="mx-auto max-w-md space-y-6 p-4 pb-72">
      <div className="flex items-center justify-between">
        <GuestHomeLink />
        <div className="flex gap-4">
          <Link href="/history" className="text-sm text-[#e07a94] underline">
            My orders
          </Link>
          <Link href="/bill" className="text-sm text-[#e07a94] underline">
            My bill
          </Link>
        </div>
      </div>

      <div className="sv-light p-5">
        <p className="text-xs uppercase tracking-widest text-[#806a72]">Our menu</p>
        <h1 className="sv-title mt-1">Menu</h1>
        <p className="mt-1 text-sm text-[#806a72]">Add dishes to your cart, then call the waiter to order.</p>
      </div>

      {message && <p className="sv-ok">{message}</p>}
      {error && <p className="sv-error">{error}</p>}

      {menu.categories.length === 0 && (
        <p className="text-sm text-[#e7b9c5]">The menu is not available right now.</p>
      )}

      {menu.categories.map((cat) => (
        <section key={cat.id} className="space-y-3">
          <h2 className="sv-heading-light">{cat.name}</h2>
          {cat.items.map((item) => {
            const n = qty[item.id] ?? 0;
            return (
              <div key={item.id} className="sv-light flex items-center justify-between gap-3 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#35131f]">
                    <span
                      className={`mr-1.5 inline-block h-2.5 w-2.5 rounded-full border ${
                        item.isVeg ? 'border-[#16a34a] bg-[#16a34a]' : 'border-[#b23c59] bg-[#b23c59]'
                      }`}
                      title={item.isVeg ? 'Vegetarian' : 'Non-vegetarian'}
                    />
                    {item.name}
                  </p>
                  {item.description && <p className="text-xs text-[#806a72]">{item.description}</p>}
                  <p className="mt-1 text-sm font-semibold text-[#8e2b44]">{rupees(item.pricePaise)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    onClick={() => change(item.id, n - 1)}
                    className="grid h-8 w-8 place-items-center rounded-full border border-[#8e2b44] text-[#8e2b44]"
                    aria-label={`Remove one ${item.name}`}
                  >
                    −
                  </button>
                  <span className="w-5 text-center text-sm font-semibold text-[#35131f]">{n}</span>
                  <button
                    onClick={() => change(item.id, n + 1)}
                    className="grid h-8 w-8 place-items-center rounded-full bg-[#b23c59] text-white"
                    aria-label={`Add one ${item.name}`}
                  >
                    +
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      ))}

      <div className="fixed inset-x-0 bottom-0 space-y-3 border-t border-[#8e2b44] bg-[#280a14] p-4 shadow-2xl">
        <div className="mx-auto flex max-w-md items-center justify-between text-sm text-white">
          <span>{count === 0 ? 'Your cart is empty' : `Cart · ${count} item${count > 1 ? 's' : ''}`}</span>
          <span className="font-semibold">{rupees(total)}</span>
        </div>
        {lines.length > 0 && (
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Note for the waiter (optional)"
            maxLength={200}
            className="sv-input"
          />
        )}
        <button onClick={callWaiter} disabled={busy || lines.length === 0} className="sv-btn w-full">
          {busy ? 'Sending…' : sent ? 'Update my order for the waiter' : 'Call waiter with my order'}
        </button>
        <p className="text-center text-xs text-[#e7b9c5]">
          Prefer to tell the waiter directly? <Link href="/assist" className="underline">Call the waiter</Link>
        </p>
      </div>
    </main>
  );
}
