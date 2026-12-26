import { NextResponse } from 'next/server';
import { getAdminEmails } from './admin';
import {
  PORTAL_SESSION_COOKIE,
  normalizeEmail,
  readCookieValue,
  readPortalSession,
  verifyUserToken,
} from './sso';

/**
 * Camera subsystem access control.
 *
 * Two authentication paths are accepted:
 *  1. Portal session cookie (`portal_sso_session`) — set by the internal
 *     password login (`/admin/login`) and by the central email-code login
 *     (`/login`).
 *  2. Central SSO Bearer token (`Authorization: Bearer <access_token>`) issued
 *     by `/api/sso/token` to the `cameras` client.
 *
 * In both cases the email must be on CAMERA_ALLOWED_EMAILS. When that variable
 * is unset it falls back to the portal admin allowlist, so admins are never
 * locked out of the cameras page.
 */

export const CAMERA_TOKEN_AUDIENCE = 'cameras';

export function getCameraAllowedEmails(): string[] {
  const configured = (process.env.CAMERA_ALLOWED_EMAILS || '')
    .split(/[,\s]+/)
    .map((email) => normalizeEmail(email))
    .filter(Boolean);

  if (configured.length > 0) {
    return Array.from(new Set(configured));
  }

  return getAdminEmails();
}

export function isCameraAllowedEmail(email?: string | null): boolean {
  if (!email) return false;
  return getCameraAllowedEmails().includes(normalizeEmail(email));
}

export type CameraAuth = {
  email: string;
  via: 'portal-session' | 'sso-token';
};

export type CameraAuthResult =
  | { ok: true; auth: CameraAuth }
  | { ok: false; response: NextResponse };

export function authenticateCameraRequest(req: Request): CameraAuthResult {
  const cookieHeader = req.headers.get('cookie');

  // 1. Portal session cookie (internal users + central email login)
  const cookieValue = readCookieValue(cookieHeader, PORTAL_SESSION_COOKIE);
  const session = readPortalSession(cookieValue);
  if (session?.email) {
    if (isCameraAllowedEmail(session.email)) {
      return { ok: true, auth: { email: session.email, via: 'portal-session' } };
    }
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'حساب شما اجازه دسترسی به بخش دوربین‌ها را ندارد.' },
        { status: 403 },
      ),
    };
  }

  // 2. Central SSO Bearer token
  const authorization = req.headers.get('authorization') || '';
  if (authorization.toLowerCase().startsWith('bearer ')) {
    const token = authorization.slice(7).trim();
    const payload = verifyUserToken(token, CAMERA_TOKEN_AUDIENCE);
    if (payload?.email) {
      if (isCameraAllowedEmail(payload.email)) {
        return { ok: true, auth: { email: normalizeEmail(payload.email), via: 'sso-token' } };
      }
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'حساب شما اجازه دسترسی به بخش دوربین‌ها را ندارد.' },
          { status: 403 },
        ),
      };
    }
    return {
      ok: false,
      response: NextResponse.json({ error: 'توکن احراز هویت نامعتبر یا منقضی شده است.' }, { status: 401 }),
    };
  }

  return {
    ok: false,
    response: NextResponse.json({ error: 'احراز هویت لازم است. لطفاً وارد شوید.' }, { status: 401 }),
  };
}
