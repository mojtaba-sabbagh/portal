import crypto from 'crypto';

export type SsoClient = {
  id: string;
  name: string;
  redirectUris: string[];
  secret?: string;
};

export type PortalSession = {
  email: string;
  exp: number;
  iat: number;
};

type SignedPayload<T> = T & {
  exp: number;
  iat: number;
};

const encoder = new TextEncoder();

export const PORTAL_SESSION_COOKIE = 'portal_sso_session';
export const LOGIN_CHALLENGE_COOKIE = 'portal_login_challenge';

const DEFAULT_SESSION_SECONDS = 60 * 60 * 8;
const DEFAULT_CODE_SECONDS = 60 * 2;
const DEFAULT_LOGIN_CHALLENGE_SECONDS = 60 * 10;

export function getSsoIssuer() {
  return process.env.SSO_ISSUER || process.env.NEXT_PUBLIC_PORTAL_URL || 'http://localhost:4000';
}

export function getSessionMaxAgeSeconds() {
  return Number(process.env.SSO_SESSION_SECONDS || DEFAULT_SESSION_SECONDS);
}

/**
 * Cookies are Secure by default in production. Set COOKIE_SECURE=false when the
 * portal is reached over plain HTTP, otherwise the browser silently drops the
 * session cookie and the login page loops back to itself.
 */
export function getCookieSecure() {
  const override = process.env.COOKIE_SECURE;
  if (override === 'true') return true;
  if (override === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: getCookieSecure(),
    path: '/',
    maxAge: getSessionMaxAgeSeconds(),
  };
}

export function getChallengeCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: getCookieSecure(),
    path: '/',
    maxAge: DEFAULT_LOGIN_CHALLENGE_SECONDS,
  };
}

export function getClients(): SsoClient[] {
  if (!process.env.SSO_CLIENTS) {
    return [
      {
        id: 'suggestion',
        name: 'سامانه پیشنهادات',
        redirectUris: [`${getSsoIssuer()}/suggestion`],
        secret: 'change-me',
      },
      {
        id: 'cameras',
        name: 'سامانه مدیریت دوربین‌ها',
        redirectUris: [`${getSsoIssuer()}/cameras`],
        secret: process.env.SSO_CLIENT_SECRET_CAMERAS || 'change-me',
      },
    ];
  }

  try {
    const clients = JSON.parse(process.env.SSO_CLIENTS) as SsoClient[];
    return Array.isArray(clients) ? clients : [];
  } catch {
    return [];
  }
}

export function getClient(clientId: string) {
  return getClients().find((client) => client.id === clientId);
}

export function isAllowedRedirect(client: SsoClient, redirectUri: string) {
  return client.redirectUris.includes(redirectUri);
}

export function getClientSecret(client: SsoClient) {
  return client.secret || process.env[`SSO_CLIENT_SECRET_${client.id.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`];
}

export function isAllowedEmail(email: string) {
  const normalizedEmail = normalizeEmail(email);
  const allowedDomains = (process.env.SSO_ALLOWED_DOMAINS || '')
    .split(',')
    .map((domain) => domain.trim().toLowerCase())
    .filter(Boolean);

  if (allowedDomains.length === 0) {
    return true;
  }

  const domain = normalizedEmail.split('@')[1];
  return allowedDomains.includes(domain);
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

/** Reads a single cookie out of a raw `Cookie` header, percent-decoding it. */
export function readCookieValue(cookieHeader: string | null | undefined, name: string) {
  if (!cookieHeader) return undefined;

  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== name) continue;

    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }

  return undefined;
}

export function isValidEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function signValue<T extends Record<string, unknown>>(payload: T, maxAgeSeconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SignedPayload<T> = {
    ...payload,
    iat: now,
    exp: now + maxAgeSeconds,
  };
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const signature = createSignature(body);

  return `${body}.${signature}`;
}

