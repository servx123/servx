'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

type Rule = {
  id: string;
  trigger: 'ORDER_SERVED' | 'WIN_BACK';
  name: string;
  body: string;
  enabled: boolean;
  cooldownDays: number;
};
type Message = {
  id: string;
  body: string;
  createdAt: string;
  ruleName: string;
  customerName: string;
};

function RuleCard({ rule, onChanged, onError }: { rule: Rule; onChanged: () => void; onError: (e: unknown) => void }) {
  const [body, setBody] = useState(rule.body);
  const [cooldown, setCooldown] = useState(String(rule.cooldownDays));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setBody(rule.body);
    setCooldown(String(rule.cooldownDays));
  }, [rule.body, rule.cooldownDays]);

  async function patch(data: Record<string, unknown>) {
    setSaving(true);
    try {
      await apiFetch(`/automations/${rule.id}`, { method: 'PATCH', body: JSON.stringify(data) });
      onChanged();
    } catch (e) {
      onError(e);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="sv-light space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="sv-heading-light">{rule.name}</p>
        <button
          onClick={() => patch({ enabled: !rule.enabled })}
          disabled={saving}
          className={`sv-btn min-h-11 px-4 text-xs ${rule.enabled ? '' : 'sv-btn-outline'}`}
        >
          {rule.enabled ? 'On' : 'Off'}
        </button>
      </div>

      <label className="block">
        <span className="text-sm text-[#806a72]">Message</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          maxLength={280}
          className="sv-input-light mt-1 min-h-11"
        />
        <span className="mt-1 block text-xs text-[#806a72]">Use {'{name}'} and {'{restaurant}'} to fill in details.</span>
      </label>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
        <label className="block">
          <span className="text-sm text-[#806a72]">Wait between messages (days)</span>
          <input
            type="number"
            min={1}
            max={90}
            value={cooldown}
            onChange={(e) => setCooldown(e.target.value)}
            className="sv-input-light mt-1 min-h-11 w-full sm:w-28"
          />
        </label>
        <button
          onClick={() => patch({ body, cooldownDays: Number(cooldown) })}
          disabled={saving || body.trim().length < 10}
          className="sv-btn min-h-11 w-full sm:w-auto"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

export default function AutomationsPage() {
  const [rules, setRules] = useState<Rule[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [running, setRunning] = useState(false);

  const load = useCallback(() => {
    Promise.all([apiFetch<Rule[]>('/automations'), apiFetch<Message[]>('/automations/messages')])
      .then(([r, m]) => {
        setRules(r);
        setMessages(m);
        setError('');
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function fail(e: unknown) {
    setNotice('');
    setError(e instanceof Error ? e.message : 'Something went wrong');
  }

  async function runWinBack() {
    setRunning(true);
    setError('');
    setNotice('');
    try {
      const res = await apiFetch<{ logged: number; reason: string | null }>('/automations/win-back/run', {
        method: 'POST',
      });
      setNotice(
        res.reason ?? `${res.logged} win-back ${res.logged === 1 ? 'message' : 'messages'} logged.`,
      );
      load();
    } catch (e) {
      fail(e);
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <h1 className="sv-title">Automations</h1>
          <p className="sv-subtitle">
            Messages are logged here for now. They are not sent until an SMS or WhatsApp provider is connected.
          </p>
        </div>
        <button onClick={runWinBack} disabled={running} className="sv-btn min-h-11 w-full sm:w-auto">
          {running ? 'Running…' : 'Send win-back now'}
        </button>
      </div>

      {error && <p className="sv-error">{error}</p>}
      {notice && <p className="sv-ok">{notice}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        {rules.map((rule) => (
          <RuleCard key={rule.id} rule={rule} onChanged={load} onError={fail} />
        ))}
      </div>

      <div className="sv-light p-4 sm:p-6">
        <p className="sv-heading-light mb-3">Logged messages</p>
        {messages.length === 0 && <p className="text-sm text-[#806a72]">No messages yet.</p>}
        {messages.length > 0 && (
          <ul className="divide-y divide-[#f0dfe4] md:hidden">
            {messages.map((m) => (
              <li key={m.id} className="space-y-1 py-3">
                <p className="text-sm font-semibold text-[#35131f]">{m.customerName}</p>
                <p className="text-xs text-[#806a72]">{new Date(m.createdAt).toLocaleString('en-IN')} · {m.ruleName}</p>
                <p className="text-sm text-[#35131f]">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
        {messages.length > 0 && (
          <div className="hidden overflow-x-auto md:block">
          <table className="sv-table">
            <thead>
              <tr>
                <th>When</th>
                <th>Guest</th>
                <th>Automation</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {messages.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{new Date(m.createdAt).toLocaleString('en-IN')}</td>
                  <td className="font-semibold">{m.customerName}</td>
                  <td>{m.ruleName}</td>
                  <td>{m.body}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        )}
      </div>
    </div>
  );
}
