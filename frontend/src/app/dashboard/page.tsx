'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BellRing,
  CalendarDays,
  ChevronDown,
  Gift,
  ReceiptText,
  Repeat,
  Star,
  Users,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { getStoredUser } from '@/lib/session';

type SeriesPoint = { date: string; orders?: number; count?: number; servedOrders?: number };
type Summary = {
  totals: {
    customers: number;
    returningCustomers: number;
    servedOrders: number;
    averageRating: number | null;
    ratingCount: number;
  };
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

const pointValue = (p: SeriesPoint) => p.orders ?? p.count ?? p.servedOrders ?? 0;
const headingFont = { fontFamily: 'var(--font-manrope), sans-serif' };

function pctChange(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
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
  const [error, setError] = useState('');
  const user = getStoredUser() as { name?: string } | null;
  const firstName = (user?.name ?? 'Owner').split(' ')[0];

  useEffect(() => {
    apiFetch<Summary>('/dashboard/summary')
      .then(setData)
      .catch((e) => setError(e?.message ?? 'Could not load the dashboard'));
  }, []);

  const trend = useMemo(() => {
    const s = data?.series ?? [];
    const last7 = s.slice(-7).reduce((a, p) => a + pointValue(p), 0);
    const prev7 = s.slice(-14, -7).reduce((a, p) => a + pointValue(p), 0);
    return pctChange(last7, prev7);
  }, [data]);

  if (error) return <p className="text-[#e07a94]">{error}</p>;
  if (!data) return <p className="text-[#e7b9c5]">Loading…</p>;

  const t = data.totals;
  const series = data.series ?? [];
  const hasSeries = series.some((p) => pointValue(p) > 0);

  const kpis = [
    { label: 'Total Customers', value: t.customers.toLocaleString('en-IN'), icon: Users, change: trend },
    { label: 'Served Orders', value: t.servedOrders.toLocaleString('en-IN'), icon: ReceiptText, change: trend },
    { label: 'Returning Customers', value: t.returningCustomers.toLocaleString('en-IN'), icon: Repeat, change: null },
    {
      label: 'Average Rating',
      value: t.averageRating === null ? '—' : `${t.averageRating.toFixed(1)}`,
      icon: Star,
      change: null,
      sub: `${t.ratingCount} reviews`,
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
      {/* Greeting */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-[30px]" style={headingFont}>
            {greeting()}, {firstName}! <span aria-hidden>👋</span>
          </h1>
          <p className="mt-1 text-sm text-[#e7b9c5]">Here is what is happening at your restaurant.</p>
        </div>
        <div className="sv-kpi flex min-h-11 items-center gap-2 px-4 py-2 text-sm text-white" title="Fixed to the last 14 days for now">
          <CalendarDays className="h-4 w-4 text-[#d9b77e]" />
          Last 14 days
          <ChevronDown className="h-4 w-4 text-[#e7b9c5]" />
        </div>
      </div>

      {/* KPI cards: dark wine on the canvas */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {kpis.map(({ label, value, icon: Icon, change, sub }) => (
          <div key={label} className="sv-kpi p-4 sm:p-5">
            <div className="flex items-start justify-between">
              <div className="sv-kpi-icon grid h-9 w-9 place-items-center rounded-full sm:h-11 sm:w-11">
                <Icon className="h-5 w-5 text-white" />
              </div>
              {change !== null && change !== undefined && (
                <span className={`text-xs font-semibold ${change >= 0 ? 'text-[#f7d6dc]' : 'text-[#e07a94]'}`}>
                  {change >= 0 ? '↑' : '↓'} {Math.abs(change).toFixed(1)}%
                </span>
              )}
            </div>
            <p className="mt-4 text-sm text-[#f7d6dc]">{label}</p>
            <p className="mt-1 text-2xl font-bold leading-tight text-white sm:text-[30px]" style={headingFont}>
              {value}
            </p>
            {sub && <p className="mt-1 text-xs text-[#e7b9c5]">{sub}</p>}
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {/* Analytics: white floating card */}
        <div className="sv-light p-5 xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-[17px] font-semibold text-[#35131f]" style={headingFont}>
                Served Orders
              </h2>
              <p className="text-[13px] text-[#806a72]">Last 14 days</p>
            </div>
          </div>
          {hasSeries ? (
            <>
              <LineChart series={series} />
              <ChartStats series={series} />
            </>
          ) : (
            <EmptyChart />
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

function EmptyChart() {
  return (
    <div className="grid h-48 place-items-center rounded-xl border border-dashed border-[#f0dde2] sm:h-64">
      <div className="text-center">
        <BellRing className="mx-auto mb-2 h-5 w-5 text-[#b23c59]" />
        <p className="text-sm text-[#35131f]">No served orders in the last 14 days yet.</p>
        <p className="mt-1 text-xs text-[#806a72]">The chart fills in as orders are served.</p>
      </div>
    </div>
  );
}

function formatDay(d: string) {
  const t = new Date(d);
  return isNaN(t.getTime()) ? d : t.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function ChartStats({ series }: { series: SeriesPoint[] }) {
  const values = series.map(pointValue);
  const total = values.reduce((a, b) => a + b, 0);
  const average = values.length ? (total / values.length).toFixed(1) : '0';
  let bestIndex = 0;
  values.forEach((v, i) => {
    if (v > values[bestIndex]) bestIndex = i;
  });
  const stats = [
    { label: 'Served in period', value: total.toLocaleString('en-IN') },
    { label: 'Daily average', value: average },
    { label: 'Best day', value: `${values[bestIndex]} · ${formatDay(series[bestIndex].date)}` },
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

function LineChart({ series }: { series: SeriesPoint[] }) {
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
          <p className="font-semibold">{values[active]} served</p>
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
