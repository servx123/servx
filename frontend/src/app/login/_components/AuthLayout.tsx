import { ShieldCheck, TrendingUp } from 'lucide-react';

// Shared frame for every sign-in screen. It fills exactly one screen with no page scroll.
// Phones get the portrait background, tablets and desktops get the landscape one.
// Brand text sits above the card on phones and beside it on desktop.
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex h-dvh flex-col overflow-y-auto px-4 pb-2 pt-[max(env(safe-area-inset-top),10px)] md:px-10 md:py-4">
      <div
        aria-hidden
        className="fixed inset-0 -z-10 bg-cover bg-center md:hidden"
        style={{ backgroundImage: "url('/auth/bg-mobile.jpg')" }}
      />
      <div
        aria-hidden
        className="fixed inset-0 -z-10 hidden bg-cover bg-center md:block"
        style={{ backgroundImage: "url('/auth/bg-desktop.jpg')" }}
      />

      <div className="mx-auto my-auto flex w-full max-w-md flex-none flex-col gap-5 md:max-w-5xl md:grid md:grid-cols-2 md:items-center md:gap-10">
        <BrandPanel />
        <div className="min-h-0 space-y-2.5 md:space-y-3">{children}</div>
      </div>

      <p className="mx-auto mt-1.5 flex flex-none items-center gap-2 rounded-full border border-white/10 bg-[#2a0b15]/55 px-2.5 py-1 text-[10px] text-[#f0c9d3] backdrop-blur-md md:mt-2">
        <ShieldCheck className="h-3.5 w-3.5 text-[#e8557a]" /> Your data is safe with us
        <span className="text-[#e7b9c5]/60">·</span>
        <span className="text-[#e7b9c5]/80">Powered by ADcend</span>
      </p>
    </main>
  );
}

function BrandPanel() {
  return (
    <div className="relative text-left">
      <Logo />
      <div aria-hidden className="absolute right-0 top-0 flex items-center gap-2 rounded-xl border border-white/10 bg-[#2a0b15]/60 px-2.5 py-1.5 backdrop-blur-md md:hidden">
        <TrendingUp className="h-4 w-4 text-[#e8557a]" />
        <span className="text-[11px] font-semibold leading-tight text-white">
          Grow <span className="block font-normal text-[#f0c9d3]">with ServX</span>
        </span>
      </div>
      <p className="mt-2 text-xl font-bold leading-tight text-white md:mt-3 md:text-[30px]">
        Grow Smarter. <span className="block text-[#e8557a]">Serve Better.</span>
      </p>
      <p className="mt-1 max-w-[17rem] text-xs leading-snug text-[#f0c9d3] md:mx-0 md:max-w-sm md:text-sm">
        The complete growth platform for your restaurant or cafe.
      </p>
    </div>
  );
}

// Wordmark with a thin orbit line around the X, as in the reference.
export function Logo() {
  return (
    <div className="relative inline-block text-[30px] font-extrabold leading-none tracking-tight text-white md:text-[48px]" style={{ fontFamily: 'var(--font-manrope), sans-serif' }}>
      Serv
      <span className="relative inline-block text-[#e8557a]">
        X
        <svg aria-hidden viewBox="0 0 120 60" className="pointer-events-none absolute left-1/2 top-1/2 h-[110%] w-[175%] -translate-x-1/2 -translate-y-1/2 overflow-visible" fill="none">
          <ellipse cx="60" cy="30" rx="52" ry="13" stroke="#e8557a" strokeWidth="2" transform="rotate(-20 60 30)" />
        </svg>
      </span>
    </div>
  );
}

// Glass card used by every auth view.
export const authCard = 'rounded-2xl border border-white/10 bg-[#2a0b15]/55 p-3 shadow-2xl backdrop-blur-xl sm:p-4 md:p-5';

export const authInput =
  'mt-1 min-h-9 w-full rounded-lg border border-white/10 bg-[#1a0610]/60 px-3 text-sm text-white placeholder:text-[#b98a97] outline-none transition focus:border-[#e8557a] focus:ring-2 focus:ring-[#e8557a]/30 md:min-h-10';

export const authLabel = 'text-xs font-medium text-[#f7d6dc]';

export const authPrimary =
  'flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#e8557a] to-[#b23c59] px-4 text-sm font-semibold text-white shadow-lg shadow-[#b23c59]/30 transition active:scale-[0.99] disabled:opacity-60 md:min-h-10';

export const authSecondary =
  'flex min-h-9 items-center justify-center gap-2 rounded-lg border border-white/15 px-3 text-xs font-medium text-[#f7d6dc] transition hover:bg-white/5';
