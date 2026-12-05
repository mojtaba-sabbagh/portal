/**
 * SMTP diagnostic: sends one login-code email through the same code path the
 * portal uses, so a failure here is the same failure the login page hits.
 *
 *   pnpm smtp:test                 # sends to ADMIN_EMAIL / SMTP_FROM / SMTP_USER
 *   pnpm smtp:test you@example.com # sends to a specific address
 */
import { config } from 'dotenv';
import { getSmtpTargets, sendLoginCode } from '../lib/mail';

config({ path: '.env.local' });
config();

function mask(value?: string) {
  if (!value) return '(not set)';
  return value.length <= 2 ? '**' : `${value.slice(0, 2)}***`;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const to = args.find((arg) => !arg.startsWith('-')) || process.env.ADMIN_EMAIL || process.env.SMTP_FROM || process.env.SMTP_USER;

  console.log('SMTP configuration');
  console.log('  SMTP_HOST       ', process.env.SMTP_HOST || '(not set)');
  console.log('  SMTP_PORT       ', process.env.SMTP_PORT || '(not set)');
  console.log('  SMTP_SSL_HOST   ', process.env.SMTP_SSL_HOST || '(not set)');
  console.log('  SMTP_USER       ', process.env.SMTP_USER || '(not set)');
  console.log('  SMTP_PASSWORD   ', mask(process.env.SMTP_PASSWORD));
  console.log('  SMTP_FROM       ', process.env.SMTP_FROM || '(not set)');
  console.log('  SMTP_TIMEOUT_MS ', process.env.SMTP_TIMEOUT_MS || '(default 10000)');
  console.log('  recipient       ', to || '(none)');

  console.log('\nAttempt order');
  const targets = getSmtpTargets();
  if (targets.length === 0) {
    console.error('  (none — SMTP_HOST and SMTP_SSL_HOST are both unset)');
  }
  targets.forEach((target, index) => {
    console.log(
      `  ${index + 1}. ${target.label} (${target.port === 465 ? 'implicit TLS' : 'plain/STARTTLS'}, timeout ${process.env.SMTP_TIMEOUT_MS || 10000}ms)`,
    );
  });

  if (dryRun) {
    console.log('\nDry run: no message sent.');
    process.exit(targets.length > 0 ? 0 : 1);
  }

  if (!to) {
    console.error('\nNo recipient: pass one as an argument or set ADMIN_EMAIL / SMTP_FROM / SMTP_USER.');
    process.exit(1);
  }

  console.log('\nAttempting delivery...');
  const startedAt = Date.now();
  const result = await sendLoginCode(to, '123456');
  const elapsed = Date.now() - startedAt;

  if (result.sent) {
    console.log(`\nDelivered in ${elapsed}ms.`);
    process.exit(0);
  }

  console.error(`\nDelivery failed after ${elapsed}ms: ${result.error}`);
  console.error('Check that outbound SMTP is allowed from this host and that the credentials are correct.');
  process.exit(1);
}

main().catch((error) => {
  console.error('Unexpected failure:', error);
  process.exit(1);
});
