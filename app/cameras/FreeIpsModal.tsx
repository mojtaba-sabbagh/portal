'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowPathIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { IpPoolEntry } from '@/lib/camera-types';

type PoolResponse = {
  entries: IpPoolEntry[];
  freeCount: number;
  usedCount: number;
  totalInPool: number;
};

type Props = { onClose: () => void };

export default function FreeIpsModal({ onClose }: Props) {
  const [pool, setPool] = useState<PoolResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'free' | 'all'>('free');
  const [search, setSearch] = useState('');
  const [newIp, setNewIp] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  const applyPool = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/ip-addresses', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'خطا در دریافت لیست IPها');
      setPool(json as PoolResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست IPها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    applyPool();
  }, [applyPool]);

  const entries = useMemo(() => {
    const list = pool?.entries ?? [];
    const query = search.trim();
    return list.filter((entry) => {
      if (tab === 'free' && entry.usedBy) return false;
      if (query && !entry.ip.includes(query) && !(entry.usedBy?.name ?? '').includes(query)) return false;
      return true;
    });
  }, [pool, tab, search]);

  const handleAdd = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!newIp.trim()) return;

    setBusy(true);
    try {
      const res = await fetch('/api/ip-addresses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ip: newIp.trim() }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'خطا در افزودن IP');
        return;
      }
      setPool(json.pool as PoolResponse);
      setNewIp('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در افزودن IP');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (entry: IpPoolEntry) => {
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/ip-addresses', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: entry.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'خطا در حذف IP');
        return;
      }
      setPool(json.pool as PoolResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در حذف IP');
    } finally {
      setBusy(false);
    }
  };

  const copyIp = async (ip: string) => {
    try {
      await navigator.clipboard.writeText(ip);
      setCopied(ip);
      setTimeout(() => setCopied((current) => (current === ip ? null : current)), 1500);
    } catch {
      setError('کپی در مرورگر ممکن نشد.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="mx-auto my-4 w-full max-w-3xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <GlobeAltIcon className="h-5 w-5 text-blue-600" />
            استخر آدرس‌های IP
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="بستن"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <p className="text-xs text-emerald-700">IP خالی</p>
              <p className="mt-1 text-xl font-bold text-emerald-800 tabular-nums">
                {(pool?.freeCount ?? 0).toLocaleString('fa-IR')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-600">IP استفاده‌شده</p>
              <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                {(pool?.usedCount ?? 0).toLocaleString('fa-IR')}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="text-xs text-slate-600">کل استخر</p>
              <p className="mt-1 text-xl font-bold text-slate-800 tabular-nums">
                {(pool?.totalInPool ?? 0).toLocaleString('fa-IR')}
              </p>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleAdd} className="flex flex-wrap items-center gap-2">
            <input
              value={newIp}
              onChange={(event) => setNewIp(event.target.value)}
              dir="ltr"
              placeholder="افزودن IP جدید: 192.168.30.255"
              className="min-w-[220px] flex-1 rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm placeholder:font-sans placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
            <button
              type="submit"
              disabled={busy || !newIp.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
            >
              <PlusIcon className="h-4 w-4" />
              افزودن به استخر
            </button>
            <button
              type="button"
              onClick={applyPool}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
              title="بازخوانی"
            >
              <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => setTab('free')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'free' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                IPهای خالی
              </button>
              <button
                type="button"
                onClick={() => setTab('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                  tab === 'all' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                همه IPها
              </button>
            </div>

            <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
              <MagnifyingGlassIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="جستجوی IP یا نام دوربین"
                className="w-full rounded-lg border border-slate-300 py-2 pr-9 pl-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          <div className="max-h-[48vh] overflow-y-auto rounded-xl border border-slate-200">
            {loading && !pool ? (
              <p className="py-10 text-center text-sm text-slate-400">در حال بارگذاری...</p>
            ) : entries.length === 0 ? (
              <p className="py-10 text-center text-sm text-slate-400">
                {tab === 'free' ? 'IP خالی‌ای باقی نمانده است.' : 'موردی پیدا نشد.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {entries.map((entry) => (
                  <li key={entry.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${entry.usedBy ? 'bg-rose-500' : 'bg-emerald-500'}`}
                      />
                      <span dir="ltr" className="font-mono text-sm text-slate-800">
                        {entry.ip}
                      </span>
                      {entry.usedBy ? (
                        <span className="truncate text-xs text-slate-500">— {entry.usedBy.name}</span>
                      ) : (
                        <span className="text-xs text-emerald-700">خالی</span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => copyIp(entry.ip)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="کپی IP"
                        aria-label={`کپی ${entry.ip}`}
                      >
                        {copied === entry.ip ? (
                          <CheckIcon className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ClipboardDocumentIcon className="h-4 w-4" />
                        )}
                      </button>
                      {!entry.usedBy && (
                        <button
                          type="button"
                          onClick={() => handleRemove(entry)}
                          disabled={busy}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                          title="حذف از استخر"
                          aria-label={`حذف ${entry.ip} از استخر`}
                        >
                          <TrashIcon className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
