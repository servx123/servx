'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type Outlet = { id: string; name: string; createdAt: string };
type Notice = { type: 'ok' | 'error'; text: string };

export default function OutletsPage() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [notice, setNotice] = useState<Notice | null>(null);

  function showError(err: unknown) {
    setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong' });
  }

  async function load() {
    try {
      setOutlets(await apiFetch<Outlet[]>('/outlets'));
    } catch (err) {
      showError(err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const user = getStoredUser();
    setCanEdit(canManageRestaurant(user?.role));
    setIsOwner(user?.role === 'OWNER');
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      await apiFetch('/outlets', { method: 'POST', body: JSON.stringify({ name: newName }) });
      setNewName('');
      setNotice({ type: 'ok', text: 'Outlet added.' });
      await load();
    } catch (err) {
      showError(err);
    }
  }

  async function handleRename(id: string) {
    try {
      await apiFetch(`/outlets/${id}`, { method: 'PATCH', body: JSON.stringify({ name: editName }) });
      setEditingId(null);
      setNotice({ type: 'ok', text: 'Outlet renamed.' });
      await load();
    } catch (err) {
      showError(err);
    }
  }

  async function handleDelete(outlet: Outlet) {
    if (!window.confirm(`Delete ${outlet.name}? Staff assigned to it will be unassigned.`)) return;
    try {
      await apiFetch(`/outlets/${outlet.id}`, { method: 'DELETE' });
      setNotice({ type: 'ok', text: 'Outlet deleted.' });
      await load();
    } catch (err) {
      showError(err);
    }
  }

  return (
    <section className="max-w-4xl space-y-8">
      <div>
        <h1 className="sv-title">Outlets</h1>
        <p className="sv-subtitle">Your branches. Each outlet can have its own tables and staff.</p>
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      {canEdit && (
        <form onSubmit={handleCreate} className="sv-kpi flex flex-col gap-3 p-4 sm:flex-row sm:p-5">
          <input
            required
            minLength={2}
            maxLength={80}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New outlet name"
            className="sv-input min-h-11 flex-1"
          />
          <button className="sv-btn min-h-11">Add outlet</button>
        </form>
      )}

      <div className="sv-light p-4 sm:p-6">
        {loading && <p className="text-sm text-[#806a72]">Loading outlets…</p>}
        {!loading && outlets.length === 0 && <p className="text-sm text-[#806a72]">No outlets yet.</p>}

        <ul className="sv-divide">
          {outlets.map((outlet) => (
            <li key={outlet.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              {editingId === outlet.id ? (
                <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:gap-3">
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} className="sv-input-light min-h-11 flex-1" />
                  <button onClick={() => handleRename(outlet.id)} className="sv-btn min-h-11 py-2">
                    Save
                  </button>
                  <button onClick={() => setEditingId(null)} className="sv-btn sv-btn-outline min-h-11 py-2">
                    Cancel
                  </button>
                </div>
              ) : (
                <>
                  <span className="font-semibold text-[#35131f]">{outlet.name}</span>
                  {canEdit && (
                    <div className="grid grid-cols-2 gap-2 sm:flex">
                      <button
                        onClick={() => {
                          setEditingId(outlet.id);
                          setEditName(outlet.name);
                        }}
                        className="sv-btn sv-btn-outline min-h-11 text-sm"
                      >
                        Rename
                      </button>
                      {isOwner && (
                        <button onClick={() => handleDelete(outlet)} className="sv-btn min-h-11 text-sm">
                          Delete
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