export function verifyValue<T extends Record<string, unknown>>(value?: string | null): SignedPayload<T> | null {
  if (!value) return null;

  const [body, signature] = value.split('.');
  if (!body || !signature) return null;

  const expected = createSignature(body);
  if (!timingSafeEqual(signature, expected)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(body)) as SignedPayload<T>;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

export function createPortalSession(email: string) {
  return signValue<PortalSession>(
    {
      email: normalizeEmail(email),
      exp: 0,
      iat: 0,
    },
    getSessionMaxAgeSeconds(),
  );
}

export function readPortalSession(cookieValue?: string | null) {
  const session = verifyValue<PortalSession>(cookieValue);

  if (!session?.email) {
    return null;
  }

  return session;
}

export function createLoginChallenge(email: string, code: string) {
  return signValue(
    {
      email: normalizeEmail(email),
      codeHash: hashLoginCode(code),
    },
    DEFAULT_LOGIN_CHALLENGE_SECONDS,
  );
}

export function verifyLoginChallenge(cookieValue: string | undefined, code: string) {
  const challenge = verifyValue<{ email: string; codeHash: string }>(cookieValue);
  if (!challenge) return null;

  const codeHash = hashLoginCode(code);
  if (!timingSafeEqual(challenge.codeHash, codeHash)) {
    return null;
  }

  return challenge.email;
}

export function createAuthorizationCode(email: string, clientId: string, redirectUri: string) {
  return signValue(
    {
      email: normalizeEmail(email),
      clientId,
      redirectUri,
      nonce: crypto.randomBytes(16).toString('hex'),
    },
    DEFAULT_CODE_SECONDS,
  );
}

export function verifyAuthorizationCode(code: string) {
  return verifyValue<{ email: string; clientId: string; redirectUri: string; nonce: string }>(code);
}

export function createUserToken(email: string, audience: string, tokenType: 'id' | 'access') {
  const now = Math.floor(Date.now() / 1000);

  return signJwt(
    {
      iss: getSsoIssuer(),
      aud: audience,
      sub: normalizeEmail(email),
      email: normalizeEmail(email),
      token_type: tokenType,
      iat: now,
      exp: now + getSessionMaxAgeSeconds(),
    },
    getSigningSecret(),
  );
}

export function generateLoginCode() {
  return crypto.randomInt(100000, 999999).toString();
}

export type UserTokenPayload = {
  iss?: string;
  aud?: string;
  sub?: string;
  email?: string;
  token_type?: 'id' | 'access';
  iat?: number;
  exp?: number;
};

/**
 * Verifies a central-SSO JWT minted by /api/sso/token (HS256, same signing
 * secret as the portal session). Used by subsystems that accept a Bearer
 * access token instead of the portal cookie.
 */
export function verifyUserToken(token: string, expectedAudience?: string): UserTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [header, body, signature] = parts;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(`${header}.${body}`).digest('base64url');
  if (!timingSafeEqual(signature, expected)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(body)) as UserTokenPayload;
    if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
    if (!payload.email) return null;
    if (expectedAudience && payload.aud !== expectedAudience) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashLoginCode(code: string) {
  return crypto.createHmac('sha256', getSigningSecret()).update(code.trim()).digest('hex');
}

function createSignature(body: string) {
  return crypto.createHmac('sha256', getSigningSecret()).update(body).digest('base64url');
}

let warnedAboutSigningSecret = false;

function getSigningSecret() {
  const secret = process.env.SSO_SECRET || process.env.NEXTAUTH_SECRET;
  if (secret) return secret;

  if (process.env.NODE_ENV === 'production' && !warnedAboutSigningSecret) {
    warnedAboutSigningSecret = true;
    console.error(
      '[sso] SSO_SECRET is not set. Session cookies are signed with the built-in development secret and can be forged. Set SSO_SECRET in production.',
    );
  }

  return 'development-sso-secret-change-me';
}

function base64UrlEncode(value: string) {
  return Buffer.from(encoder.encode(value)).toString('base64url');
}

function base64UrlDecode(value: string) {
  return Buffer.from(value, 'base64url').toString('utf8');
}

function signJwt(payload: Record<string, unknown>, secret: string) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');

  return `${header}.${body}.${signature}`;
}

function timingSafeEqual(left: string, right: string) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}
