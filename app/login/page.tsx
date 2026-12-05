'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';

type Step = 'email' | 'code';

const REQUEST_TIMEOUT_MS = 40_000;

type AuthResponse = {
  success?: boolean;
  email?: string;
  emailSent?: boolean;
  devCode?: string;
  message?: string;
};

async function postJson(url: string, payload: unknown): Promise<{ ok: boolean; data: AuthResponse }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    // The route can answer with an HTML error page (proxy, crash), so never
    // assume the body is JSON.
    const text = await response.text();
    let data: AuthResponse = {};
    try {
      data = text ? (JSON.parse(text) as AuthResponse) : {};
    } catch {
      data = {};
    }

    return { ok: response.ok, data };
  } finally {
    clearTimeout(timer);
  }
}

export default function PortalLoginPage() {
  return (
    <Suspense fallback={<LoginShell />}>
      <LoginForm />
    </Suspense>
  );
}

function LoginShell() {
  return (
    <main className="min-h-screen bg-gray-100 flex items-center justify-center px-4 font-yekan">
      <section className="w-full max-w-md bg-white border border-gray-200 rounded-lg shadow-sm p-6">
        <h1 className="text-xl font-bold text-gray-900 mb-2">ورود یکپارچه پورتال</h1>
        <p className="text-sm text-gray-600">در حال آماده‌سازی...</p>
      </section>
    </main>
  );
}

function LoginForm() {
  const searchParams = useSearchParams();
  const rawReturnTo = searchParams.get('returnTo') || '/';
  const returnTo = rawReturnTo.startsWith('/') && !rawReturnTo.startsWith('//') ? rawReturnTo : '/';
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState<'info' | 'error'>('info');
  const [devCode, setDevCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestCode = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');
    setDevCode('');

    try {
      const { ok, data } = await postJson('/api/auth/request-code', { email });

      if (!ok) {
        setMessageKind('error');
        setMessage(data.message || 'ارسال کد ورود ناموفق بود');
        return;
      }

      setStep('code');
      setDevCode(data.devCode || '');

      if (data.emailSent) {
        setMessageKind('info');
        setMessage('کد ورود برای ایمیل شما ارسال شد');
      } else {
        setMessageKind('info');
        setMessage('ارسال ایمیل ممکن نشد؛ کد ورود در حالت توسعه نمایش داده شده است.');
      }
    } catch (error) {
      setMessageKind('error');
      const isTimeout = error instanceof DOMException && error.name === 'AbortError';
      setMessage(
        isTimeout
          ? 'سرور در ارسال ایمیل پاسخ نداد. لطفاً دوباره تلاش کنید.'
          : 'ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.',
      );
      console.error('[login] request-code failed:', error);
    } finally {
      // Always releases the button; this is what previously left it spinning.
      setIsSubmitting(false);
    }
  };

  const verifyCode = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);
    setMessage('');

    try {
      const { ok, data } = await postJson('/api/auth/verify-code', { code });

      if (!ok) {
        setMessageKind('error');
        setMessage(data.message || 'کد ورود معتبر نیست');
        return;
      }

      window.location.href = returnTo;
    } catch (error) {
      setMessageKind('error');
      const isTimeout = error instanceof DOMException && error.name === 'AbortError';
      setMessage(
        isTimeout
          ? 'سرور پاسخ نداد. لطفاً دوباره تلاش کنید.'
          : 'ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.',
      );
      console.error('[login] verify-code failed:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gray-100 flex items-center justify-center px-4 font-yekan">
      <section className="w-full max-w-md bg-white border border-gray-200 rounded-lg shadow-sm p-6">
        <h1 className="text-xl font-bold text-gray-900 mb-2">ورود یکپارچه پورتال</h1>
        <p className="text-sm text-gray-600 mb-6">برای ورود به سامانه‌ها، ایمیل سازمانی خود را وارد کنید.</p>

        {message && (
          <p
            className={`mb-4 rounded border px-3 py-2 text-sm ${
              messageKind === 'error'
                ? 'border-red-200 bg-red-50 text-red-800'
                : 'border-blue-100 bg-blue-50 text-blue-800'
            }`}
          >
            {message}
          </p>
        )}

        {devCode && (
          <p className="mb-4 rounded border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            کد توسعه: {devCode}
          </p>
        )}

        {step === 'email' ? (
          <form onSubmit={requestCode} className="space-y-4">
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">ایمیل</span>
              <input
                className="w-full rounded border border-gray-300 px-4 py-2 text-left focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                type="email"
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="name@example.com"
                disabled={isSubmitting}
                required
              />
            </label>

            <button
              className="w-full rounded bg-blue-600 px-4 py-2 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'در حال ارسال...' : 'دریافت کد ورود'}
            </button>
          </form>
        ) : (
          <form onSubmit={verifyCode} className="space-y-4">
            <label className="block">
              <span className="block text-sm font-medium text-gray-700 mb-1">کد ورود</span>
              <input
                className="w-full rounded border border-gray-300 px-4 py-2 text-center tracking-widest focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                placeholder="123456"
                disabled={isSubmitting}
                required
              />
            </label>

            <button
              className="w-full rounded bg-blue-600 px-4 py-2 text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'در حال بررسی...' : 'ورود'}
            </button>

            <button
              type="button"
              className="w-full text-sm text-blue-700 hover:underline"
              onClick={() => {
                setStep('email');
                setCode('');
                setMessage('');
                setDevCode('');
              }}
            >
              تغییر ایمیل
            </button>
          </form>
        )}

        <div className="mt-6 border-t border-gray-200 pt-4 text-center">
          <Link href="/admin/login" className="text-sm text-gray-600 hover:text-blue-700 hover:underline">
            ورود مدیر با نام کاربری و رمز عبور
          </Link>
        </div>
      </section>
    </main>
  );
}
