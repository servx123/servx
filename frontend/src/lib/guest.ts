// Guest sessions are kept separate from staff logins.
export type GuestSession = {
  token: string;
  restaurantSlug: string;
  name: string;
};

const GUEST_KEY = 'servx_guest';

export function saveGuest(session: GuestSession) {
  localStorage.setItem(GUEST_KEY, JSON.stringify(session));
}

export function loadGuest(): GuestSession | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(GUEST_KEY);
  return raw ? (JSON.parse(raw) as GuestSession) : null;
}

export function clearGuest() {
  localStorage.removeItem(GUEST_KEY);
}
