'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  Bell,
  Calculator,
  ChefHat,
  ScrollText,
  Wallet,
  BellRing,
  Megaphone,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Palette,
  QrCode,
  ReceiptText,
  Star,
  Store,
  UserCog,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';
import { getStoredUser, canManageRestaurant } from '@/lib/session';
import { OrderRequestPopup } from '@/app/dashboard/_components/OrderRequestPopup';

type Org = { name: string };
type WaiterRequest = { status: string };

// Paths marked "check" were not confirmed against your folders.
// Pages a waiter may open. Everything else is for owners and managers.
const WAITER_HREFS = ['/dashboard/orders', '/dashboard/assist', '/dashboard/bills', '/dashboard/menu', '/dashboard/tables'];

// If a link 404s, change its href to the real folder name.
const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/dashboard/customers', label: 'Customers', icon: Users },
  { href: '/dashboard/tables', label: 'QR & Tables', icon: QrCode }, // check
  { href: '/dashboard/menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/dashboard/orders', label: 'Orders', icon: ReceiptText },
  { href: '/dashboard/kitchen', label: 'Kitchen', icon: ChefHat },
  { href: '/dashboard/bills', label: 'Bills', icon: Wallet },
  { href: '/dashboard/billing-setup', label: 'Billing Setup', icon: Calculator },
  { href: '/dashboard/audit', label: 'Audit Log', icon: ScrollText },
  { href: '/dashboard/assist', label: 'Waiter Assistance', icon: BellRing },
  { href: '/dashboard/feedback', label: 'Reviews', icon: Star },
  { href: '/dashboard/automations', label: 'Automations', icon: Megaphone },
  { href: '/dashboard/outlets', label: 'Outlets', icon: Store }, // check
  { href: '/dashboard/branding', label: 'Branding', icon: Palette }, // check
  { href: '/dashboard/staff', label: 'Staff', icon: UserCog }, // check
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [org, setOrg] = useState<Org | null>(null);
  const [openRequests, setOpenRequests] = useState(0);
  const [user, setUser] = useState<ReturnType<typeof getStoredUser>>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const u = getStoredUser();
    // Kitchen staff use their own screen, not the dashboard.
    if (u?.role === 'KITCHEN') {
      router.replace('/kitchen');
      return;
    }
    // A waiter lands on Orders, not the owner dashboard.
    if (u?.role === 'WAITER' && window.location.pathname === '/dashboard') {
      router.replace('/dashboard/orders');
      return;
    }
    if (!u || !(canManageRestaurant(u.role) || u.role === 'WAITER')) {
      router.replace('/login');
      return;
    }
    setUser(u);
    setReady(true);
    apiFetch<Org>('/organizations/me').then(setOrg).catch(() => {});
  }, [router]);

  // Live count of open waiter requests for the bell and nav badge. Refreshes every 10 seconds.
  useEffect(() => {
    if (!ready) return;
    let alive = true;
    const load = () =>
      apiFetch<WaiterRequest[]>('/assist')
        .then((rows) => {
          if (alive) setOpenRequests(rows.filter((r) => r.status === 'OPEN').length);
        })
        .catch(() => {});
    load();
    const id = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [ready]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    router.replace('/login');
  }

  if (!ready) return null;

  const name = (user as { name?: string } | null)?.name ?? 'Owner';
  const role = (user as { role?: string } | null)?.role ?? 'OWNER';
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      className="sv-workspace flex min-h-screen"
      style={{ fontFamily: 'var(--font-inter), sans-serif' }}
    >
      {/* Sidebar */}
      <aside className="sv-sidebar relative z-10 hidden w-56 shrink-0 flex-col px-4 py-6 md:flex">
        <div className="mb-8 px-2 text-2xl font-extrabold tracking-tight text-white" style={{ fontFamily: 'var(--font-manrope), sans-serif' }}>
          Serv<span className="text-[#e07a94]">X</span>
        </div>

        <nav className="flex flex-1 flex-col gap-1">
          {NAV.filter(({ href }) => canManageRestaurant(role) || WAITER_HREFS.includes(href)).map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition ${
                  active
                    ? 'bg-[#8e2b44] font-medium text-white'
                    : 'text-[#f7d6dc] hover:bg-[#35101d] hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-[#e07a94]'}`} />
                <span className="flex-1">{label}</span>
                {href === '/dashboard/assist' && openRequests > 0 && (
                  <span className="rounded-full bg-[#e07a94] px-2 py-0.5 text-xs font-semibold text-[#280a14]">
                    {openRequests}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="mt-4 rounded-xl bg-[#35101d] p-3">
          <p className="text-[11px] text-[#e7b9c5]">Restaurant</p>
          <p className="truncate text-sm font-semibold text-white">{org?.name ?? 'Your restaurant'}</p>
        </div>

        <button
          onClick={logout}
          className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] text-[#f7d6dc] hover:bg-[#35101d] hover:text-white"
        >
          <LogOut className="h-4 w-4 text-[#e07a94]" />
          Log out
        </button>
      </aside>

      {/* Main column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 px-7 pt-6">
          <div className="flex items-center gap-2 rounded-xl bg-[#6d1d32] px-3 py-2 text-sm text-white">
            <Store className="h-4 w-4 text-[#d9b77e]" />
            <span className="font-medium">{org?.name ?? 'Your restaurant'}</span>
            <ChevronDown className="h-4 w-4 text-[#e7b9c5]" />
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/dashboard/assist"
              className="relative grid h-10 w-10 place-items-center rounded-full bg-[#6d1d32] text-white hover:bg-[#8e2b44]"
              aria-label="Waiter requests"
            >
              <Bell className="h-5 w-5" />
              {openRequests > 0 && (
                <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#e07a94] px-1 text-[11px] font-bold text-[#280a14]">
                  {openRequests}
                </span>
              )}
            </Link>

            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-[#e07a94] text-sm font-bold text-[#280a14]">
                {initials}
              </div>
              <div className="hidden leading-tight sm:block">
                <p className="text-sm font-semibold text-white">{name}</p>
                <p className="text-xs capitalize text-[#e7b9c5]">{role.toLowerCase()}</p>
              </div>
            </div>
          </div>
        </header>

        <OrderRequestPopup />
        <main className="flex-1 p-7">{children}</main>
      </div>
    </div>
  );
}
