import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { isCameraAllowedEmail } from '@/lib/camera-auth';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '@/lib/sso';
import CameraSignOutButton from './CameraSignOutButton';

export default async function CamerasLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const session = readPortalSession(cookieStore.get(PORTAL_SESSION_COOKIE)?.value);
  const email = session?.email;

  if (!email) {
    redirect('/login?returnTo=%2Fcameras');
  }

  if (!isCameraAllowedEmail(email)) {
    return (
      <main className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
        <section className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-sm space-y-4">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-50 text-rose-600 text-xl font-bold">
            !
          </span>
          <h1 className="text-xl font-bold text-slate-900">دسترسی غیرمجاز</h1>
          <p className="text-sm leading-6 text-slate-600">
            حساب <span dir="ltr">{email}</span> اجازه دسترسی به بخش مدیریت دوربین‌ها را ندارد. برای
            دریافت دسترسی با مدیر سامانه تماس بگیرید.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Link
              href="/"
              className="w-full rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700"
            >
              بازگشت به صفحه اصلی
            </Link>
            <CameraSignOutButton />
          </div>
        </section>
      </main>
    );
  }

  return <>{children}</>;
}
