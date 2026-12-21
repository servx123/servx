'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

const ROLES = ['OWNER', 'MANAGER', 'WAITER', 'KITCHEN', 'SUPPORT'] as const;
type Role = (typeof ROLES)[number];

type Staff = {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: Role;
  isActive: boolean;
  outlet: { id: string; name: string } | null;
};
type Outlet = { id: string; name: string };
type Notice = { type: 'ok' | 'error'; text: string };

export default function StaffPage() {
  const [staff, setStaff] = useState<Staff[]>([]);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [canEdit, setCanEdit] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [created, setCreated] = useState<{ username: string; password: string } | null>(null);
  const [code, setCode] = useState('');
  const [form, setForm] = useState({ name: '', username: '', email: '', role: 'WAITER' as Role, outletId: '' });
  const defaultsRef = useRef<{ role: Role; outletId: string }>({ role: 'WAITER', outletId: '' });

  function fail(err: unknown) {
    setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Something went wrong' });
  }

  async function load() {
    const [staffList, outletList] = await Promise.all([
      apiFetch<Staff[]>('/staff'),
      apiFetch<Outlet[]>('/outlets'),
    ]);
    setStaff(staffList);
    setOutlets(outletList);
  }

  useEffect(() => {
    const user = getStoredUser();
    setCanEdit(canManageRestaurant(user?.role));
    setIsOwner(user?.role === 'OWNER');
    setCurrentUserId(user?.id ?? null);
    load().catch(fail);
    apiFetch<{ code: string }>('/staff/code').then((r) => setCode(r.code)).catch(() => {});
    apiFetch<{ defaultStaffRole: string | null; defaultOutletId: string | null }>('/organizations/me')
      .then((org) => {
        const d = { role: (org.defaultStaffRole as Role) ?? 'WAITER', outletId: org.defaultOutletId ?? '' };
        defaultsRef.current = d;
        setForm((f) => ({ ...f, role: d.role, outletId: d.outletId }));
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      const result = await apiFetch<{ staff: Staff; temporaryPassword: string }>('/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          username: form.username,
          email: form.email || undefined,
          role: form.role,
          outletId: form.outletId || undefined,
        }),
      });
      setCreated({ username: result.staff.username ?? form.username, password: result.temporaryPassword });
      setForm({ name: '', username: '', email: '', role: defaultsRef.current.role, outletId: defaultsRef.current.outletId });
      setNotice({ type: 'ok', text: 'Staff member added.' });
      await load();
    } catch (err) {
      fail(err);
    }
  }

  async function updateStaff(id: string, body: Record<string, unknown>) {
    try {
      await apiFetch(`/staff/${id}`, { method: 'PATCH', body: JSON.stringify(body) });
      setNotice({ type: 'ok', text: 'Staff updated.' });
      await load();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <section className="max-w-5xl space-y-8">
      <div>
        <h1 className="sv-title">Staff</h1>
        <p className="sv-subtitle">Add team members, choose their role, and assign them to an outlet.</p>
      </div>

      {code && (
        <div className="sv-light flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div>
            <p className="text-sm text-[#806a72]">Business code for staff sign-in</p>
            <p className="text-2xl font-bold tracking-[0.3em] text-[#35131f]">{code}</p>
          </div>
          <p className="text-sm text-[#806a72]">
            Every staff member enters this same code with their username. Each one is assigned to an outlet below.
          </p>
        </div>
      )}

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      {created && (
        <div className="sv-light p-4 sm:p-5">
          <p className="sv-heading-light">Share these login details now. The password won&apos;t be shown again.</p>
          <p className="mt-2 font-mono text-sm text-[#35131f]">
            Username: {created.username}
            <br />
            Temporary password: {created.password}
          </p>
          <button onClick={() => setCreated(null)} className="mt-3 min-h-11 text-sm font-medium text-[#b23c59] underline">
            Got it, hide this
          </button>
        </div>
      )}

      {canEdit && (
        <form onSubmit={handleCreate} className="sv-kpi grid gap-3 p-4 sm:grid-cols-6 sm:p-5">
          <input
            required
            minLength={2}
            placeholder="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="sv-input min-h-11"
          />
          <input
            required
            minLength={3}
            placeholder="Username (for login)"
            value={form.username}
            onChange={(e) => setForm({ ...form, username: e.target.value })}
            className="sv-input min-h-11"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="sv-input min-h-11"
          />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className="sv-input min-h-11">
            {ROLES.filter((r) => r !== 'OWNER' || isOwner).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <select value={form.outletId} onChange={(e) => setForm({ ...form, outletId: e.target.value })} className="sv-input min-h-11">
            <option value="">All outlets</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <button className="sv-btn min-h-11 w-full sm:w-auto">Add staff</button>
        </form>
      )}

      <div className="sv-light p-4 sm:p-6">
        {staff.length === 0 && <p className="text-sm text-[#806a72]">No staff yet.</p>}

        <ul className="sv-divide">
          {staff.map((member) => {
            const isSelf = member.id === currentUserId;
            return (
              <li key={member.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
                <div className={`min-w-0 break-words ${member.isActive ? '' : 'opacity-50'}`}>
                  <p className="font-semibold text-[#35131f]">
                    {member.name} {isSelf && <span className="text-xs font-normal text-[#806a72]">(you)</span>}
                  </p>
                  <p className="text-sm text-[#806a72]">
                    Username: {member.username ?? 'not set'}
                    {member.email ? ` · ${member.email}` : ''}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap sm:items-center">
                  <select
                    disabled={!canEdit || isSelf || (member.role === 'OWNER' && !isOwner)}
                    value={member.role}
                    onChange={(e) => updateStaff(member.id, { role: e.target.value })}
                    className="sv-input-light min-h-11 w-full py-1.5 sm:w-auto"
                  >
                    {ROLES.filter((r) => r !== 'OWNER' || isOwner || member.role === 'OWNER').map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>

                  <select
                    disabled={!canEdit}
                    value={member.outlet?.id ?? ''}
                    onChange={(e) => updateStaff(member.id, { outletId: e.target.value || null })}
                    className="sv-input-light min-h-11 w-full py-1.5 sm:w-auto"
                  >
                    <option value="">All outlets</option>
                    {outlets.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>

                  {canEdit && !isSelf && (
                    <button onClick={() => updateStaff(member.id, { isActive: !member.isActive })} className="sv-btn sv-btn-outline min-h-11 w-full text-sm sm:w-auto">
                      {member.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
