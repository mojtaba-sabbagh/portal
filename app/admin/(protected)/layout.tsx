import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { isAdminEmail } from '@/lib/admin';
import { PORTAL_SESSION_COOKIE, readPortalSession } from '@/lib/sso';
import AdminNameSync from './AdminNameSync';
import SignOutButton from './SignOutButton';

const LEGACY_ADMIN_COOKIE = 'adminName';

export default async function ProtectedAdminLayout({ children }: { children: ReactNode }) {
  const cookieStore = await cookies();
  const session = readPortalSession(cookieStore.get(PORTAL_SESSION_COOKIE)?.value);
  const legacyName = cookieStore.get(LEGACY_ADMIN_COOKIE)?.value;

  // A valid portal session that is not on the admin allowlist must not see the
  // panel. Rendering the notice here (instead of redirecting) avoids a login loop.
  if (session?.email && !isAdminEmail(session.email)) {
    return (
      <main className="min-h-screen bg-gray-100 flex items-center justify-center px-4">
        <section className="w-full max-w-md bg-white border border-gray-200 rounded-lg shadow-sm p-6 text-center space-y-4">
          <h1 className="text-xl font-bold text-gray-900">دسترسی غیرمجاز</h1>
          <p className="text-sm text-gray-600 leading-6">
            حساب <span dir="ltr">{session.email}</span> اجازه ورود به بخش مدیریت را ندارد. برای دسترسی، با
            مدیر سامانه تماس بگیرید.
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <Link href="/" className="w-full rounded bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
              بازگشت به صفحه اصلی
            </Link>
            <SignOutButton />
          </div>
        </section>
      </main>
    );
  }

  const displayName = session?.email ?? legacyName;

  if (!displayName) {
    redirect('/login?returnTo=%2Fadmin');
  }

  return (
    <>
      <AdminNameSync name={displayName} />
      {children}
    </>
  );
}
