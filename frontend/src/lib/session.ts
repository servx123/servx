import { USER_KEY } from './api';

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  role: string;
  organizationId: string;
};

// Reads the logged-in user saved at login. Use only inside useEffect (browser-only).
export function getStoredUser(): StoredUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? (JSON.parse(raw) as StoredUser) : null;
}

// Mirrors the backend rule. The backend still enforces it; this only hides buttons.
export function canManageRestaurant(role?: string): boolean {
  return role === 'OWNER' || role === 'MANAGER';
}
