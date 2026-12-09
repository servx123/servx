'use client';
import { Suspense } from 'react';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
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

// Modules with an href are live. The rest are placeholders for later phases.
const MODULES: { title: string; note: string; phase: string; href?: string; icon: string }[] = [
  { title: 'Menu', note: 'Browse dishes and prices', phase: 'Phase 4', href: '/menu', icon: '🍽️' },
  { title: 'Waiter Assistance', note: 'Call a waiter or ask for water', phase: 'Phase 5', href: '/assist', icon: '🔔' },
  { title: 'Loyalty Card', note: 'Your points and rewards', phase: 'Phase 6', href: '/loyalty', icon: '💳' },
  { title: 'Refer a Friend', note: 'Share your invite link', phase: 'Phase 7', href: '/refer', icon: '🎁' },
  { title: 'Games', note: 'Play while you wait', phase: 'Phase 8', href: '/games', icon: '🎮' },
  { title: 'Reviews & Feedback', note: 'Tell us how we did', phase: 'Phase 7', href: '/review', icon: '⭐' },
];

function errorText(err: unknown) {
  return err instanceof Error ? err.message : 'Something went wrong';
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

  const brand = scan.restaurant.brandColor;

  return (
    <Shell>
      {/* Hero: burgundy to rose gradient, tinted with the restaurant's brand colour */}
      <header
        className="relative overflow-hidden rounded-3xl p-6 text-white shadow-xl"
        style={{ background: `linear-gradient(120deg, #4b0f1e, ${brand}, #b23c59)` }}
      >
        <p className="text-xs uppercase tracking-widest text-[#f7d6dc]">
          {scan.outlet.name} · Table {scan.table.name}
        </p>
        <h1 className="sv-title mt-1 leading-tight text-white">{scan.restaurant.name}</h1>
        {scan.restaurant.welcomeMessage && (
          <p className="mt-2 text-sm text-[#f7d6dc]">{scan.restaurant.welcomeMessage}</p>
        )}
      </header>

      <div className="mt-6">
        {guest ? (
          <Home
            guestName={guest.name}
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
  return <main className="mx-auto min-h-screen max-w-md p-5 pb-12">{children}</main>;
}

function Register({
  token,
  onRegistered,
}: {
  token: string;
  onRegistered: (session: GuestSession) => void;
}) {
  const [step, setStep] = useState<'mobile' | 'code'>('mobile');
  const [mobile, setMobile] = useState('');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function requestCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/public/otp/request', {
        method: 'POST',
        body: JSON.stringify({ token, mobile }),
      });
      setStep('code');
      setInfo('We sent a 6-digit code to your number.');
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<VerifyResponse>('/public/otp/verify', {
        method: 'POST',
        body: JSON.stringify({
          token,
          mobile,
          code,
          name: name || undefined,
          email: email || undefined,
          marketingConsent,
        }),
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
      <p className="sv-desc-light mt-1">
        Verify your mobile number to see the menu, request service and earn rewards.
      </p>

      {step === 'mobile' ? (
        <form onSubmit={requestCode} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm text-[#806a72]">Mobile number</span>
            <input
              type="tel"
              required
              inputMode="tel"
              placeholder="10-digit mobile number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="sv-input-light mt-1"
            />
          </label>
          <Feedback error={error} info={info} />
          <button type="submit" disabled={busy} className="sv-btn w-full">
            {busy ? 'Sending…' : 'Send code'}
          </button>
        </form>
      ) : (
        <form onSubmit={verifyCode} className="mt-6 space-y-4">
          <label className="block">
            <span className="text-sm text-[#806a72]">6-digit code</span>
            <input
              required
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="sv-input-light mt-1 tracking-[0.4em]"
            />
          </label>

          <label className="block">
            <span className="text-sm text-[#806a72]">Your name (first visit only)</span>
            <input maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="sv-input-light mt-1" />
          </label>

          <label className="block">
            <span className="text-sm text-[#806a72]">Email (optional)</span>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="sv-input-light mt-1" />
          </label>

          <label className="flex items-start gap-3 text-sm text-[#806a72]">
            <input
              type="checkbox"
              checked={marketingConsent}
              onChange={(e) => setMarketingConsent(e.target.checked)}
              className="mt-1 accent-[#b23c59]"
            />
            <span>Send me offers and updates from this restaurant (optional).</span>
          </label>

          <Feedback error={error} info={info} />

          <button type="submit" disabled={busy} className="sv-btn w-full">
            {busy ? 'Checking…' : 'Verify and continue'}
          </button>

          <button
            type="button"
            onClick={() => {
              setStep('mobile');
              setCode('');
              setError(null);
              setInfo(null);
            }}
            className="w-full text-sm text-[#806a72] underline"
          >
            Use a different number
          </button>
        </form>
      )}
    </div>
  );
}

function Home({ guestName, onSignOut }: { guestName: string; onSignOut: () => void }) {
  return (
    <div className="space-y-5">
      <p className="text-lg text-white">Hi {guestName} 👋</p>

      <div className="grid grid-cols-2 gap-3">
        {MODULES.map((module) => {
          const content = (
            <>
              <div className="mb-2 text-2xl">{module.icon}</div>
              <p className="font-semibold text-[#35131f]">{module.title}</p>
              <p className="mt-1 text-xs text-[#806a72]">{module.note}</p>
              {!module.href && <p className="mt-3 text-xs text-[#a18b92]">Coming in {module.phase}</p>}
            </>
          );

          return module.href ? (
            <Link key={module.title} href={module.href} className="sv-blush block p-4 transition hover:-translate-y-0.5">
              {content}
            </Link>
          ) : (
            <div key={module.title} className="sv-blush block p-4 opacity-70">
              {content}
            </div>
          );
        })}
      </div>

      <button onClick={onSignOut} className="w-full text-sm text-[#e7b9c5] underline">
        Not you? Sign out on this device
      </button>
    </div>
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
