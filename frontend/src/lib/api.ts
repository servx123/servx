const API_URL = process.env.NEXT_PUBLIC_API_URL;

// Kept only so old values can be cleared on sign-out. Staff sign-in no longer uses it.
export const TOKEN_KEY = 'servx_token';
export const USER_KEY = 'servx_user';

// Small wrapper around fetch. Staff sign-in lives in an HTTP-only cookie, which is sent
// with every request. The X-Requested-With header is required for changes (CSRF protection).
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'servx',
      ...options.headers,
    },
  });

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message;
    throw new Error(message ?? `Request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}
