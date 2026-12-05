import { NextResponse } from 'next/server';
import {
  LOGIN_CHALLENGE_COOKIE,
  PORTAL_SESSION_COOKIE,
  createPortalSession,
  getSessionCookieOptions,
  readCookieValue,
  verifyLoginChallenge,
} from '@/lib/sso';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const code = String(body.code || '');
  const challenge = readCookieValue(req.headers.get('cookie'), LOGIN_CHALLENGE_COOKIE);
  const email = verifyLoginChallenge(challenge, code);

  if (!email) {
    return NextResponse.json({ message: 'کد ورود معتبر نیست' }, { status: 401 });
  }

  const response = NextResponse.json({ success: true, email });
  response.cookies.set(PORTAL_SESSION_COOKIE, createPortalSession(email), getSessionCookieOptions());
  response.cookies.set(LOGIN_CHALLENGE_COOKIE, '', {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });

  return response;
}
