'use client';

import { useState } from 'react';

export default function SignOutButton() {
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
      className="w-full rounded border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:text-gray-400"
    >
      {isSigningOut ? 'در حال خروج...' : 'خروج و ورود با ایمیل دیگر'}
    </button>
  );
}
