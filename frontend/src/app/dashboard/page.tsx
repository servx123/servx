'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  ChevronDown,
  Gift,
  Plus,
  QrCode,
  ReceiptText,
  Repeat,
  Star,
  UserCog,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getStoredUser } from '@/lib/session';

type SeriesPoint = { date: string; orders?: number; count?: number; servedOrders?: number; revenue?: number };
type Insights = {
  revenue: {
    value: number;
    previous: number;
    changePct: number | null;
    averageOrderValue: number | null;
    previousAverageOrderValue: number | null;
  };
  guests: {
    unique: number;
    new: number;
    returning: number;
    regular: number;
    inactive: number;
    retentionPct: number | null;
    averageOrdersPerGuest: number | null;
  };
  ratings: { distribution: { star: number; count: number }[] };
};
type Kpis = {
  customers: { total: number; newInPeriod: number; previousNewInPeriod: number; changePct: number | null };
  servedOrders: { value: number; previous: number; changePct: number | null };
  returningCustomers: {
    value: number;
    uniqueCustomers: number;
    percent: number | null;
    previous: number;
    changePct: number | null;
  };
  averageRating: {
    value: number | null;
    count: number;
    previous: number | null;
    previousCount: number;
    change: number | null;
  };
};
type Operations = {
  tables: { total: number; occupied: number; available: number };
  menu: { total: number; unavailable: number; active: number };
  staff: { active: number };
};
type Alert = {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  title: string;
  description: string;
  count: number;
  href: string;
};
type Summary = {
  insights?: Insights;
  operations?: Operations;
  attention?: Alert[];
  kpis: Kpis;
  series: SeriesPoint[];
  recentOrders: Array<{
    id?: string;
    status?: string;
    totalPaise?: number;
    createdAt?: string;
    tableLabel?: string;
    table?: { label?: string };
  }>;
  recentCustomers: Array<{ id?: string; name?: string | null; phone?: string; createdAt?: string }>;
};

type RangeKey =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last14'
  | 'last30'
  | 'thisWeek'
  | 'lastWeek'
  | 'thisMonth'
  | 'lastMonth'
  | 'thisYear'
  | 'custom';
type CustomRange = { start: string; end: string };

const RANGE_OPTIONS: { key: RangeKey; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last7', label: 'Last 7 days' },
  { key: 'last14', label: 'Last 14 days' },
  { key: 'last30', label: 'Last 30 days' },
  { key: 'thisWeek', label: 'This week' },
  { key: 'lastWeek', label: 'Last week' },
  { key: 'thisMonth', label: 'This month' },
  { key: 'lastMonth', label: 'Last month' },
  { key: 'thisYear', label: 'This year' },
  { key: 'custom', label: 'Custom range' },
];

const DAY_MS = 24 * 60 * 60 * 1000;
const QUICK_ACTIONS: { label: string; href: string; icon: typeof Plus }[] = [
  { label: 'Add Menu Item', href: '/dashboard/menu', icon: UtensilsCrossed },
  { label: 'Create Order', href: '/dashboard/orders/new', icon: Plus },
  { label: 'Add Customer', href: '/dashboard/customers', icon: Users },
  { label: 'Manage Tables', href: '/dashboard/tables', icon: QrCode },
  { label: 'View Orders', href: '/dashboard/orders', icon: ReceiptText },
  { label: 'Add Staff', href: '/dashboard/staff', icon: UserCog },
];
const MAX_RANGE_DAYS = 366;
const pointValue = (p: SeriesPoint) => p.orders ?? p.count ?? p.servedOrders ?? 0;
const headingFont = { fontFamily: 'var(--font-manrope), sans-serif' };

function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function addDays(d: Date, n: number) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

// Monday is the first day of the week.
function weekStart(now: Date) {
  const s = startOfDay(now);
  return addDays(s, -((s.getDay() + 6) % 7));
}

