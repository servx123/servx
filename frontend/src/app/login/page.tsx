'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Apple, ArrowLeft, ArrowRight, Building2, Mail, User, UserPlus, LogIn } from 'lucide-react';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';
import { AuthLayout, authCard, authInput, authLabel, authPrimary, authSecondary } from './_components/AuthLayout';
import { PasswordInput } from './_components/PasswordInput';
import { PASSWORD_RULES, passwordIsStrong, passwordStrength } from './_components/password-rules';
import { HelpLinks, HelpSheet } from './_components/HelpPanels';

// The server sets the session as an HTTP-only cookie, so only the user is returned.
type AuthResponse = {
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    organizationId: string;
    outletId: string | null;
  };
};

// signin and signup are the two tabs. forgot is the password help screen.
type View = 'signin' | 'signup' | 'forgot';

const tabBase = 'flex min-h-9 items-center justify-center gap-2 rounded-lg text-xs font-semibold transition';

export default function LoginPage() {
  const router = useRouter();
  const [view, setView] = useState<View>('signin');
  const [restaurantName, setRestaurantName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [login, setLogin] = useState('');
  const [businessCode, setBusinessCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [help, setHelp] = useState<'support' | 'faq' | null>(null);

  const isSignup = view === 'signup';
  const strength = passwordStrength(password);

  function switchView(next: View) {
    setView(next);
    setError(null);
    setPassword('');
    setConfirm('');
  }

  // Create-account button stays off until every rule passes and the terms are accepted.
  const signupReady =
    passwordIsStrong(password) && password === confirm && confirm.length > 0 && acceptedTerms;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    if (loading) return;

    if (isSignup && password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const data = isSignup
        ? await apiFetch<AuthResponse>('/auth/register', {
            method: 'POST',
            body: JSON.stringify({ restaurantName, name, email, password }),
          })
        : await apiFetch<AuthResponse>('/auth/login', {
            method: 'POST',
            body: JSON.stringify({ login, password, businessCode: businessCode.trim() || undefined }),
          });
      // Remove any token saved by an older version, then keep only the user details.
      localStorage.removeItem(TOKEN_KEY);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout>
      {view === 'forgot' ? (
        <section className={`${authCard} space-y-3`}>
          <button type="button" onClick={() => switchView('signin')} className="flex min-h-8 items-center gap-2 text-xs text-[#e7b9c5] hover:text-white">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </button>
          <div>
            <p className="text-xl font-bold text-white">Forgot your password?</p>
            <p className="mt-2 text-sm leading-relaxed text-[#f0c9d3]">
              Password reset by email isn&apos;t set up yet. Send us a message with your restaurant name and we&apos;ll help you get back in.
            </p>
          </div>
          <button type="button" onClick={() => setHelp('support')} className={authPrimary}>
            Contact support <ArrowRight className="h-4 w-4" />
          </button>
        </section>
      ) : (
        <form onSubmit={handleSubmit} className={`${authCard} space-y-2.5 md:space-y-3`}>
          {/* Sign In / Create Account tabs */}
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-2xl border border-[#e07a94]/20 bg-[#2a0b15]/60 p-1">
            <button
              type="button"
              role="tab"
              aria-selected={!isSignup}
              onClick={() => switchView('signin')}
              className={`${tabBase} ${!isSignup ? 'bg-gradient-to-r from-[#e07a94] to-[#b23c59] text-white shadow-lg' : 'text-[#e7b9c5] hover:text-white'}`}
            >
              <LogIn className="h-4 w-4" /> Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignup}
              onClick={() => switchView('signup')}
              className={`${tabBase} ${isSignup ? 'bg-gradient-to-r from-[#e07a94] to-[#b23c59] text-white shadow-lg' : 'text-[#e7b9c5] hover:text-white'}`}
            >
              <UserPlus className="h-4 w-4" /> Create Account
            </button>
          </div>

          {isSignup && (
            <>
              <label className="block">
                <span className={authLabel}>Restaurant / Cafe name</span>
                <span className="relative block">
                  <Building2 className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c79aa6]" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={restaurantName}
                    onChange={(e) => setRestaurantName(e.target.value)}
                    placeholder="Cafe Aroma"
                    className={`${authInput} pl-11`}
                  />
                </span>
              </label>

              <label className="block">
                <span className={authLabel}>Owner&apos;s full name</span>
                <span className="relative block">
                  <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c79aa6]" />
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ravi Kumar"
                    className={`${authInput} pl-11`}
                  />
                </span>
              </label>
            </>
          )}

          {!isSignup && (
            <label className="block">
              <span className={authLabel}>Business code (staff only)</span>
              <input
                value={businessCode}
                onChange={(e) => setBusinessCode(e.target.value.toUpperCase().slice(0, 5))}
                placeholder="5-character code from your owner"
                maxLength={5}
                autoComplete="off"
                className={`${authInput} uppercase tracking-widest`}
              />
            </label>
          )}

          <label className="block">
            <span className={authLabel}>{isSignup ? 'Business email' : 'Username or email'}</span>
            <span className="relative block">
              <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#c79aa6]" />
              <input
                type={isSignup ? 'email' : 'text'}
                required
                value={isSignup ? email : login}
                onChange={(e) => (isSignup ? setEmail(e.target.value) : setLogin(e.target.value))}
                placeholder={isSignup ? 'owner@cafe-aroma.test' : 'Enter your username or email'}
                autoComplete={isSignup ? 'email' : 'username'}
                className={`${authInput} pl-11`}
              />
            </span>
          </label>

          <div className="block">
            <span className={authLabel}>Password</span>
            <div className="mt-1.5">
              <PasswordInput
                value={password}
                onChange={setPassword}
                placeholder={isSignup ? 'Create a strong password' : 'Enter your password'}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
                minLength={isSignup ? 8 : 6}
                ariaLabel="Password"
              />
            </div>
          </div>

          {isSignup && (
            <>
              {/* Strength meter and the rules, shown while typing */}
              <div className="space-y-1.5">
                <div className="flex gap-1.5" aria-hidden>
                  {PASSWORD_RULES.map((r, i) => (
                    <span
                      key={r.id}
                      className={`h-1.5 flex-1 rounded-full transition ${
                        i < strength.passed ? (strength.passed < 3 ? 'bg-[#e07a94]/60' : 'bg-[#e07a94]') : 'bg-[#2a0b15]'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-[#e7b9c5]">{strength.label ? `Password strength: ${strength.label}` : 'Password strength'}</p>
                <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px]">
                  {PASSWORD_RULES.map((r) => {
                    const ok = r.test(password);
                    return (
                      <li key={r.id} className={ok ? 'text-[#f7d6dc]' : 'text-[#c79aa6]'}>
                        {ok ? '✓' : '•'} {r.label}
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="block">
                <span className={authLabel}>Confirm password</span>
                <div className="mt-1.5">
                  <PasswordInput
                    value={confirm}
                    onChange={setConfirm}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    ariaLabel="Confirm password"
                  />
                </div>
                {confirm.length > 0 && confirm !== password && (
                  <p className="mt-1 text-xs text-[#e07a94]">Passwords don&apos;t match yet.</p>
                )}
              </div>

              <label className="flex items-start gap-2.5 text-xs text-[#f0c9d3]">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#e07a94]"
                />
                <span>
                  I agree to the <span className="underline decoration-dotted">Terms and Conditions</span> and the{' '}
                  <span className="underline decoration-dotted">Privacy Policy</span>.
                  <span className="mt-1 block text-xs text-[#c79aa6]">The policy pages are not published yet.</span>
                </span>
              </label>
            </>
          )}

          {!isSignup && (
            <div className="flex justify-end">
              <button type="button" onClick={() => switchView('forgot')} className="min-h-8 text-xs font-medium text-[#e07a94] underline decoration-dotted hover:text-white">
                Forgot Password?
              </button>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded-xl border border-[#e07a94]/40 bg-[#4b0f1e]/80 px-3 py-2 text-sm text-[#f7d6dc]">
              {error}
            </p>
          )}

          <button type="submit" disabled={loading || (isSignup && !signupReady)} className={authPrimary}>
            {loading
              ? isSignup
                ? 'Creating account…'
                : 'Signing in…'
              : isSignup
                ? 'Create My Account'
                : 'Sign In'}
            {!loading && <ArrowRight className="h-4 w-4" />}
          </button>

          {isSignup && (
            <p className="text-center text-xs text-[#c79aa6]">You become the owner. You can add outlets, tables and staff after signing in.</p>
          )}

          {!isSignup && (
            <div className="space-y-2">
              <div className="flex items-center gap-3 text-[11px] text-[#c79aa6]">
                <span className="h-px flex-1 bg-white/10" /> or continue with <span className="h-px flex-1 bg-white/10" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button type="button" disabled title="Google sign-in isn't set up yet" className={authSecondary}>
                  <span className="text-base font-bold">
                    <span className="text-[#4285F4]">G</span>
                    <span className="text-[#EA4335]">o</span>
                    <span className="text-[#FBBC05]">o</span>
                    <span className="text-[#4285F4]">g</span>
                    <span className="text-[#34A853]">l</span>
                    <span className="text-[#EA4335]">e</span>
                  </span>
                </button>
                <button type="button" disabled title="Apple sign-in isn't set up yet" className={authSecondary}>
                  <Apple className="h-4 w-4" /> Apple
                </button>
              </div>
              <p className="text-center text-[11px] text-[#c79aa6]">Google and Apple sign-in aren&apos;t set up yet.</p>
            </div>
          )}
        </form>
      )}

      {view !== 'forgot' && (
        <div className="space-y-2 md:space-y-2.5">
          <HelpLinks onSupport={() => setHelp('support')} onFaq={() => setHelp('faq')} />
          <p className="text-center text-xs text-[#e7b9c5]">
            {isSignup ? 'Already have an account?' : 'Don’t have an account?'}{' '}
            <button
              type="button"
              onClick={() => switchView(isSignup ? 'signin' : 'signup')}
              className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[#e07a94] hover:text-white"
            >
              {isSignup ? 'Sign in' : 'Create Account'} <ArrowRight className="h-4 w-4" />
            </button>
          </p>
        </div>
      )}

      {help && <HelpSheet kind={help} onClose={() => setHelp(null)} />}
    </AuthLayout>
  );
}
