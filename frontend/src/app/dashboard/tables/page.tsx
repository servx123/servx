'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type Outlet = { id: string; name: string };
type TableRow = {
  id: string;
  name: string;
  outlet: { name: string };
  qrTokens: { id: string; createdAt: string }[];
};
type QrResult = {
  table: { id: string; name: string };
  url: string;
  qrDataUrl: string;
};
type Notice = { type: 'ok' | 'error'; text: string };

export default function TablesPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState('');
  const [tables, setTables] = useState<TableRow[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [newName, setNewName] = useState('');
  const [shown, setShown] = useState<Record<string, QrResult>>({});
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  function fail(err: unknown) {
    setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong' });
  }

  async function loadTables(selectedOutletId: string) {
    setTables(await apiFetch<TableRow[]>(`/tables?outletId=${selectedOutletId}`));
  }

  useEffect(() => {
    setCanEdit(canManageRestaurant(getStoredUser()?.role));
    apiFetch<Outlet[]>('/outlets')
      .then((list) => {
        setOutlets(list);
        if (list.length > 0) setOutletId(list[0].id);
      })
      .catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!outletId) return;
    setShown({});
    setMenuFor(null);
    loadTables(outletId).catch(fail);
  }, [outletId]);

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await apiFetch('/tables', {
        method: 'POST',
        body: JSON.stringify({ name: newName, outletId }),
      });
      setNewName('');
      setNotice({ type: 'ok', text: 'Table added. Generate its QR when you are ready.' });
      await loadTables(outletId);
    } catch (err) {
      fail(err);
    }
  }

  // Generate (first time) or Rotate (replaces the QR and stops the old one).
  async function createQr(table: TableRow, rotating: boolean) {
    setMenuFor(null);
    setBusyId(table.id);
    try {
      const result = await apiFetch<QrResult>(`/tables/${table.id}/qr`, { method: 'POST' });
      setShown((s) => ({ ...s, [table.id]: result }));
      setNotice({
        type: 'ok',
        text: rotating
          ? `QR for ${table.name} was rotated. The old QR no longer works. Print the new one.`
          : `QR created for ${table.name}. It stays the same, so you can show or download it anytime.`,
      });
      await loadTables(outletId);
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  async function showQr(table: TableRow) {
    setBusyId(table.id);
    try {
      const result = await apiFetch<QrResult>(`/tables/${table.id}/qr`);
      setShown((s) => ({ ...s, [table.id]: result }));
    } catch (err) {
      fail(err);
    } finally {
      setBusyId(null);
    }
  }

  function hideQr(tableId: string) {
    setShown((s) => {
      const next = { ...s };
      delete next[tableId];
      return next;
    });
  }

  function rotate(table: TableRow) {
    if (!window.confirm(`Rotate QR for ${table.name}? The current QR will stop working.`)) return;
    createQr(table, true);
  }

  async function remove(table: TableRow) {
    setMenuFor(null);
    if (!window.confirm(`Delete table ${table.name}? Its QR will stop working.`)) return;
    try {
      await apiFetch(`/tables/${table.id}`, { method: 'DELETE' });
      hideQr(table.id);
      setNotice({ type: 'ok', text: 'Table deleted.' });
      await loadTables(outletId);
    } catch (err) {
      fail(err);
    }
  }

  return (
    <section className="max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="sv-title">QR &amp; Tables</h1>
          <p className="sv-subtitle">Each table gets a QR code. Guests scan it to open your menu and services.</p>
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

      {canEdit && outletId && (
        <form onSubmit={handleAdd} className="sv-kpi flex flex-col gap-3 p-4 sm:flex-row sm:p-5">
          <input
            required
            maxLength={40}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Table name or number, e.g. T1"
            className="sv-input min-h-11 flex-1"
          />
          <button className="sv-btn min-h-11 w-full sm:w-auto">Add table</button>
        </form>
      )}

      <div className="sv-light p-6">
        {tables.length === 0 && <p className="text-sm text-[#806a72]">No tables in this outlet yet.</p>}

        <ul className="sv-divide">
          {tables.map((table) => {
            const hasQr = table.qrTokens.length > 0;
            const open = shown[table.id];
            const busy = busyId === table.id;
            return (
              <li key={table.id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div>
                  <p className="font-semibold text-[#35131f]">Table {table.name}</p>
                  <p className="text-sm text-[#806a72]">{hasQr ? 'QR active' : 'No QR yet'}</p>
                </div>

                {canEdit && (
                  <div className="relative flex items-center gap-2">
                    {hasQr ? (
                      <button
                        onClick={() => (open ? hideQr(table.id) : showQr(table))}
                        disabled={busy}
                        className="sv-btn min-h-11 py-2 text-sm"
                      >
                        {busy ? 'Loading…' : open ? 'Hide QR' : 'Show QR'}
                      </button>
                    ) : (
                      <button onClick={() => createQr(table, false)} disabled={busy} className="sv-btn min-h-11 py-2 text-sm">
                        {busy ? 'Creating…' : 'Generate QR'}
                      </button>
                    )}

                    <button
                      onClick={() => setMenuFor(menuFor === table.id ? null : table.id)}
                      aria-label={`More options for table ${table.name}`}
                      className="grid h-11 w-11 place-items-center rounded-full border border-[#8e2b44] text-lg leading-none text-[#8e2b44]"
                    >
                      ⋮
                    </button>

                    {menuFor === table.id && (
                      <div className="absolute right-0 top-11 z-10 w-44 overflow-hidden rounded-xl bg-white shadow-xl">
                        {hasQr && (
                          <button
                            onClick={() => rotate(table)}
                            className="block w-full px-4 py-3 text-left text-sm text-[#35131f] hover:bg-[#fbe4ea]"
                          >
                            Rotate QR
                          </button>
                        )}
                        <button
                          onClick={() => remove(table)}
                          className="block w-full px-4 py-3 text-left text-sm text-[#8e2b44] hover:bg-[#fbe4ea]"
                        >
                          Delete table
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {open && (
                  <div className="flex basis-full flex-col gap-5 rounded-xl bg-white/40 p-4 sm:flex-row">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={open.qrDataUrl}
                      alt={`QR code for ${table.name}`}
                      className="h-56 w-56 max-w-full rounded-xl bg-white p-2"
                    />
                    <div className="space-y-3">
                      <p className="break-all text-sm text-[#806a72]">{open.url}</p>
                      <a
                        href={open.qrDataUrl}
                        download={`servx-table-${table.name}.png`}
                        className="sv-btn inline-flex min-h-11 items-center"
                      >
                        Download QR (PNG)
                      </a>
                      <p className="sv-desc-light">
                        This QR is permanent. It stays the same until you rotate it.
                      </p>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
