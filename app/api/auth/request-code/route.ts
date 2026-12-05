import { NextResponse } from 'next/server';
import { sendLoginCode } from '@/lib/mail';
import type { MailResult } from '@/lib/mail';
import {
  LOGIN_CHALLENGE_COOKIE,
  createLoginChallenge,
  generateLoginCode,
  getChallengeCookieOptions,
  isAllowedEmail,
  isValidEmail,
  normalizeEmail,
} from '@/lib/sso';

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const email = normalizeEmail(String(body.email || ''));

  if (!isValidEmail(email) || !isAllowedEmail(email)) {
    return NextResponse.json({ message: 'ایمیل مجاز نیست' }, { status: 400 });
  }

  const code = generateLoginCode();

  let mailResult: MailResult;
  try {
    mailResult = await sendLoginCode(email, code);
  } catch (error) {
    console.error('[auth] unexpected failure while sending login code:', error);
    return NextResponse.json(
      { message: 'ارسال ایمیل ناموفق بود. لطفاً دوباره تلاش کنید یا با مدیر سامانه تماس بگیرید.' },
      { status: 502 },
    );
  }

  const isProduction = process.env.NODE_ENV === 'production';

  // Never let an SMTP outage look like a successful send: tell the client so the
  // button stops spinning and the user gets a real error.
  if (!mailResult.sent && isProduction) {
    console.error('[auth] login code could not be emailed:', mailResult.error);
    return NextResponse.json(
      { message: 'ارسال ایمیل ناموفق بود. لطفاً با مدیر سامانه تماس بگیرید.' },
      { status: 502 },
    );
  }

  const responseBody: { success: boolean; emailSent: boolean; devCode?: string } = {
    success: true,
    emailSent: mailResult.sent,
  };

  // Outside production the code stays reachable so a broken SMTP server does not
  // lock the operator out of their own admin panel.
  if (!mailResult.sent && mailResult.devCode) {
    responseBody.devCode = mailResult.devCode;
  }

  const response = NextResponse.json(responseBody);
  response.cookies.set(
    LOGIN_CHALLENGE_COOKIE,
    createLoginChallenge(email, code),
    getChallengeCookieOptions(),
  );

  return response;
}
