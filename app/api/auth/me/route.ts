import { NextResponse } from 'next/server';
import { PORTAL_SESSION_COOKIE, readCookieValue, readPortalSession } from '@/lib/sso';

export async function GET(req: Request) {
  const session = readPortalSession(readCookieValue(req.headers.get('cookie'), PORTAL_SESSION_COOKIE));

  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      email: session.email,
    },
  });
}
