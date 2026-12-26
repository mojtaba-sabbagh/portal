'use client';

import { useState } from 'react';
import { ArrowRightOnRectangleIcon } from '@heroicons/react/24/outline';

export default function CameraSignOutButton({ email }: { email?: string }) {
  const [isSigningOut, setIsSigningOut] = useState(false);

  const signOut = async () => {
    setIsSigningOut(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } finally {
      localStorage.removeItem('adminName');
      window.location.href = '/login';
    }
  };

  return (
    <button
      type="button"
      onClick={signOut}
      disabled={isSigningOut}
      title={email ? `خروج (${email})` : 'خروج'}
      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-60"
    >
      <ArrowRightOnRectangleIcon className="h-4 w-4" />
      {isSigningOut ? 'در حال خروج...' : email || 'خروج'}
    </button>
  );
}
