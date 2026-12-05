import { NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, getCookieSecure, getSessionCookieOptions } from '@/lib/sso';

export async function POST() {
  const response = NextResponse.json({ success: true });

  response.cookies.set(PORTAL_SESSION_COOKIE, '', {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });

  // Clear the password-login cookie as well; it is httpOnly, so the browser
  // cannot remove it on its own.
  response.cookies.set('adminName', '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: getCookieSecure(),
    path: '/',
    maxAge: 0,
  });

  return response;
}
