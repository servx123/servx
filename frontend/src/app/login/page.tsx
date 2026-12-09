'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';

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

type Mode = 'signin' | 'signup';

const inactiveTab = 'w-full rounded-xl border border-[#b23c59] px-3 py-2 text-sm text-[#8e2b44]';

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('signin');
  const [restaurantName, setRestaurantName] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isSignup = mode === 'signup';

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
    setPassword('');
    setConfirm('');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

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
            body: JSON.stringify({ login, password }),
          });
      // Remove any token saved by an older version, then keep only the user details.
      localStorage.removeItem(TOKEN_KEY);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-sm space-y-6">
        {/* Brand panel: burgundy to rose gradient */}
        <div className="sv-promo p-6 text-center">
          <p className="sv-title text-[34px]">
            Serv<span className="text-[#f7d6dc]">X</span>
          </p>
          <p className="mt-1 text-sm text-[#f7d6dc]">
            {isSignup ? 'Create your restaurant account' : 'Sign in to your restaurant dashboard'}
          </p>
        </div>

        {/* Form: light floating card */}
        <form onSubmit={handleSubmit} className="sv-light space-y-4 p-6">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className={isSignup ? inactiveTab : 'sv-btn w-full'}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={isSignup ? 'sv-btn w-full' : inactiveTab}
            >
              Create account
            </button>
          </div>

          {isSignup && (
            <>
              <label className="block">
                <span className="text-sm text-[#806a72]">Restaurant name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={restaurantName}
                  onChange={(e) => setRestaurantName(e.target.value)}
                  className="sv-input-light mt-1"
                  placeholder="Cafe Aroma"
                />
              </label>

              <label className="block">
                <span className="text-sm text-[#806a72]">Your name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="sv-input-light mt-1"
                />
              </label>
            </>
          )}

          <label className="block">
            <span className="text-sm text-[#806a72]">{isSignup ? 'Email' : 'Username or email'}</span>
            <input
              type={isSignup ? 'email' : 'text'}
              required
              value={isSignup ? email : login}
              onChange={(e) => (isSignup ? setEmail(e.target.value) : setLogin(e.target.value))}
              className="sv-input-light mt-1"
              placeholder={isSignup ? 'owner@cafe-aroma.test' : 'e.g. ravi or owner@cafe-aroma.test'}
              autoComplete={isSignup ? 'email' : 'username'}
            />
          </label>

          <label className="block">
            <span className="text-sm text-[#806a72]">
              {isSignup ? 'Password (at least 8 characters)' : 'Password'}
            </span>
            <input
              type="password"
              required
              minLength={isSignup ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="sv-input-light mt-1"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
            />
          </label>

          {isSignup && (
            <label className="block">
              <span className="text-sm text-[#806a72]">Confirm password</span>
              <input
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="sv-input-light mt-1"
                autoComplete="new-password"
              />
            </label>
          )}

          {error && (
            <p className="rounded-xl border border-[#b23c59] bg-[#fbe4ea] px-3 py-2 text-sm text-[#8e2b44]">{error}</p>
          )}

          <button type="submit" disabled={loading} className="sv-btn w-full">
            {loading
              ? isSignup
                ? 'Creating account…'
                : 'Signing in…'
              : isSignup
                ? 'Create account'
                : 'Sign in'}
          </button>

          {isSignup && (
            <p className="text-center text-xs text-[#806a72]">
              You become the owner. You can add staff and tables after signing in.
            </p>
          )}
        </form>
      </div>
    </main>
  );
}
