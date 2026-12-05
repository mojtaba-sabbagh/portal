import { normalizeEmail } from './sso';

/**
 * Emails allowed to reach /admin after SSO login.
 *
 * Source of truth is SSO_ADMIN_EMAILS (comma or whitespace separated). When it
 * is not set we fall back to the mailbox the portal sends mail from, so a fresh
 * deployment is not locked out of its own admin panel.
 */
export function getAdminEmails(): string[] {
  const configured = (process.env.SSO_ADMIN_EMAILS || '')
    .split(/[,\s]+/)
    .map((email) => normalizeEmail(email))
    .filter(Boolean);

  const fallback = [process.env.ADMIN_EMAIL, process.env.SMTP_FROM, process.env.SMTP_USER]
    .map((email) => normalizeEmail(String(email || '')))
    .filter((email) => email.includes('@'));

  const source = configured.length > 0 ? configured : fallback;

  return Array.from(new Set(source));
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;

  return getAdminEmails().includes(normalizeEmail(email));
}
