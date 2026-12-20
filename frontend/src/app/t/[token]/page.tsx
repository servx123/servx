'use client';
import { FormEvent, Suspense, useEffect, useState } from 'react';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowRight, Bell, ChevronDown, Gamepad2, Gift, LogOut, Star, Store, UtensilsCrossed, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { clearGuest, GuestSession, loadGuest, saveGuest } from '@/lib/guest';

type Restaurant = {
  name: string;
  slug: string;
  brandColor: string;
  logoUrl: string | null;
  welcomeMessage: string | null;
};
type ScanInfo = {
  restaurant: Restaurant;
  outlet: { name: string };
  table: { name: string };
};
type VerifyResponse = {
  customerToken: string;
  customer: { id: string; name: string };
  restaurant: Restaurant;
  outlet: { name: string };
  table: { name: string };
};
type GuestRequest = { id: string; type: string; status: string; note: string | null; createdAt: string };
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const STATUS_LABEL: Record<string, string> = {
  OPEN: 'Submitted',
  ACKNOWLEDGED: 'Accepted',
  RESOLVED: 'Completed',
  CANCELLED: 'Cancelled',
};
const SEEN_KEY = 'servx_seen_requests';

function errorText(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong';
}

function titleCase(value: string) {
  return value
    .toLowerCase()
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ');
}

