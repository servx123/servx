'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { apiFetch, TOKEN_KEY, USER_KEY } from '@/lib/api';

type LoginResponse = {
  accessToken: string;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
    organizationId: string;
  };
};

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const data = await apiFetch<LoginResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem(TOKEN_KEY, data.accessToken);
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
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
          <p className="mt-1 text-sm text-[#f7d6dc]">Sign in to your restaurant dashboard</p>
        </div>

        {/* Form: light floating card */}
        <form onSubmit={handleSubmit} className="sv-light space-y-4 p-6">
          <label className="block">
            <span className="text-sm text-[#806a72]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="sv-input-light mt-1"
              placeholder="owner@cafe-aroma.test"
            />
          </label>

          <label className="block">
            <span className="text-sm text-[#806a72]">Password</span>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="sv-input-light mt-1"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-[#b23c59] bg-[#f8d3dd] px-3 py-2 text-sm text-[#8e2b44]">{error}</p>
          )}

          <button type="submit" disabled={loading} className="sv-btn w-full">
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </div>
    </main>
  );
}
