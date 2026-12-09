import type { CookieOptions, Response } from 'express';

export const SESSION_COOKIE = 'servx_session';

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;

// The frontend and API are on different domains, so the cookie must be sent cross-site.
// That requires SameSite=None and Secure. JavaScript cannot read an HTTP-only cookie.
const options: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'none',
  path: '/',
};

export function setSessionCookie(res: Response, token: string) {
  res.cookie(SESSION_COOKIE, token, { ...options, maxAge: TWELVE_HOURS_MS });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(SESSION_COOKIE, options);
}
