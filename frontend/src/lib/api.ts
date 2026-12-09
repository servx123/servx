const API_URL = process.env.NEXT_PUBLIC_API_URL;

export const TOKEN_KEY = 'servx_token';
export const USER_KEY = 'servx_user';

// Small wrapper around fetch: adds the API base URL and the login token,
// and turns error responses into readable Error objects.
export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem(TOKEN_KEY) : null;

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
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