function timeAgo(iso: string) {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs} hr ago`;
  return `${Math.round(hrs / 24)} d ago`;
}

function readSeen(): string[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]) {
  try {
    localStorage.setItem(SEEN_KEY, JSON.stringify(ids.slice(-200)));
  } catch {
    // Storage can be blocked. The badge will simply show again.
  }
}

// Loads this guest's waiter requests and refreshes them every 30 seconds.
function useGuestRequests(token: string | null) {
  const [items, setItems] = useState<GuestRequest[] | null>(null);
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const load = () =>
      apiFetch<GuestRequest[]>('/guest/assist', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => {
          if (!cancelled) setItems(r);
        })
        .catch(() => {
          // Keep the last list on screen if a refresh fails.
        });
    load();
    const id = setInterval(load, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [token]);
  return items;
}

function GuestEntryContent() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  useEffect(() => {
    try {
      localStorage.setItem('servx_scan_token', token);
    } catch {
      // Storage can be blocked. Home will then fall back to the browser back button.
    }
  }, [token]);

  // Makes this table's page installable. The installed app opens straight back to this table.
  useEffect(() => {
    const existing = document.querySelector('link[rel="manifest"]');
    const link = existing ?? document.createElement('link');
    link.setAttribute('rel', 'manifest');
    link.setAttribute('href', `/t/${encodeURIComponent(token)}/manifest.webmanifest`);
    if (!existing) document.head.appendChild(link);
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Installing still works from the browser menu without the worker.
      });
    }
  }, [token]);

  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    return () => window.removeEventListener('beforeinstallprompt', onPrompt);
  }, []);

  const [scan, setScan] = useState<ScanInfo | null>(null);
  const [guest, setGuest] = useState<GuestSession | null>(null);
  const [checking, setChecking] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      let info: ScanInfo;
      try {
        info = await apiFetch<ScanInfo>(`/public/qr/${token}`);
      } catch (err) {
        setLoadError(errorText(err));
        setChecking(false);
        return;
      }
      setScan(info);

      // Returning guest: reuse the saved session if it belongs to this restaurant.
      const saved = loadGuest();
      if (saved && saved.restaurantSlug === info.restaurant.slug) {
        let known = false;
        try {
          await apiFetch('/public/me', {
            headers: { Authorization: `Bearer ${saved.token}` },
          });
          known = true;
        } catch {
          clearGuest();
        }
        if (known) {
          // Start a fresh table session for the table just scanned.
          try {
            await apiFetch('/public/table-session', {
              method: 'POST',
              headers: { Authorization: `Bearer ${saved.token}` },
              body: JSON.stringify({ token }),
            });
            setGuest(saved);
          } catch (err) {
            clearGuest();
            setLoadError(errorText(err));
            setChecking(false);
            return;
          }
        }
      }
      setChecking(false);
    }
    init();
  }, [token]);

  if (checking) {
    return (
      <Shell>
        <p className="text-[#e7b9c5]">Loading…</p>
      </Shell>
    );
  }

  if (loadError || !scan) {
    return (
      <Shell>
        <h1 className="sv-title">Can&apos;t open this page</h1>
        <p className="mt-2 text-[#e7b9c5]">{loadError ?? 'Unknown error'}</p>
      </Shell>
    );
  }

  return (
    <Shell>
      <TopBar scan={scan} guestToken={guest?.token ?? null} />

      <div className="mt-6">
        {guest ? (
          <Home
            guestName={guest.name}
            restaurantName={scan.restaurant.name}
            installEvent={installEvent}
            onSignOut={() => {
              clearGuest();
              setGuest(null);
            }}
          />
        ) : (
          <Register
            token={token}
            onRegistered={(session) => {
              saveGuest(session);
              setGuest(session);
            }}
          />
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto min-h-screen max-w-md px-5 pt-5 pb-[max(3rem,env(safe-area-inset-bottom))]">{children}</main>;
}

// Logo on the left, restaurant and table in the centre, notification bell on the right.
function TopBar({ scan, guestToken }: { scan: ScanInfo; guestToken: string | null }) {
  const [infoOpen, setInfoOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [seen, setSeen] = useState<string[]>([]);
  const items = useGuestRequests(guestToken);

  useEffect(() => {
    setSeen(readSeen());
  }, []);

  const unread = (items ?? []).filter((r) => r.status !== 'OPEN' && !seen.includes(r.id)).length;

  function openNotifications() {
    const ids = (items ?? []).map((r) => r.id);
    const next = Array.from(new Set([...seen, ...ids]));
    writeSeen(next);
    setSeen(next);
    setNotifOpen(true);
  }

  return (
    <>
      <header className="flex items-center gap-3">
        <span className="shrink-0 text-2xl font-extrabold tracking-tight text-white" style={{ fontFamily: 'var(--font-manrope), sans-serif' }}>
          Serv<span className="text-[#e8557a]">X</span>
        </span>

        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          aria-label={`${scan.restaurant.name}, ${scan.outlet.name}, table ${scan.table.name}. Show details`}
          className="sv-kpi flex min-h-11 min-w-0 flex-1 items-center gap-2 px-3 text-left text-white"
        >
          <Store className="h-5 w-5 shrink-0 text-[#d9b77e]" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{scan.restaurant.name}</span>
            <span className="block truncate text-xs text-[#e7b9c5]">
              {scan.outlet.name} · Table {scan.table.name}
            </span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-[#e7b9c5]" aria-hidden />
        </button>

        {guestToken && (
          <button
            type="button"
            onClick={openNotifications}
            aria-label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
            className="relative grid h-11 w-11 shrink-0 place-items-center rounded-full border border-white/10 bg-[#2a0b15]/60 text-white"
          >
            <Bell className="h-5 w-5" aria-hidden />
            {unread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-[#e8557a] ring-2 ring-[#2a0b15]" />}
          </button>
        )}
      </header>

      {infoOpen && <InfoSheet scan={scan} onClose={() => setInfoOpen(false)} />}
      {notifOpen && <NotificationsSheet items={items} onClose={() => setNotifOpen(false)} />}
    </>
  );
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <button type="button" aria-label="Close" onClick={onClose} className="fixed inset-0 z-40 bg-black/60" />
      <div
        role="dialog"
        aria-label={title}
        className="fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[80dvh] max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-[#3a1020] p-5 pb-[max(env(safe-area-inset-bottom),20px)] shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <p className="text-lg font-bold text-white">{title}</p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-11 w-11 place-items-center rounded-full text-[#e7b9c5] hover:bg-white/5"
          >
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </>
  );
}

function InfoSheet({ scan, onClose }: { scan: ScanInfo; onClose: () => void }) {
  return (
    <Sheet title="Restaurant details" onClose={onClose}>
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-[#e7b9c5]">Restaurant</dt>
          <dd className="font-semibold text-white">{scan.restaurant.name}</dd>
        </div>
        <div>
          <dt className="text-[#e7b9c5]">Branch</dt>
          <dd className="font-semibold text-white">{scan.outlet.name}</dd>
        </div>
        <div>
          <dt className="text-[#e7b9c5]">Table</dt>
          <dd className="font-semibold text-white">{scan.table.name}</dd>
        </div>
      </dl>
      <p className="mt-4 text-xs text-[#e7b9c5]">
        Your table comes from the QR code you scanned and can’t be changed here.
      </p>
    </Sheet>
  );
}

function NotificationsSheet({ items, onClose }: { items: GuestRequest[] | null; onClose: () => void }) {
  return (
    <Sheet title="Service updates" onClose={onClose}>
      {items === null ? (
        <p className="py-6 text-center text-sm text-[#e7b9c5]">Loading…</p>
      ) : items.length === 0 ? (
        <p className="py-6 text-center text-sm text-[#e7b9c5]">No requests yet. Waiter updates appear here.</p>
      ) : (
        <ul className="divide-y divide-white/10">
          {items.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{titleCase(r.type)}</p>
                {r.note && <p className="truncate text-xs text-[#e7b9c5]">{r.note}</p>}
                <p className="text-xs text-[#c79aa6]">{timeAgo(r.createdAt)}</p>
              </div>
              <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold text-[#f7d6dc]">
                {STATUS_LABEL[r.status] ?? titleCase(r.status)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function Register({
  token,
  onRegistered,
}: {
  token: string;
  onRegistered: (session: GuestSession) => void;
}) {
  const [firstName, setFirstName] = useState('');
  const [phone, setPhone] = useState('+91 ');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function checkIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<VerifyResponse>('/public/checkin', {
        method: 'POST',
        body: JSON.stringify({ token, firstName, phone }),
      });
      onRegistered({
        token: result.customerToken,
        restaurantSlug: result.restaurant.slug,
        name: result.customer.name,
      });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sv-light p-6">
      <h2 className="sv-heading-light">Welcome! Let&apos;s get you started</h2>
      <p className="sv-desc-light mt-1">Tell us your name and mobile number to see the menu and request service.</p>

      <form onSubmit={checkIn} className="mt-6 space-y-4">
        <label className="block">
          <span className="text-sm text-[#806a72]">First name</span>
          <input
            required
            minLength={2}
            maxLength={40}
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="sv-input-light mt-1"
          />
        </label>

        <label className="block">
          <span className="text-sm text-[#806a72]">Mobile number (with country code)</span>
          <input
            type="tel"
            required
            inputMode="tel"
            placeholder="+91 98765 43210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="sv-input-light mt-1"
          />
        </label>

        <Feedback error={error} info={null} />

        <button type="submit" disabled={busy} className="sv-btn w-full">
          {busy ? 'Checking in…' : 'Continue'}
        </button>
      </form>
    </div>
  );
}

function Home({
  guestName,
  restaurantName,
  installEvent,
  onSignOut,
}: {
  guestName: string;
  restaurantName: string;
  installEvent: BeforeInstallPromptEvent | null;
  onSignOut: () => void;
}) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="space-y-4">
      {/* Welcome: restaurant photo on the right, faded into the burgundy background */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#2a0b15]/60 p-5">
        <div
          aria-hidden
          className="absolute inset-y-0 right-0 w-3/5 bg-cover bg-center opacity-70"
          style={{ backgroundImage: "url('/auth/bg-desktop.jpg')" }}
        />
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-[#2a0b15] via-[#2a0b15]/85 to-[#2a0b15]/20" />
        <div className="relative">
          <p className="text-2xl font-bold text-white">Hi {guestName} 👋</p>
          <p className="mt-1 text-base text-[#f7d6dc]">
            Welcome to <span className="font-semibold text-[#e8557a]">{restaurantName}</span>
          </p>
          <p className="mt-2 max-w-[70%] text-sm leading-relaxed text-[#e7b9c5]">
            Explore our menu, get assistance, earn rewards and more.
          </p>
        </div>
      </section>

      <InstallCard event={installEvent} />

      {/* Primary action: the menu */}
      <Link
        href="/menu"
        className="sv-kpi block overflow-hidden p-4 transition active:scale-[0.99] sm:p-5"
      >
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <UtensilsCrossed className="h-6 w-6 text-[#e07a94]" aria-hidden />
            <p className="mt-2 text-lg font-bold text-white">Browse Our Menu</p>
            <p className="mt-1 text-sm text-[#f7d6dc]">Explore dishes, prices and special offers.</p>
            <span className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-gradient-to-r from-[#e07a94] to-[#b23c59] px-5 text-sm font-semibold text-white shadow-lg shadow-[#b23c59]/30">
              View Menu <ArrowRight className="h-4 w-4" aria-hidden />
            </span>
          </div>
          <div
            aria-hidden
            className="grid h-24 w-24 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#e07a94]/40 to-[#4b0f1e] text-5xl"
          >
            🍝
          </div>
        </div>
      </Link>

      <div className="grid grid-cols-2 gap-3">
        <ActionCard href="/assist" icon={BellIcon} title="Waiter Assistance" note="Call a waiter or request service" />
        <ActionCard href="/loyalty" icon={Gift} title="Loyalty Card" note="Track your points and rewards" />
        <ActionCard href="/refer" icon={Gift} title="Refer a Friend" note="Invite friends and earn rewards" />
        <ActionCard href="/games" icon={Gamepad2} title="Games" note="Play fun games while you wait" />
      </div>

      <Link href="/review" className="sv-kpi flex min-h-16 items-center gap-4 p-4 transition active:scale-[0.99]">
        <Star className="h-7 w-7 shrink-0 fill-[#d9b77e] text-[#d9b77e]" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-white">Reviews &amp; Feedback</span>
          <span className="block text-xs text-[#e7b9c5]">Tell us about your experience</span>
        </span>
        <ArrowRight className="h-4 w-4 shrink-0 text-[#e7b9c5]" aria-hidden />
      </Link>

      <Link
        href="/loyalty"
        className="flex items-center gap-4 rounded-3xl bg-[#f7d6dc] p-4 text-[#35131f] shadow-lg transition active:scale-[0.99]"
      >
        <span className="text-4xl" aria-hidden>🎁</span>
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold leading-tight text-[#8e2b44]">Earn Rewards with Every Visit!</span>
          <span className="mt-1 block text-xs leading-snug text-[#5b3a44]">
            Order, collect points and unlock exciting offers.
          </span>
        </span>
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#8e2b44] text-white">
          <ArrowRight className="h-4 w-4" aria-hidden />
        </span>
      </Link>

      <div className="pt-2 text-center">
        {confirming ? (
          <div className="space-y-3">
            <p className="text-sm text-[#f7d6dc]">Sign out on this device? Your account is kept.</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="min-h-11 rounded-xl border border-white/15 text-sm text-[#f7d6dc] hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="min-h-11 rounded-xl bg-gradient-to-r from-[#e07a94] to-[#b23c59] text-sm font-semibold text-white"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="inline-flex min-h-11 items-center gap-2 text-sm text-[#e7b9c5] underline decoration-dotted"
          >
            <LogOut className="h-4 w-4" aria-hidden />
            Not you? Sign out on this device
          </button>
        )}
      </div>
    </div>
  );
}

// Lucide's bell icon, shown in the waiter card.
const BellIcon: LucideIcon = Bell;

// Install prompt for Android and desktop Chrome, and a short guide for iPhone, which has no prompt.
function InstallCard({ event }: { event: BeforeInstallPromptEvent | null }) {
  const [standalone, setStandalone] = useState(true);
  const [ios, setIos] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const nav = navigator as Navigator & { standalone?: boolean };
    setStandalone(window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true);
    setIos(/iPhone|iPad|iPod/.test(navigator.userAgent));
  }, []);

  if (standalone || done) return null;

  async function install() {
    if (!event) return;
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') setDone(true);
  }

  return (
    <section className="sv-kpi flex items-center gap-3 p-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-lg" aria-hidden>📲</span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-white">Add ServX to your phone</p>
        <p className="mt-0.5 text-xs text-[#e7b9c5]">
          {event
            ? 'Open the menu and service faster next time.'
            : ios
              ? 'Tap Share, then “Add to Home Screen”.'
              : 'Open your browser menu and choose “Install app” or “Add to Home screen”.'}
        </p>
      </div>
      {event && (
        <button
          type="button"
          onClick={install}
          className="min-h-11 shrink-0 rounded-xl bg-gradient-to-r from-[#e07a94] to-[#b23c59] px-4 text-sm font-semibold text-white"
        >
          Install
        </button>
      )}
    </section>
  );
}

function ActionCard({
  href,
  icon: Icon,
  title,
  note,
}: {
  href: string;
  icon: LucideIcon;
  title: string;
  note: string;
}) {
  return (
    <Link href={href} className="sv-kpi flex min-h-36 flex-col justify-between p-4 transition active:scale-[0.99]">
      <div className="flex items-start justify-between">
        <Icon className="h-6 w-6 text-[#e07a94]" aria-hidden />
        <span className="grid h-8 w-8 place-items-center rounded-full bg-white/10">
          <ArrowRight className="h-4 w-4 text-white" aria-hidden />
        </span>
      </div>
      <div className="mt-3">
        <p className="font-semibold text-white">{title}</p>
        <p className="mt-1 text-xs leading-snug text-[#e7b9c5]">{note}</p>
      </div>
    </Link>
  );
}

function Feedback({ error, info }: { error: string | null; info: string | null }) {
  if (error) return <p className="sv-error">{error}</p>;
  if (info) return <p className="text-sm text-[#806a72]">{info}</p>;
  return null;
}

export default function GuestEntryPage() {
  return (
    <Suspense fallback={null}>
      <GuestEntryContent />
    </Suspense>
  );
}
