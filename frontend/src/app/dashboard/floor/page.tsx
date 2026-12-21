'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { useStaffLive } from '@/lib/live';

type Outlet = { id: string; name: string };
type TableRow = { id: string; name: string };
type Seated = { tableId: string; tableName: string; guestName: string };
type Order = { id: string; status: string; tableSession: { table: { name: string } } };
type AssistRow = {
  id: string;
  type: string;
  status: string;
  tableSession: { table: { id: string; name: string } };
};

type TableState = 'help' | 'bill' | 'ready' | 'cart' | 'seated' | 'free';

// The one thing to do next at each table, most urgent first.
const STATE_INFO: Record<TableState, { label: string; tone: string; order: number }> = {
  help: { label: 'Guest needs help', tone: 'bg-[#b23c59] text-white', order: 0 },
  bill: { label: 'Bill requested', tone: 'bg-[#b23c59] text-white', order: 1 },
  ready: { label: 'Food ready to serve', tone: 'bg-[#8e2b44] text-white', order: 2 },
  cart: { label: "Guest's list waiting", tone: 'bg-[#f0c5d0] text-[#8e2b44]', order: 3 },
  seated: { label: 'Occupied', tone: 'bg-white/15 text-white', order: 4 },
  free: { label: 'Free', tone: 'bg-white/5 text-[#e7b9c5]', order: 5 },
};

export default function FloorPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState('');
  const [tables, setTables] = useState<TableRow[]>([]);
  const [seated, setSeated] = useState<Seated[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [requests, setRequests] = useState<AssistRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadOutlets = useCallback(() => {
    apiFetch<Outlet[]>('/outlets')
      .then((list) => {
        setOutlets(list);
        setOutletId((current) => current || list[0]?.id || '');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  const load = useCallback(() => {
    if (!outletId) return;
    Promise.all([
      apiFetch<TableRow[]>(`/tables?outletId=${outletId}`),
      apiFetch<Seated[]>('/orders/tables'),
      apiFetch<Order[]>('/orders'),
      apiFetch<AssistRow[]>('/assist'),
    ])
      .then(([t, s, o, r]) => {
        setTables(t);
        setSeated(s);
        setOrders(o);
        setRequests(r);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, [outletId]);

  useEffect(() => {
    loadOutlets();
  }, [loadOutlets]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  useStaffLive(load);

  async function markServed(orderId: string) {
    setBusyId(orderId);
    try {
      await apiFetch(`/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'SERVED' }) });
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not mark the order served');
    } finally {
      setBusyId(null);
    }
  }

  // Works out the one state that matters most for each table.
  function stateFor(table: TableRow): { state: TableState; seat?: Seated; order?: Order; request?: AssistRow } {
    const seat = seated.find((s) => s.tableId === table.id);
    const open = requests.filter((r) => r.status === 'OPEN' && r.tableSession.table.id === table.id);
    const help = open.find((r) => r.type !== 'ORDER_REQUEST' && !/BILL/.test(r.type));
    const bill = open.find((r) => /BILL/.test(r.type));
    const cart = requests.find(
      (r) =>
        r.type === 'ORDER_REQUEST' &&
        r.tableSession.table.id === table.id &&
        (r.status === 'OPEN' || r.status === 'ACKNOWLEDGED'),
    );
    const order = orders.find((o) => o.status === 'READY' && o.tableSession.table.name === table.name);
    if (help) return { state: 'help', seat, request: help };
    if (bill) return { state: 'bill', seat, request: bill };
    if (order) return { state: 'ready', seat, order };
    if (cart) return { state: 'cart', seat, request: cart };
    if (seat) return { state: 'seated', seat };
    return { state: 'free' };
  }

  const cards = tables
    .map((table) => ({ table, ...stateFor(table) }))
    .sort((a, b) => STATE_INFO[a.state].order - STATE_INFO[b.state].order || a.table.name.localeCompare(b.table.name, undefined, { numeric: true }));
  const needsYou = cards.filter((c) => STATE_INFO[c.state].order <= 3).length;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">Floor</h1>
          <p className="sv-subtitle">
            {needsYou > 0
              ? `${needsYou} table${needsYou === 1 ? '' : 's'} need you now. Start at the top.`
              : 'Nothing needs you right now.'}
          </p>
        </div>
        {outlets.length > 1 && (
          <select value={outletId} onChange={(e) => setOutletId(e.target.value)} className="sv-input min-h-11">
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && <p className="sv-error">{error}</p>}
      {tables.length === 0 && !error && (
        <div className="sv-light p-6 text-sm text-[#806a72]">No tables yet. The owner or manager adds them under Tables &amp; QR.</div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ table, state, seat, order }) => {
          const info = STATE_INFO[state];
          const busy = order ? busyId === order.id : false;
          return (
            <div key={table.id} className="sv-light flex min-h-44 flex-col justify-between gap-3 p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-xl font-bold text-[#35131f]">Table {table.name}</p>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${info.tone}`}>{info.label}</span>
              </div>

              {seat && <p className="text-sm text-[#806a72]">{seat.guestName}</p>}
              {state === 'free' && <p className="text-sm text-[#806a72]">Guest scans the QR code to start.</p>}

              {state === 'help' && (
                <Link href="/dashboard/assist" className="sv-btn min-h-12 w-full text-base">
                  Answer guest
                </Link>
              )}
              {state === 'bill' && (
                <Link href="/dashboard/bills" className="sv-btn min-h-12 w-full text-base">
                  Open bill
                </Link>
              )}
              {state === 'ready' && order && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => markServed(order.id)}
                  className="sv-btn min-h-12 w-full text-base disabled:opacity-60"
                >
                  {busy ? 'Saving…' : 'Mark as served'}
                </button>
              )}
              {state === 'cart' && (
                <Link href={`/dashboard/orders/new?tableId=${table.id}`} className="sv-btn min-h-12 w-full text-base">
                  Review guest&apos;s order
                </Link>
              )}
              {state === 'seated' && (
                <Link
                  href={`/dashboard/orders/new?tableId=${table.id}`}
                  className="sv-btn-light flex min-h-12 w-full items-center justify-center rounded-xl text-base"
                >
                  Take order
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
