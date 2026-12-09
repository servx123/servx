'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type KitchenMember = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: string;
  isActive: boolean;
  outlet: { id: string; name: string } | null;
};
type Outlet = { id: string; name: string };
type Notice = { type: 'ok' | 'error'; text: string };

export default function KitchenPage() {
  const [members, setMembers] = useState<KitchenMember[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [form, setForm] = useState({ name: '', username: '', email: '', outletId: '' });

  function fail(err: unknown) {
    setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong' });
  }

  async function load() {
    const [staffList, outletList] = await Promise.all([
      apiFetch<KitchenMember[]>('/staff'),
      apiFetch<Outlet[]>('/outlets'),
    ]);
    setMembers(staffList.filter((s) => s.role === 'KITCHEN'));
    setOutlets(outletList);
  }

  useEffect(() => {
    const user = getStoredUser();
    setCanEdit(canManageRestaurant(user?.role));
    load().catch(fail);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await apiFetch<{ staff: KitchenMember; temporaryPassword: string }>('/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          username: form.username,
          email: form.email || undefined,
          role: 'KITCHEN',
          outletId: form.outletId || undefined,
        }),
      });
      setCreated({ username: result.staff.username ?? form.username, password: result.temporaryPassword });
      setForm({ name: '', username: '', email: '', outletId: '' });
      setNotice({ type: 'ok', text: 'Kitchen member added.' });
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function setActive(id: string, isActive: boolean) {
    try {
      await apiFetch(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) });
      setNotice({ type: 'ok', text: isActive ? 'Kitchen member activated.' : 'Kitchen member deactivated.' });
      await load();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <section className="max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sv-title">Kitchen</h1>
          <p className="sv-subtitle">
            Add kitchen members. They sign in on the login page with their username and go straight to the kitchen screen.
          </p>
        </div>
        <Link href="/kitchen" className="sv-btn-light rounded-full px-4 py-2 text-xs">
          Open kitchen screen
        </Link>
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      {created && (
        <div className="sv-light p-5">
          <p className="sv-heading-light">Share these login details now. The password won&apos;t be shown again.</p>
          <p className="mt-2 font-mono text-sm text-[#35131f]">
            Username: {created.username}
            <br />
            Temporary password: {created.password}
          </p>
          <button onClick={() => setCreated(null)} className="mt-3 text-sm font-medium text-[#b23c59] underline">
            Got it, hide this
          </button>
        </div>
      )}

      {canEdit && (
        <form onSubmit={handleCreate} className="sv-kpi grid gap-3 p-5 sm:grid-cols-4">
          <input
            required
            minLength={2}
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="sv-input"
          />
          <input
            required
            minLength={3}
            placeholder="Username (for login)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="sv-input"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="sv-input"
          />
          <select value={form.outletId} onChange={(e) => setForm({ ...form, outletId: e.target.value })} className="sv-input">
            <option value="">All outlets</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button className="sv-btn sm:col-span-4">Add kitchen member</button>
        </form>
      )}

      <div className="sv-light p-6">
        {members.length === 0 && <p className="text-sm text-[#806a72]">No kitchen members yet.</p>}

        <ul className="sv-divide">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-4 py-4">
              <div className={member.isActive ? '' : 'opacity-50'}>
                <p className="font-semibold text-[#35131f]">{member.name}</p>
                <p className="text-sm text-[#806a72]">
                  Username: {member.username ?? 'not set'}
                  {member.outlet ? ` · ${member.outlet.name}` : ' · All outlets'}
                </p>
              </div>

              {canEdit && (
                <button onClick={() => setActive(member.id, !member.isActive)} className="sv-btn sv-btn-outline py-1.5 text-sm">
                  {member.isActive ? 'Deactivate' : 'Activate'}
                </button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
