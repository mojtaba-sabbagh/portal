'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

type LoginResponse = {
  success?: boolean;
  name?: string;
  email?: string;
  message?: string;
};

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const text = await res.text();
      let data: LoginResponse = {};
      try {
        data = text ? (JSON.parse(text) as LoginResponse) : {};
      } catch {
        data = {};
      }

      if (!res.ok) {
        setError(data.message || 'ورود ناموفق بود');
        return;
      }

      localStorage.setItem('adminName', data.name || username);
      router.push('/admin');
      router.refresh();
    } catch {
      setError('ارتباط با سرور برقرار نشد. لطفاً دوباره تلاش کنید.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-100">
      <form onSubmit={handleLogin} className="bg-white p-6 rounded shadow-md w-full max-w-md">
        <h1 className="text-xl font-bold mb-4">ورود مدیر</h1>

        {error && <p className="text-red-500 mb-2">{error}</p>}

        <input
          className="w-full border px-4 py-2 mb-3"
          type="text"
          placeholder="نام کاربری"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <input
          className="w-full border px-4 py-2 mb-4"
          type="password"
          placeholder="کلمه عبور"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={isSubmitting}
          required
        />

        <button
          className="w-full bg-blue-600 text-white py-2 rounded hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-gray-400"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'در حال ورود...' : 'Login'}
        </button>

        <div className="mt-6 border-t border-gray-200 pt-4 text-center">
          <Link href="/login" className="text-sm text-gray-600 hover:text-blue-700 hover:underline">
            ورود با ایمیل و کد یک‌بار مصرف
          </Link>
        </div>
      </form>
    </main>
  );
}
