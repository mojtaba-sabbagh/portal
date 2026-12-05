import { NextResponse } from 'next/server';
import { getAdminEmails } from '@/lib/admin';
import {
  PORTAL_SESSION_COOKIE,
  createPortalSession,
  getCookieSecure,
  getSessionCookieOptions,
} from '@/lib/sso';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const username = String(body.username || '');
  const password = String(body.password || '');

  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD) {
    console.error('[auth] ADMIN_USERNAME / ADMIN_PASSWORD are not configured');
    return NextResponse.json(
      { success: false, message: 'ورود مدیر پیکربندی نشده است' },
      { status: 500 },
    );
  }

  if (username !== process.env.ADMIN_USERNAME || password !== process.env.ADMIN_PASSWORD) {
    return NextResponse.json(
      { success: false, message: 'نام کاربری یا رمز عبور نادرست است' },
      { status: 401 },
    );
  }

  // The password login is a fallback for the SSO email flow, so it must mint the
  // same portal session the admin layout checks — otherwise the panel bounces
  // straight back to the login page.
  const adminEmail = getAdminEmails()[0];

  const response = NextResponse.json({
    success: true,
    name: username,
    email: adminEmail ?? null,
  });

  response.cookies.set('adminName', username, {
    httpOnly: true,
    sameSite: 'lax',
    secure: getCookieSecure(),
    path: '/',
    maxAge: 60 * 60 * 24,
  });

  if (adminEmail) {
    response.cookies.set(PORTAL_SESSION_COOKIE, createPortalSession(adminEmail), getSessionCookieOptions());
  }

  return response;
}