// Reads a yyyy-mm-dd value as a local date, so it is not shifted to UTC.
function parseLocalDate(v: string) {
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatShort(v: string) {
  return parseLocalDate(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Resolves a preset or custom range into local start and end times, or an error for invalid custom dates.
function resolveRange(key: RangeKey, custom: CustomRange | null): { from: Date; to: Date } | { error: string } {
  const now = new Date();
  const today = startOfDay(now);
  const tomorrow = addDays(today, 1);
  switch (key) {
    case 'today':
      return { from: today, to: tomorrow };
    case 'yesterday':
      return { from: addDays(today, -1), to: today };
    case 'last7':
      return { from: addDays(today, -6), to: tomorrow };
    case 'last14':
      return { from: addDays(today, -13), to: tomorrow };
    case 'last30':
      return { from: addDays(today, -29), to: tomorrow };
    case 'thisWeek':
      return { from: weekStart(now), to: tomorrow };
    case 'lastWeek': {
      const w = weekStart(now);
      return { from: addDays(w, -7), to: w };
    }
    case 'thisMonth':
      return { from: new Date(now.getFullYear(), now.getMonth(), 1), to: tomorrow };
    case 'lastMonth':
      return {
        from: new Date(now.getFullYear(), now.getMonth() - 1, 1),
        to: new Date(now.getFullYear(), now.getMonth(), 1),
      };
    case 'thisYear':
      return { from: new Date(now.getFullYear(), 0, 1), to: tomorrow };
    case 'custom': {
      if (!custom || !custom.start || !custom.end) return { error: 'Choose a start and end date.' };
      const from = parseLocalDate(custom.start);
      const last = parseLocalDate(custom.end);
      if (last < from) return { error: 'The end date must be on or after the start date.' };
      const days = (last.getTime() - from.getTime()) / DAY_MS + 1;
      if (days > MAX_RANGE_DAYS) return { error: `Choose a range of ${MAX_RANGE_DAYS} days or less.` };
      return { from, to: addDays(last, 1) };
    }
  }
}

function timeAgo(iso?: string) {
  if (!iso) return '';
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
}

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function DashboardPage() {
  const [data, setData] = useState<Summary | null>(null);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(false);
  const [rangeKey, setRangeKey] = useState<RangeKey>('last14');
  const [custom, setCustom] = useState<CustomRange | null>(null);
  const [tab, setTab] = useState<'orders' | 'revenue'>('orders');
  const user = getStoredUser() as { name?: string } | null;
  const firstName = (user?.name ?? 'Owner').split(' ')[0];

  const resolved = useMemo(() => resolveRange(rangeKey, custom), [rangeKey, custom]);
  const rangeError = 'error' in resolved ? resolved.error : '';
  const query =
    'error' in resolved
      ? null
      : `?from=${encodeURIComponent(resolved.from.toISOString())}&to=${encodeURIComponent(resolved.to.toISOString())}`;
  const rangeLabel =
    rangeKey === 'custom'
      ? custom && custom.start && custom.end
        ? `${formatShort(custom.start)} – ${formatShort(custom.end)}`
        : 'Custom range'
      : RANGE_OPTIONS.find((o) => o.key === rangeKey)?.label ?? '';

  // Reloads only when the period changes. The previous data stays on screen while the new period loads.
  useEffect(() => {
    if (!query) return;
    let cancelled = false;
    setLoading(true);
    apiFetch<Summary>(`/dashboard/summary${query}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setLoadError('');
      })
      .catch((e) => {
        if (!cancelled) setLoadError(e?.message ?? 'Could not load the dashboard');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query]);

  if (!data) {
    return loadError ? <p className="text-[#e07a94]">{loadError}</p> : <p className="text-[#e7b9c5]">Loading…</p>;
  }

  const k = data.kpis;
  const series = data.series ?? [];
  const hasSeries = series.some((p) => pointValue(p) > 0);
  // Revenue is shown in rupees on the same chart shape as orders.
  const chartSeries: SeriesPoint[] =
    tab === 'orders' ? series : series.map((p) => ({ ...p, count: Math.round((p.revenue ?? 0) / 100) }));
  const formatValue =
    tab === 'orders' ? (n: number) => n.toLocaleString('en-IN') : (n: number) => `₹${n.toLocaleString('en-IN')}`;
  const fmt = (n: number) => n.toLocaleString('en-IN');

  const cards: {
    label: string;
    value: string;
    icon: typeof Users;
    change: number | null;
    unit: 'pct' | 'pts';
    sub: string;
    href: string;
  }[] = [
    {
      label: 'Total Customers',
      value: fmt(k.customers.total),
      icon: Users,
      change: k.customers.changePct,
      unit: 'pct',
      sub: `${fmt(k.customers.newInPeriod)} new in this period`,
      href: '/dashboard/customers',
    },
    {
      label: 'Served Orders',
      value: fmt(k.servedOrders.value),
      icon: ReceiptText,
      change: k.servedOrders.changePct,
      unit: 'pct',
      sub: `${fmt(k.servedOrders.previous)} in the previous period`,
      href: '/dashboard/orders/history',
    },
    {
      label: 'Returning Customers',
      value: fmt(k.returningCustomers.value),
      icon: Repeat,
      change: k.returningCustomers.changePct,
      unit: 'pct',
      sub:
        k.returningCustomers.percent === null
          ? 'No guests served in this period'
          : `${k.returningCustomers.percent}% of ${fmt(k.returningCustomers.uniqueCustomers)} guests`,
      href: '/dashboard/customers',
    },
    {
      label: 'Average Rating',
      value: k.averageRating.value === null ? '—' : k.averageRating.value.toFixed(1),
      icon: Star,
      change: k.averageRating.change,
      unit: 'pts',
      sub: `${fmt(k.averageRating.count)} reviews in this period`,
      href: '/dashboard/feedback',
    },
  ];

  const activity = [
    ...data.recentOrders.map((o) => ({
      key: `o-${o.id}`,
      at: o.createdAt,
      text: `Order ${o.status?.toLowerCase() ?? 'placed'}${
        o.table?.label || o.tableLabel ? ` · ${o.table?.label ?? o.tableLabel}` : ''
      }`,
      amount: typeof o.totalPaise === 'number' ? `₹${(o.totalPaise / 100).toFixed(0)}` : '',
      icon: ReceiptText,
      iconClass: 'bg-[#fcefF2] text-[#b23c59]',
    })),
    ...data.recentCustomers.map((c) => ({
      key: `c-${c.id}`,
      at: c.createdAt,
      text: `New guest ${c.name ?? c.phone ?? ''}`.trim(),
      amount: '',
      icon: Users,
      iconClass: 'bg-[#eef4ff] text-[#2563eb]',
    })),
  ]
    .sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Greeting and date range */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[30px]" style={headingFont}>
            {greeting()}, {firstName}! <span aria-hidden>👋</span>
          </h1>
          <p className="mt-1 text-sm text-[#e7b9c5]">Here is what is happening at your restaurant.</p>
        </div>
        <DateRangePicker
          rangeKey={rangeKey}
          label={rangeLabel}
          custom={custom}
          onSelect={setRangeKey}
          onApplyCustom={(c) => {
            setCustom(c);
            setRangeKey('custom');
          }}
        />
      </div>

      {rangeError && <p className="text-sm text-[#e07a94]">{rangeError}</p>}
      {loadError && data && <p className="text-sm text-[#e07a94]">{loadError}. Showing the last loaded numbers.</p>}

      {/* Do now: the open items that need the owner first. Hidden when nothing is open. */}
      {data?.attention && data.attention.length > 0 && (
        <section className="rounded-2xl bg-[#fbe4ea] p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
              Do now
            </h2>
            <span className="text-xs text-[#806a72]">
              {data.attention.length} open {data.attention.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {data.attention.slice(0, 3).map((a) => (
              <li key={a.id}>
                <Link
                  href={a.href}
                  className="flex min-h-14 items-center justify-between gap-3 rounded-xl bg-white p-3 transition hover:bg-[#fff5f7]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#35131f]">{a.title}</p>
                    <p className="truncate text-xs text-[#806a72]">{a.description}</p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#b23c59]" />
                </Link>
              </li>
            ))}
          </ul>
          {data.attention.length > 3 && (
            <p className="mt-2 text-xs text-[#806a72]">{data.attention.length - 3} more are listed under Attention Required below.</p>
          )}
        </section>
      )}

      {/* KPI cards: dark wine on the canvas */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Link key={c.label} href={c.href} className="sv-kpi block p-4 transition hover:brightness-110 sm:p-5">
              <div className="flex items-start justify-between">
                <div className="sv-kpi-icon grid h-9 w-9 place-items-center rounded-full sm:h-11 sm:w-11">
                  <Icon className="h-5 w-5 text-white" />
                </div>
                <ChangeBadge value={c.change} unit={c.unit} />
              </div>
              <p className="mt-4 text-sm text-[#f7d6dc]">{c.label}</p>
              <p className="mt-1 text-2xl font-bold leading-tight text-white sm:text-[30px]" style={headingFont}>
                {c.value}
              </p>
              <p className="mt-1 text-xs text-[#e7b9c5]">{c.sub}</p>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Analytics: white floating card */}
        <div className="sv-light p-5 xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
                {tab === 'orders' ? 'Served Orders' : 'Order Value'}
              </h2>
              <p className="text-[13px] text-[#806a72]">
                {rangeLabel}
                {loading && <span className="ml-2 text-[#b23c59]">Updating…</span>}
              </p>
              {tab === 'revenue' && data.insights && (
                <p className="mt-1 flex flex-wrap items-center gap-2 text-[13px] text-[#35131f]">
                  <span>₹{data.insights.revenue.value.toLocaleString('en-IN')}</span>
                  <span className="text-[#806a72]">
                    · avg ₹{(data.insights.revenue.averageOrderValue ?? 0).toLocaleString('en-IN')} per order
                  </span>
                  <ChangeBadge value={data.insights.revenue.changePct} unit="pct" />
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              {(['orders', 'revenue'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                  className={`min-h-9 rounded-full px-3 text-xs font-semibold ${
                    tab === t ? 'bg-[#b23c59] text-white' : 'bg-[#fbe4ea] text-[#806a72] hover:text-[#35131f]'
                  }`}
                >
                  {t === 'orders' ? 'Orders' : 'Revenue'}
                </button>
              ))}
            </div>
          </div>
          {hasSeries ? (
            <>
              <LineChart series={chartSeries} format={formatValue} suffix={tab === 'orders' ? 'served' : 'order value'} />
              <ChartStats
                series={chartSeries}
                totalLabel={tab === 'orders' ? 'Served in period' : 'Order value in period'}
                format={formatValue}
              />
            </>
          ) : (
            <EmptyChart label={rangeLabel} />
          )}
        </div>

        {/* Recent activity: light floating card */}
        <div className="sv-light p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
              Recent Activity
            </h2>
            <Link href="/dashboard/orders" className="flex items-center gap-1 text-xs font-medium text-[#b23c59] hover:underline">
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          {activity.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#806a72]">No activity yet. Orders and new guests appear here.</p>
          ) : (
            <ul className="divide-y divide-[#f0dde2]">
              {activity.map((a) => (
                <li key={a.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${a.iconClass}`}>
                    <a.icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-[#35131f]">{a.text}</p>
                    <p className="text-xs text-[#806a72]">{timeAgo(a.at)}</p>
                  </div>
                  {a.amount && <span className="text-sm font-semibold text-[#b23c59]">{a.amount}</span>}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {data.insights && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Customer insights: guest segments for the selected period */}
          <div className="sv-light p-5">
            <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
              Customer Insights
            </h2>
            <p className="text-[13px] text-[#806a72]">{rangeLabel}</p>
            <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <InsightStat label="Guests served" value={fmt(data.insights.guests.unique)} />
              <InsightStat label="New guests" value={fmt(data.insights.guests.new)} />
              <InsightStat label="Returning" value={fmt(data.insights.guests.returning)} />
              <InsightStat label="Regular (3+ visits)" value={fmt(data.insights.guests.regular)} />
              <InsightStat label="Not seen in 30 days" value={fmt(data.insights.guests.inactive)} />
              <InsightStat
                label="Retention"
                value={data.insights.guests.retentionPct === null ? '—' : `${data.insights.guests.retentionPct}%`}
              />
            </dl>
            <p className="mt-3 text-[11px] text-[#806a72]">
              Retention is the share of the previous period’s guests who came back. Regular and inactive use all-time history.
            </p>
            <Link href="/dashboard/customers" className="mt-3 inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-[#b23c59] hover:underline">
              Open customers <ArrowRight className="h-3 w-3" />
            </Link>
          </div>

          {/* Ratings distribution for the selected period */}
          <div className="sv-light p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
                Rating Distribution
              </h2>
              <Link href="/dashboard/feedback" className="flex items-center gap-1 text-xs font-medium text-[#b23c59] hover:underline">
                Reviews <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <p className="text-[13px] text-[#806a72]">
              {k.averageRating.value === null
                ? 'No reviews in this period'
                : `${k.averageRating.value.toFixed(1)} average · ${fmt(k.averageRating.count)} reviews`}
            </p>
            {k.averageRating.count === 0 ? (
              <p className="py-8 text-center text-sm text-[#806a72]">Reviews from guests appear here once they rate their visit.</p>
            ) : (
              <ul className="mt-4 space-y-2">
                {data.insights.ratings.distribution.map((d) => {
                  const max = Math.max(...data.insights!.ratings.distribution.map((x) => x.count), 1);
                  return (
                    <li key={d.star} className="flex items-center gap-3 text-sm text-[#35131f]">
                      <span className="w-10 shrink-0">{d.star} ★</span>
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#fbe4ea]">
                        <div className="h-full rounded-full bg-[#b23c59]" style={{ width: `${(d.count / max) * 100}%` }} />
                      </div>
                      <span className="w-8 shrink-0 text-right text-xs text-[#806a72]">{d.count}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}

      {data.operations && data.attention && (
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Attention required: only real conditions from the server */}
          <div className="sv-light p-5">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
                Attention Required
              </h2>
              {data.attention.length > 0 && (
                <span className="rounded-full bg-[#b23c59] px-2 py-0.5 text-xs font-semibold text-white">
                  {data.attention.length}
                </span>
              )}
            </div>
            {data.attention.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#806a72]">You’re all caught up. No immediate attention required.</p>
            ) : (
              <ul className="space-y-3">
                {data.attention.map((a) => (
                  <li key={a.id} className="flex items-center gap-3">
                    <span
                      className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                        a.severity === 'critical' ? 'bg-[#b23c59]' : a.severity === 'warning' ? 'bg-[#d9a441]' : 'bg-[#2563eb]'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-[#35131f]">{a.title}</p>
                      <p className="text-xs text-[#806a72]">{a.description}</p>
                    </div>
                    <Link
                      href={a.href}
                      className="min-h-9 shrink-0 rounded-lg border border-[#e7b9c5] px-3 py-1.5 text-xs font-semibold text-[#b23c59] hover:bg-[#fbe4ea]"
                    >
                      View
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Quick actions: each opens an existing page */}
          <div className="sv-light p-5">
            <h2 className="mb-4 text-[17px] font-semibold text-[#35131f]" style={headingFont}>
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_ACTIONS.map((q) => {
                const Icon = q.icon;
                return (
                  <Link
                    key={q.label}
                    href={q.href}
                    className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-xl border border-[#f0dde2] bg-white p-3 text-center text-xs font-semibold text-[#35131f] hover:bg-[#fbe4ea]"
                  >
                    <Icon className="h-5 w-5 text-[#b23c59]" />
                    {q.label}
                  </Link>
                );
              })}
            </div>
          </div>

          {/* Operations overview: live counts only */}
          <div className="sv-light p-5">
            <h2 className="mb-4 text-[17px] font-semibold text-[#35131f]" style={headingFont}>
              Operations Overview
            </h2>
            <dl className="grid grid-cols-2 gap-2">
              <OpsStat label="Tables occupied" value={`${data.operations.tables.occupied} / ${data.operations.tables.total}`} href="/dashboard/tables" />
              <OpsStat label="Menu items active" value={`${data.operations.menu.active} / ${data.operations.menu.total}`} href="/dashboard/menu" />
              <OpsStat label="Unavailable items" value={String(data.operations.menu.unavailable)} href="/dashboard/menu" />
              <OpsStat label="Active staff" value={String(data.operations.staff.active)} href="/dashboard/staff" />
            </dl>
            <p className="mt-3 text-[11px] text-[#806a72]">Reservations and attendance aren’t tracked yet.</p>
          </div>
        </div>
      )}

      {/* Promotional card: burgundy to rose gradient */}
      <div className="sv-promo relative flex flex-wrap items-center justify-between gap-4 overflow-hidden p-6">
        <div className="flex items-center gap-4">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-white/15">
            <Gift className="h-6 w-6 text-[#d9b77e]" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white" style={headingFont}>
              Boost Your Restaurant Growth
            </h3>
            <p className="text-sm text-[#f7d6dc]">Activate your referral program and bring guests back.</p>
          </div>
        </div>
        <Link
          href="/dashboard/customers"
          className="flex items-center gap-2 rounded-xl bg-[#f7d6dc] px-5 py-2.5 text-sm font-semibold text-[#8e2b44] hover:bg-white"
        >
          Get Started <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}

// Green for an increase, red for a decrease, neutral when unchanged, and nothing when there is no previous data.
function ChangeBadge({ value, unit }: { value: number | null; unit: 'pct' | 'pts' }) {
  if (value === null) return null;
  const flat = value === 0;
  const up = value > 0;
  const cls = flat ? 'text-[#e7b9c5]' : up ? 'text-[#8fd9a8]' : 'text-[#f08a9e]';
  const arrow = flat ? '•' : up ? '↑' : '↓';
  const amount = unit === 'pct' ? `${Math.abs(value).toFixed(1)}%` : `${Math.abs(value).toFixed(1)} pts`;
  return (
    <span className={`text-xs font-semibold ${cls}`} title="Compared with the previous period of the same length">
      {arrow} {amount}
    </span>
  );
}

function DateRangePicker({
  rangeKey,
  label,
  custom,
  onSelect,
  onApplyCustom,
}: {
  rangeKey: RangeKey;
  label: string;
  custom: CustomRange | null;
  onSelect: (key: RangeKey) => void;
  onApplyCustom: (c: CustomRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(custom?.start ?? '');
  const [end, setEnd] = useState(custom?.end ?? '');
  const [draftError, setDraftError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function applyCustom() {
    if (!start || !end) {
      setDraftError('Choose both a start and an end date.');
      return;
    }
    const days = (parseLocalDate(end).getTime() - parseLocalDate(start).getTime()) / DAY_MS + 1;
    if (days < 1) {
      setDraftError('The end date must be on or after the start date.');
      return;
    }
    if (days > MAX_RANGE_DAYS) {
      setDraftError(`Choose a range of ${MAX_RANGE_DAYS} days or less.`);
      return;
    }
    setDraftError('');
    onApplyCustom({ start, end });
    setOpen(false);
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="sv-kpi flex min-h-11 items-center gap-2 px-4 py-2 text-sm text-white"
      >
        <CalendarDays className="h-4 w-4 text-[#d9b77e]" />
        <span className="max-w-[12rem] truncate">{label}</span>
        <ChevronDown className="h-4 w-4 text-[#e7b9c5]" />
      </button>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close date range"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-40 bg-black/50 sm:bg-transparent"
          />
          <div
            role="dialog"
            aria-label="Choose date range"
            className="fixed inset-x-0 bottom-0 z-50 max-h-[85dvh] overflow-y-auto rounded-t-3xl border border-white/10 bg-[#3a1020] p-4 pb-[max(env(safe-area-inset-bottom),16px)] shadow-2xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-80 sm:rounded-2xl"
          >
            <p className="mb-2 text-sm font-semibold text-white">Date range</p>
            <div className="grid gap-1">
              {RANGE_OPTIONS.filter((o) => o.key !== 'custom').map((o) => (
                <button
                  key={o.key}
                  type="button"
                  onClick={() => {
                    onSelect(o.key);
                    setOpen(false);
                  }}
                  aria-pressed={rangeKey === o.key}
                  className={`flex min-h-11 items-center justify-between rounded-xl px-3 text-left text-sm transition ${
                    rangeKey === o.key ? 'bg-[#e07a94]/25 text-white' : 'text-[#f7d6dc] hover:bg-white/5'
                  }`}
                >
                  {o.label}
                  {rangeKey === o.key && <span className="text-[#e07a94]">✓</span>}
                </button>
              ))}
            </div>

            <div className="mt-4 border-t border-white/10 pt-4">
              <p className="mb-2 text-sm font-semibold text-white">Custom range</p>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-xs text-[#e7b9c5]">
                  Start
                  <input
                    type="date"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#1a0610]/60 px-3 text-sm text-white"
                  />
                </label>
                <label className="text-xs text-[#e7b9c5]">
                  End
                  <input
                    type="date"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-white/10 bg-[#1a0610]/60 px-3 text-sm text-white"
                  />
                </label>
              </div>
              {draftError && <p className="mt-2 text-xs text-[#f08a9e]">{draftError}</p>}
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="min-h-11 rounded-xl border border-white/15 text-sm text-[#f7d6dc] hover:bg-white/5"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyCustom}
                  className="min-h-11 rounded-xl bg-gradient-to-r from-[#e07a94] to-[#b23c59] text-sm font-semibold text-white"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function InsightStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-[#fbe4ea] p-3">
      <dt className="text-[11px] text-[#806a72] sm:text-xs">{label}</dt>
      <dd className="mt-1 text-base font-semibold text-[#35131f]" style={headingFont}>{value}</dd>
    </div>
  );
}

function OpsStat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link href={href} className="rounded-xl bg-[#fbe4ea] p-3 transition hover:bg-[#f7d6dc]">
      <dt className="text-[11px] text-[#806a72] sm:text-xs">{label}</dt>
      <dd className="mt-1 text-base font-semibold text-[#35131f]" style={headingFont}>{value}</dd>
    </Link>
  );
}

function EmptyChart({ label }: { label: string }) {
  return (
    <div className="grid h-48 place-items-center rounded-xl border border-dashed border-[#f0dde2] sm:h-64">
      <div className="text-center">
        <BellRing className="mx-auto mb-2 h-5 w-5 text-[#b23c59]" />
        <p className="text-sm text-[#35131f]">No served orders in {label.toLowerCase()} yet.</p>
        <p className="mt-1 text-xs text-[#806a72]">The chart fills in as orders are served.</p>
      </div>
    </div>
  );
}

function formatDay(d: string) {
  const t = new Date(d);
  return isNaN(t.getTime()) ? d : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function ChartStats({
  series,
  totalLabel,
  format,
}: {
  series: SeriesPoint[];
  totalLabel: string;
  format: (n: number) => string;
}) {
  const values = series.map(pointValue);
  const total = values.reduce((a, b) => a + b, 0);
  const average = values.length ? (total / values.length).toFixed(1) : '0';
  let bestIndex = 0;
  values.forEach((v, i) => {
    if (v > values[bestIndex]) bestIndex = i;
  });
  const stats = [
    { label: totalLabel, value: format(total) },
    { label: 'Daily average', value: average },
    { label: 'Best day', value: `${format(values[bestIndex])} · ${formatDay(series[bestIndex].date)}` },
  ];
  return (
    <dl className="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
      {stats.map((st) => (
        <div key={st.label} className="rounded-xl bg-[#fbe4ea] p-3">
          <dt className="text-[11px] text-[#806a72] sm:text-xs">{st.label}</dt>
          <dd className="mt-1 text-sm font-semibold text-[#35131f] sm:text-base" style={headingFont}>{st.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function LineChart({ series, format, suffix }: { series: SeriesPoint[]; format: (n: number) => string; suffix: string }) {
  const [active, setActive] = useState<number | null>(null);
  const W = 640;
  const H = 240;
  const P = 24;
  const values = series.map(pointValue);
  const max = Math.max(...values, 1);
  const step = series.length > 1 ? (W - P * 2) / (series.length - 1) : 0;
  const pts = values.map((v, i) => [P + i * step, H - P - (v / max) * (H - P * 2)] as const);

  // Smooth curve through the points (Catmull-Rom converted to cubic Bezier).
  const path = pts.reduce((acc, [x, y], i, arr) => {
    if (i === 0) return `M ${x} ${y}`;
    const [px, py] = arr[i - 1];
    const [nx, ny] = arr[i + 1] ?? [x, y];
    const [ppx, ppy] = arr[i - 2] ?? [px, py];
    const c1x = px + (x - ppx) / 6;
    const c1y = py + (y - ppy) / 6;
    const c2x = x - (nx - px) / 6;
    const c2y = y - (ny - py) / 6;
    return `${acc} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${x} ${y}`;
  }, '');
  const area = `${path} L ${pts[pts.length - 1][0]} ${H - P} L ${pts[0][0]} ${H - P} Z`;

  return (
    <div className="relative">
      {active !== null && (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-[#35101d] px-3 py-2 text-xs text-white shadow-lg"
          style={{ left: `${(pts[active][0] / W) * 100}%` }}
        >
          <p className="text-[#e7b9c5]">{formatDay(series[active].date)}</p>
          <p className="font-semibold">{format(values[active])} {suffix}</p>
        </div>
      )}
      <svg viewBox={`0 0 ${W} ${H}`} className="h-48 w-full sm:h-64" onMouseLeave={() => setActive(null)}>
        <defs>
          <linearGradient id="sv-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#f7d6dc" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#f7d6dc" stopOpacity="0.15" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((g) => (
          <line
            key={g}
            x1={P}
            x2={W - P}
            y1={P + (g * (H - P * 2)) / 3}
            y2={P + (g * (H - P * 2)) / 3}
            stroke="#f0dde2"
          />
        ))}
        <path d={area} fill="url(#sv-fill)" />
        <path d={path} fill="none" stroke="#b23c59" strokeWidth="3" strokeLinecap="round" />
        {pts.map(([x, y], i) => (
          <g key={i}>
            <circle cx={x} cy={y} r={active === i ? 6 : 4} fill="#ffffff" stroke="#b23c59" strokeWidth="2" />
            {/* Larger invisible target so taps and hovers are easy on phones. */}
            <circle
              cx={x}
              cy={y}
              r={22}
              fill="transparent"
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
            />
          </g>
        ))}
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-[#806a72]">
        <span>{formatDay(series[0].date)}</span>
        <span>{formatDay(series[series.length - 1].date)}</span>
      </div>
    </div>
  );
}
