'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Bell,
  Calculator,
  ChefHat,
  ChevronDown,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  Menu,
  Palette,
  QrCode,
  ReceiptText,
  ScrollText,
  Star,
  Settings,
  Store,
  UserCog,
  Users,
  UtensilsCrossed,
  Wallet,
  BellRing,
  Megaphone,
  Search,
  X,
} from 'lucide-react';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';
import { getStoredUser, canManageRestaurant } from '@/lib/session';
import { OrderRequestPopup } from '@/app/dashboard/_components/OrderRequestPopup';
import { GlobalSearch } from '@/app/dashboard/_components/GlobalSearch';
import { BrandLoader } from '@/components/BrandLoader';
import { OwnerInstallCard } from '@/components/OwnerInstallCard';

type Org = { name: string };
type WaiterRequest = { status: string };
type NavItem = { href: string; label: string; icon: LucideIcon };
type NavGroup = { title: string; items: NavItem[] };

// Pages a waiter may open. Everything else is for owners and managers.
const WAITER_HREFS = ['/dashboard/orders', '/dashboard/assist', '/dashboard/bills', '/dashboard/menu', '/dashboard/floor'];

// Sidebar structure. Labels follow the ServX information architecture.
const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard }],
  },
  {
    title: 'Restaurant operations',
    items: [
      { href: '/dashboard/orders', label: 'Orders', icon: ReceiptText },
      { href: '/dashboard/floor', label: 'Floor', icon: LayoutGrid },
      { href: '/dashboard/kitchen', label: 'Kitchen', icon: ChefHat },
      { href: '/dashboard/tables', label: 'Tables & QR', icon: QrCode },
      { href: '/dashboard/assist', label: 'Waiter Assistance', icon: BellRing },
      { href: '/dashboard/bills', label: 'Bills', icon: Wallet },
      { href: '/dashboard/menu', label: 'Menu', icon: UtensilsCrossed },
    ],
  },
  {
    title: 'Customer growth',
    items: [
      { href: '/dashboard/customers', label: 'Customers', icon: Users },
      { href: '/dashboard/feedback', label: 'Reviews & Feedback', icon: Star },
      { href: '/dashboard/automations', label: 'Automations', icon: Megaphone },
    ],
  },
  {
    title: 'Management',
    items: [
      { href: '/dashboard/outlets', label: 'Outlets', icon: Store },
      { href: '/dashboard/staff', label: 'Staff & Roles', icon: UserCog },
      { href: '/dashboard/audit', label: 'Audit Log', icon: ScrollText },
    ],
  },
  {
    title: 'Configuration',
    items: [
      { href: '/dashboard/branding', label: 'Branding', icon: Palette },
      { href: '/dashboard/billing-setup', label: 'Billing & Tax Settings', icon: Calculator },
      { href: '/dashboard/settings', label: 'Settings', icon: Settings },
    ],
  },
];

