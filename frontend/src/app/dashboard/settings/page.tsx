'use client';

import { FormEvent, useEffect, useState } from 'react';
import { apiFetch, USER_KEY } from '@/lib/api';
import { canManageRestaurant, getStoredUser } from '@/lib/session';

type Notice = { type: 'ok' | 'error'; text: string };

export default function SettingsPage() {
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [business, setBusiness] = useState({ phone: '', addressLine: '', gstNumber: '' });
  const [savingBusiness, setSavingBusiness] = useState(false);
  const [team, setTeam] = useState({ role: 'WAITER', outletId: '' });
  const [outlets, setOutlets] = useState<{ id: string; name: string }[]>([]);
  const [savingTeam, setSavingTeam] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [paused, setPaused] = useState(false);
  const [savingPause, setSavingPause] = useState(false);

  useEffect(() => {
    const user = getStoredUser() as { name?: string; username?: string | null; email?: string | null; role?: string } | null;
    setName(user?.name ?? '');
    setUsername(user?.username ?? user?.email ?? '');
    setCanEdit(canManageRestaurant(user?.role));
    setIsOwner(user?.role === 'OWNER');
    apiFetch<{
      phone: string | null;
      addressLine: string | null;
      gstNumber: string | null;
      defaultStaffRole: string | null;
      defaultOutletId: string | null;
      isPaused: boolean | null;
    }>('/organizations/me')
      .then((org) => {
        setBusiness({ phone: org.phone ?? '', addressLine: org.addressLine ?? '', gstNumber: org.gstNumber ?? '' });
        setTeam({ role: org.defaultStaffRole ?? 'WAITER', outletId: org.defaultOutletId ?? '' });
        setPaused(!!org.isPaused);
      })
      .catch((err: Error) => setNotice({ type: 'error', text: err.message }));
    apiFetch<{ id: string; name: string }[]>('/outlets')
      .then(setOutlets)
      .catch(() => {});
  }, []);

  async function togglePause() {
    const next = !paused;
    const question = next
      ? 'Pause the restaurant? Staff other than the owner can\'t sign in, and guests can\'t order until you resume.'
      : 'Resume the restaurant? Staff and guests can use ServX again.';
    if (!window.confirm(question)) return;
    setNotice(null);
    setSavingPause(true);
    try {
      await apiFetch('/organizations/me/pause', { method: 'PATCH', body: JSON.stringify({ paused: next }) });
      setPaused(next);
      setNotice({ type: 'ok', text: next ? 'Restaurant paused.' : 'Restaurant resumed.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not change the restaurant status' });
    } finally {
      setSavingPause(false);
    }
  }

  async function handleSaveTeam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setSavingTeam(true);
    try {
      await apiFetch('/organizations/me', {
        method: 'PATCH',
        body: JSON.stringify({ defaultStaffRole: team.role, defaultOutletId: team.outletId }),
      });
      setNotice({ type: 'ok', text: 'Team defaults saved.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not save team defaults' });
    } finally {
      setSavingTeam(false);
    }
  }

  async function handleSaveBusiness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    setSavingBusiness(true);
    try {
      await apiFetch('/organizations/me', {
        method: 'PATCH',
        body: JSON.stringify({
          phone: business.phone.trim(),
          addressLine: business.addressLine.trim(),
          gstNumber: business.gstNumber.trim().toUpperCase(),
        }),
      });
      setNotice({ type: 'ok', text: 'Business details saved.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not save business details' });
    } finally {
      setSavingBusiness(false);
    }
  }

  const passwordWanted = newPassword.length > 0 || confirmPassword.length > 0;
  const passwordValid = newPassword.length >= 8 && newPassword === confirmPassword && currentPassword.length >= 6;
  const nameValid = name.trim().length >= 2;

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);
    if (passwordWanted && newPassword !== confirmPassword) {
      setNotice({ type: 'error', text: 'The new passwords do not match.' });
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, string> = { name: name.trim() };
      if (passwordWanted) {
        body.currentPassword = currentPassword;
        body.newPassword = newPassword;
      }
      const res = await apiFetch<{ user: { id: string; name: string } & Record<string, unknown> }>('/auth/account', {
        method: 'PATCH',
        body: JSON.stringify(body),
      });

      // Keep the name in the header in step with what was saved.
      const stored = getStoredUser() as Record<string, unknown> | null;
      if (stored) {
        localStorage.setItem(USER_KEY, JSON.stringify({ ...stored, name: res.user.name }));
      }

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice({ type: 'ok', text: passwordWanted ? 'Account and password updated.' : 'Account updated.' });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : 'Could not save your account' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="sv-title">Settings</h1>
        <p className="sv-subtitle">Your account and restaurant preferences.</p>
      </div>

      {notice && <p className={notice.type === 'ok' ? 'sv-ok' : 'sv-error'}>{notice.text}</p>}

      <form onSubmit={handleSaveBusiness} className="sv-light space-y-5 p-4 sm:p-6">
        <div>
          <p className="sv-heading-light">Business details</p>
          <p className="sv-desc-light">Shown on bills and receipts. Owners and managers can change these.</p>
        </div>

        <label className="block">
          <span className="text-sm text-[#806a72]">Phone</span>
          <input
            disabled={!canEdit}
            inputMode="tel"
            value={business.phone}
            onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
            placeholder="+91 98765 43210"
            className="sv-input-light mt-1 min-h-11"
          />
        </label>

        <label className="block">
          <span className="text-sm text-[#806a72]">Address</span>
          <textarea
            disabled={!canEdit}
            rows={2}
            maxLength={200}
            value={business.addressLine}
            onChange={(e) => setBusiness({ ...business, addressLine: e.target.value })}
            className="sv-input-light mt-1"
          />
        </label>

        <label className="block">
          <span className="text-sm text-[#806a72]">GST number (optional)</span>
          <input
            disabled={!canEdit}
            maxLength={15}
            value={business.gstNumber}
            onChange={(e) => setBusiness({ ...business, gstNumber: e.target.value.toUpperCase() })}
            placeholder="22AAAAA0000A1Z5"
            className="sv-input-light mt-1 min-h-11 font-mono"
          />
        </label>

        {canEdit ? (
          <button
            type="submit"
            disabled={savingBusiness}
            className="sv-btn sv-btn-wine min-h-11 w-full sm:w-auto"
          >
            {savingBusiness ? 'Saving…' : 'Save business details'}
          </button>
        ) : (
          <p className="text-sm text-[#806a72]">Only owners and managers can change business details.</p>
        )}
      </form>

      <form onSubmit={handleSaveTeam} className="sv-light space-y-5 p-4 sm:p-6">
        <div>
          <p className="sv-heading-light">Team defaults</p>
          <p className="sv-desc-light">New staff start with this role and outlet. You can still change them when adding someone.</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="text-sm text-[#806a72]">Default role</span>
            <select
              disabled={!canEdit}
              value={team.role}
              onChange={(e) => setTeam({ ...team, role: e.target.value })}
              className="sv-input-light mt-1 min-h-11"
            >
              <option value="WAITER">Waiter</option>
              <option value="KITCHEN">Kitchen</option>
              <option value="MANAGER">Manager</option>
              <option value="SUPPORT">Support</option>
            </select>
          </label>
          <label className="block">
            <span className="text-sm text-[#806a72]">Default outlet</span>
            <select
              disabled={!canEdit}
              value={team.outletId}
              onChange={(e) => setTeam({ ...team, outletId: e.target.value })}
              className="sv-input-light mt-1 min-h-11"
            >
              <option value="">All outlets</option>
              {outlets.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {canEdit ? (
          <button type="submit" disabled={savingTeam} className="sv-btn sv-btn-wine min-h-11 w-full sm:w-auto">
            {savingTeam ? 'Saving…' : 'Save team defaults'}
          </button>
        ) : (
          <p className="text-sm text-[#806a72]">Only owners and managers can change team defaults.</p>
        )}
      </form>

      <form onSubmit={handleSave} className="sv-light space-y-5 p-4 sm:p-6">
        <div>
          <p className="sv-heading-light">My account</p>
          <p className="sv-desc-light">Change how your name appears, or set a new password.</p>
        </div>

        <label className="block">
          <span className="text-sm text-[#806a72]">Your name</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            className="sv-input-light mt-1 min-h-11"
          />
        </label>

        <label className="block">
          <span className="text-sm text-[#806a72]">Username (sign-in)</span>
          <input value={username} disabled className="sv-input-light mt-1 min-h-11 opacity-70" />
          <span className="mt-1 block text-xs text-[#806a72]">Ask an owner to change your username.</span>
        </label>

        <div className="space-y-3 border-t border-[#f0dde2] pt-5">
          <p className="text-sm font-semibold text-[#35131f]">Change password</p>
          <label className="block">
            <span className="text-sm text-[#806a72]">Current password</span>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="sv-input-light mt-1 min-h-11"
            />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-sm text-[#806a72]">New password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="sv-input-light mt-1 min-h-11"
              />
              <span className="mt-1 block text-xs text-[#806a72]">At least 8 characters.</span>
            </label>
            <label className="block">
              <span className="text-sm text-[#806a72]">Confirm new password</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="sv-input-light mt-1 min-h-11"
              />
            </label>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !nameValid || (passwordWanted && !passwordValid)}
          className="sv-btn sv-btn-wine min-h-11 w-full sm:w-auto"
        >
          {saving ? 'Saving…' : 'Save account'}
        </button>
      </form>

      {isOwner && (
        <div className="sv-light space-y-3 border border-[#e7b9c5] p-4 sm:p-6">
          <p className="sv-heading-light text-[#8e2b44]">Danger zone</p>
          <p className="sv-desc-light">
            {paused
              ? 'The restaurant is paused. Staff other than the owner can\'t sign in, and guests can\'t order.'
              : 'Pausing stops staff sign-ins and guest orders until you resume. Nothing is deleted.'}
          </p>
          <button
            type="button"
            onClick={togglePause}
            disabled={savingPause}
            className="sv-btn sv-btn-wine min-h-11 w-full sm:w-auto"
          >
            {savingPause ? 'Saving…' : paused ? 'Resume restaurant' : 'Pause restaurant'}
          </button>
        </div>
      )}
    </div>
  );
}
