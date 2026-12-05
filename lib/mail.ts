import nodemailer from 'nodemailer';

export type MailResult = {
  sent: boolean;
  /** Populated when sending is skipped or fails; only ever exposed outside production. */
  devCode?: string;
  /** Human-readable reason for a failed send, for server logs and diagnostics. */
  error?: string;
};

type SmtpTarget = {
  host: string;
  port: number;
  label: string;
};

/**
 * Nodemailer's defaults are 2 minutes for the connection and 10 minutes for the
 * socket, which is why a blocked outbound port made the login request appear to
 * hang forever. Every attempt here is hard-bounded.
 */
function getAttemptTimeoutMs() {
  const configured = Number(process.env.SMTP_TIMEOUT_MS);
  return Number.isFinite(configured) && configured > 0 ? configured : 10_000;
}

/**
 * Builds the ordered list of servers to try. Primary is SMTP_HOST:SMTP_PORT.
 * When the primary is port 25 (frequently blocked by hosting providers) the
 * submission port 587 and finally the SSL endpoint on 465 are tried.
 */
export function getSmtpTargets(): SmtpTarget[] {
  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT || 587);
  const sslHost = process.env.SMTP_SSL_HOST;

  const targets: SmtpTarget[] = [];

  if (host) {
    targets.push({ host, port, label: `${host}:${port}` });

    if (port === 25) {
      targets.push({ host, port: 587, label: `${host}:587` });
    }
  }

  if (sslHost && !(sslHost === host && port === 465)) {
    targets.push({ host: sslHost, port: 465, label: `${sslHost}:465` });
  }

  return targets;
}

export async function sendLoginCode(email: string, code: string): Promise<MailResult> {
  const host = process.env.SMTP_HOST || process.env.SMTP_SSL_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;
  const from = process.env.SMTP_FROM || user;

  if (!host || !from) {
    console.warn('[mail] SMTP is not configured; returning the login code to the caller (dev only).');
    return { sent: false, devCode: code, error: 'SMTP is not configured' };
  }

  const targets = getSmtpTargets();
  if (targets.length === 0) {
    return { sent: false, devCode: code, error: 'No SMTP target could be derived from SMTP_HOST/SMTP_SSL_HOST' };
  }

  const message = {
    from,
    to: email,
    subject: 'Portal SSO login code',
    text: `Your portal login code is ${code}. It expires in 10 minutes.`,
  };

  const timeoutMs = getAttemptTimeoutMs();
  const failures: string[] = [];

  for (const target of targets) {
    const transporter = createTransporter(target.host, target.port, user, pass);

    try {
      await withTimeout(transporter.sendMail(message), timeoutMs, target.label);
      console.info(`[mail] login code delivered to ${email} via ${target.label}`);
      return { sent: true };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      failures.push(`${target.label}: ${reason}`);
      console.error(`[mail] delivery via ${target.label} failed: ${reason}`);
    } finally {
      transporter.close();
    }
  }

  return {
    sent: false,
    devCode: code,
    error: failures.join(' | ') || 'Unknown SMTP failure',
  };
}

function createTransporter(host: string, port: number, user?: string, pass?: string) {
  const timeoutMs = getAttemptTimeoutMs();

  return nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: user && pass ? { user, pass } : undefined,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs * 2,
    tls: {
      // Only override SNI/certificate hostname when explicitly configured.
      // Defaulting it to a different host causes certificate name mismatches.
      servername: process.env.SMTP_TLS_SERVERNAME || undefined,
    },
  });
}

/**
 * Wraps a promise so a stuck socket or DNS lookup cannot hold the request open
 * past the configured budget.
 */
function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms);

    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}