// Phone bottom bar. Managers see Home, Orders, Tables and Kitchen. Waiters see their four pages.
// The menu button in the top bar opens the full menu for the role.
const MANAGER_BOTTOM: NavItem[] = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { href: '/dashboard/orders', label: 'Orders', icon: ReceiptText },
  { href: '/dashboard/floor', label: 'Floor', icon: LayoutGrid },
  { href: '/kitchen', label: 'Kitchen', icon: ChefHat },
];
const WAITER_BOTTOM: NavItem[] = [
  { href: '/dashboard/floor', label: 'Floor', icon: LayoutGrid },
  { href: '/dashboard/orders', label: 'Orders', icon: ReceiptText },
  { href: '/dashboard/assist', label: 'Requests', icon: BellRing },
  { href: '/dashboard/bills', label: 'Bills', icon: Wallet },
];

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [org, setOrg] = useState<Org | null>(null);
  const [openRequests, setOpenRequests] = useState(0);
  const [user, setUser] = useState<ReturnType<typeof getStoredUser>>(null);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [closedGroups, setClosedGroups] = useState<Record<string, boolean>>({});
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    const u = getStoredUser();
    // Kitchen staff use their own screen, not the dashboard.
    if (u?.role === 'KITCHEN') {
      router.replace('/kitchen');
      return;
    }
    // A waiter lands on the Floor, where each table shows the one next step.
    if (u?.role === 'WAITER' && window.location.pathname === '/dashboard') {
      router.replace('/dashboard/floor');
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

  // Live count of open waiter requests for the bell, nav badges and the menu. Refreshes every 10 seconds.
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

  // Ctrl+K or Cmd+K opens page search.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((o) => !o);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close the phone menu after a link is tapped.
  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  async function logout() {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    router.replace('/login');
  }

  if (!ready) return <BrandLoader />;

  const name = (user as { name?: string } | null)?.name ?? 'Owner';
  const role = (user as { role?: string } | null)?.role ?? 'OWNER';
  const canManage = canManageRestaurant(role);
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const allowed = (href: string) => canManage || WAITER_HREFS.includes(href);
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.href)) })).filter(
    (g) => g.items.length > 0,
  );
  const bottomItems = canManage ? MANAGER_BOTTOM : WAITER_BOTTOM;

  function isActive(href: string) {
    if (href === '/dashboard') return pathname === '/dashboard';
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="sv-workspace flex min-h-screen" style={{ fontFamily: 'var(--font-inter), sans-serif' }}>
      {/* Desktop and tablet sidebar */}
      <aside className="sv-sidebar relative z-10 hidden w-60 shrink-0 flex-col px-4 py-6 md:flex">
        <div className="mb-8 px-2 text-2xl font-extrabold tracking-tight text-white" style={{ fontFamily: 'var(--font-manrope), sans-serif' }}>
          Serv<span className="text-[#e07a94]">X</span>
        </div>

        <nav className="flex flex-1 flex-col gap-4 overflow-y-auto">
          {groups.map((group) => {
            const collapsed = !!closedGroups[group.title];
            return (
              <div key={group.title} className="flex flex-col gap-1">
                <button
                  type="button"
                  aria-expanded={!collapsed}
                  onClick={() => setClosedGroups({ ...closedGroups, [group.title]: !collapsed })}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-1 text-left text-[10px] font-semibold uppercase tracking-wider whitespace-nowrap text-[#e7b9c5] hover:text-white"
                >
                  <span className="min-w-0 flex-1 truncate text-left">{group.title}</span>
                  <ChevronDown className={`ml-2 h-3.5 w-3.5 shrink-0 transition ${collapsed ? '-rotate-90' : ''}`} />
                </button>

                {!collapsed &&
                  group.items.map(({ href, label, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] transition ${
                          active ? 'bg-[#8e2b44] font-medium text-white' : 'text-[#f7d6dc] hover:bg-[#35101d] hover:text-white'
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
              </div>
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
        <header className="flex items-center justify-between gap-3 px-4 pt-4 md:gap-4 md:px-7 md:pt-6">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              aria-expanded={drawerOpen}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#6d1d32] text-white hover:bg-[#8e2b44] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2 rounded-xl bg-[#6d1d32] px-3 py-2 text-sm text-white">
              <Store className="h-4 w-4 shrink-0 text-[#d9b77e]" />
              <span className="truncate font-medium">{org?.name ?? 'Your restaurant'}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-[#e7b9c5]" />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3 md:gap-4">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              className="grid h-11 w-11 place-items-center rounded-full bg-[#6d1d32] text-white hover:bg-[#8e2b44]"
              aria-label="Search pages"
              title="Search (Ctrl+K)"
            >
              <Search className="h-5 w-5" />
            </button>

            <Link
              href="/dashboard/assist"
              className="relative grid h-11 w-11 place-items-center rounded-full bg-[#6d1d32] text-white hover:bg-[#8e2b44]"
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
        <GlobalSearch
          open={searchOpen}
          onClose={() => setSearchOpen(false)}
          pages={groups.flatMap((g) => g.items.map((i) => ({ href: i.href, label: i.label, group: g.title })))}
        />
        <main className="flex-1 p-4 pb-28 md:p-7 md:pb-7"><OwnerInstallCard />{children}</main>
      </div>

      {/* Phone bottom navigation. Hidden from tablets and desktops. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#4a1a2a] bg-[#2a0b15] md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <ul className="grid grid-cols-4">
          {bottomItems.map(({ href, label, icon: Icon }) => {
            const active = isActive(href);
            const count = href === '/dashboard/assist' ? openRequests : 0;
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-[60px] flex-col items-center justify-center gap-0.5 text-[11px] ${
                    active ? 'text-white' : 'text-[#e7b9c5]'
                  }`}
                >
                  <span className={`relative grid h-8 w-14 place-items-center rounded-full ${active ? 'bg-[#8e2b44]' : ''}`}>
                    <Icon className="h-5 w-5" />
                    {count > 0 && (
                      <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[#e07a94] px-1 text-[10px] font-bold text-[#280a14]">
                        {count}
                      </span>
                    )}
                  </span>
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Phone sidebar: the full menu for this role, sliding in from the left */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setDrawerOpen(false)}
            className="absolute inset-0 bg-black/50"
          />
          <aside
            className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col overflow-y-auto bg-[#2a0b15] p-5"
            style={{ paddingTop: 'calc(env(safe-area-inset-top) + 20px)', paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}
          >
            <div className="mb-5 flex items-center justify-between">
              <div className="text-xl font-extrabold tracking-tight text-white" style={{ fontFamily: 'var(--font-manrope), sans-serif' }}>
                Serv<span className="text-[#e07a94]">X</span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close"
                className="grid h-11 w-11 place-items-center rounded-full bg-[#35101d] text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex flex-1 flex-col gap-5">
              {groups.map((group) => (
                <div key={group.title} className="flex flex-col gap-1">
                  <p className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[#e7b9c5]">{group.title}</p>
                  {group.items.map(({ href, label, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm ${
                          active ? 'bg-[#8e2b44] font-medium text-white' : 'text-[#f7d6dc] hover:bg-[#35101d]'
                        }`}
                      >
                        <Icon className={`h-5 w-5 shrink-0 ${active ? 'text-white' : 'text-[#e07a94]'}`} />
                        <span className="flex-1">{label}</span>
                        {href === '/dashboard/assist' && openRequests > 0 && (
                          <span className="rounded-full bg-[#e07a94] px-2 py-0.5 text-xs font-semibold text-[#280a14]">
                            {openRequests}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </nav>

            <div className="mt-6 rounded-xl bg-[#35101d] p-3">
              <p className="text-[11px] text-[#e7b9c5]">Restaurant</p>
              <p className="truncate text-sm font-semibold text-white">{org?.name ?? 'Your restaurant'}</p>
            </div>

            <button
              type="button"
              onClick={logout}
              className="mt-3 flex min-h-12 items-center justify-center gap-3 rounded-xl bg-[#35101d] text-sm text-[#f7d6dc]"
            >
              <LogOut className="h-5 w-5 text-[#e07a94]" />
              Log out
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
