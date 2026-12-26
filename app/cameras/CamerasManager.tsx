'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useDebounce } from 'use-debounce';
import {
  ArrowPathIcon,
  ArrowUpTrayIcon,
  CheckIcon,
  ExclamationTriangleIcon,
  FunnelIcon,
  GlobeAltIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  PhotoIcon,
  PlusIcon,
  PrinterIcon,
  ServerIcon,
  TrashIcon,
  VideoCameraIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { CameraListResponse, CameraRecord, CameraStatus } from '@/lib/camera-types';
import CameraFormModal from './CameraFormModal';
import NvrManagerModal from './NvrManagerModal';
import FreeIpsModal from './FreeIpsModal';
import ImportModal from './ImportModal';
import CameraSignOutButton from './CameraSignOutButton';

const STATUS_META: Record<CameraStatus, { label: string; badge: string; dot: string }> = {
  On: { label: 'فعال', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500' },
  Off: { label: 'غیرفعال', badge: 'bg-rose-50 text-rose-700 ring-rose-600/20', dot: 'bg-rose-500' },
  Unknown: { label: 'نامشخص', badge: 'bg-slate-100 text-slate-600 ring-slate-500/20', dot: 'bg-slate-400' },
};

function formatNumber(value: number): string {
  return value.toLocaleString('fa-IR');
}

export default function CamerasManager() {
  const [data, setData] = useState<CameraListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userEmail, setUserEmail] = useState('');

  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebounce(search, 300);
  const [nvrFilter, setNvrFilter] = useState('');
  const [regionFilter, setRegionFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('');

  const [formCamera, setFormCamera] = useState<CameraRecord | 'new' | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CameraRecord | null>(null);
  const [showNvrs, setShowNvrs] = useState(false);
  const [showFreeIps, setShowFreeIps] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const loadCameras = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
      if (nvrFilter) params.set('nvr', nvrFilter);
      if (regionFilter) params.set('region', regionFilter);
      if (statusFilter) params.set('status', statusFilter);
      if (deviceTypeFilter) params.set('deviceType', deviceTypeFilter);

      const res = await fetch(`/api/cameras?${params.toString()}`, { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login?returnTo=%2Fcameras';
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'خطا در دریافت لیست دوربین‌ها');
      setData(json as CameraListResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست دوربین‌ها');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, nvrFilter, regionFilter, statusFilter, deviceTypeFilter]);

  useEffect(() => {
    loadCameras();
  }, [loadCameras]);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.user?.email) setUserEmail(json.user.email);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const showSuccess = (text: string) => setToast({ kind: 'success', text });

  const hasActiveFilters = Boolean(
    search.trim() || nvrFilter || regionFilter || statusFilter || deviceTypeFilter,
  );

  const clearFilters = () => {
    setSearch('');
    setNvrFilter('');
    setRegionFilter('');
    setStatusFilter('');
    setDeviceTypeFilter('');
  };

  const reportHref = useMemo(() => {
    const params = new URLSearchParams();
    if (debouncedSearch.trim()) params.set('q', debouncedSearch.trim());
    if (nvrFilter) params.set('nvr', nvrFilter);
    if (regionFilter) params.set('region', regionFilter);
    if (statusFilter) params.set('status', statusFilter);
    if (deviceTypeFilter) params.set('deviceType', deviceTypeFilter);
    const query = params.toString();
    return query ? `/cameras/report?${query}` : '/cameras/report';
  }, [debouncedSearch, nvrFilter, regionFilter, statusFilter, deviceTypeFilter]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/cameras/${deleteTarget.id}`, { method: 'DELETE' });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'خطا در حذف دوربین');
      setDeleteTarget(null);
      showSuccess(`دوربین «${deleteTarget.name}» حذف شد.`);
      await loadCameras();
    } catch (err) {
      setToast({ kind: 'error', text: err instanceof Error ? err.message : 'خطا در حذف دوربین' });
    } finally {
      setDeleting(false);
    }
  };

  const stats = data?.stats;
  const filterOptions = data?.filterOptions;
  const cameras = data?.cameras ?? [];

  const statCards = useMemo(
    () => [
      {
        key: 'total',
        label: 'کل تجهیزات',
        value: stats?.total ?? 0,
        sub: `${formatNumber(cameras.length)} مورد در نمای فعلی`,
        accent: 'text-slate-900',
        bar: 'bg-slate-800',
      },
      {
        key: 'active',
        label: 'فعال',
        value: stats?.active ?? 0,
        sub: 'وضعیت On',
        accent: 'text-emerald-700',
        bar: 'bg-emerald-500',
      },
      {
        key: 'inactive',
        label: 'غیرفعال',
        value: stats?.inactive ?? 0,
        sub: 'وضعیت Off',
        accent: 'text-rose-700',
        bar: 'bg-rose-500',
      },
      {
        key: 'withNvr',
        label: 'روی NVR',
        value: stats?.withNvr ?? 0,
        sub: 'متصل به حداقل یک NVR',
        accent: 'text-blue-700',
        bar: 'bg-blue-600',
      },
      {
        key: 'withoutNvr',
        label: 'بدون NVR',
        value: stats?.withoutNvr ?? 0,
        sub: 'روی هیچ NVR ثبت نشده',
        accent: 'text-amber-700',
        bar: 'bg-amber-500',
      },
    ],
    [stats, cameras.length],
  );

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 pb-16">
      {/* Top bar */}
      <div className="bg-slate-900 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-blue-600 shadow-lg shadow-blue-950/40">
              <VideoCameraIcon className="h-6 w-6" />
            </span>
            <div>
              <h1 className="text-lg font-bold sm:text-xl">مدیریت دوربین‌ها</h1>
              <p className="mt-0.5 text-xs text-slate-300">
                دارایی‌های تصویری شرکت، اتصال به NVRها و استخر آدرس‌های IP
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/"
              className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              پورتال
            </Link>
            <button
              type="button"
              onClick={() => setShowFreeIps(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              <GlobeAltIcon className="h-4 w-4" />
              IPهای خالی
            </button>
            <button
              type="button"
              onClick={() => setShowNvrs(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              <ServerIcon className="h-4 w-4" />
              مدیریت NVRها
            </button>
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              <ArrowUpTrayIcon className="h-4 w-4" />
              ورود از اکسل
            </button>
            <Link
              href={reportHref}
              target="_blank"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10"
            >
              <PrinterIcon className="h-4 w-4" />
              گزارش چاپی
            </Link>
            <button
              type="button"
              onClick={() => setFormCamera('new')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-500"
            >
              <PlusIcon className="h-4 w-4" />
              افزودن دستگاه
            </button>
            <CameraSignOutButton email={userEmail} />
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        {toast && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
              toast.kind === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {toast.kind === 'success' ? (
                <CheckIcon className="h-4 w-4" />
              ) : (
                <ExclamationTriangleIcon className="h-4 w-4" />
              )}
              {toast.text}
            </span>
            <button type="button" onClick={() => setToast(null)} aria-label="بستن">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Stats ribbon */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {statCards.map((card) => (
            <div key={card.key} className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className={`absolute inset-y-0 right-0 w-1 ${card.bar}`} />
              <p className="text-xs text-slate-500">{card.label}</p>
              <p className={`mt-1 text-2xl font-bold tabular-nums ${card.accent}`}>
                {formatNumber(card.value)}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{card.sub}</p>
              {card.key === 'total' && (stats?.unknown ?? 0) > 0 && (
                <p className="mt-1 text-[11px] text-slate-500">
                  نامشخص: {formatNumber(stats?.unknown ?? 0)}
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Per-NVR breakdown */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-700">آمار به تفکیک NVR</h2>
            <span className="text-xs text-slate-400">برای فیلتر روی هر کارت کلیک کنید</span>
          </div>
          <div className="flex gap-3 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setNvrFilter('')}
              className={`shrink-0 rounded-xl border px-4 py-3 text-right transition ${
                nvrFilter === ''
                  ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                  : 'border-slate-200 bg-white hover:border-blue-300'
              }`}
            >
              <p className="text-sm font-semibold text-slate-800">همه</p>
              <p className="mt-1 text-xs text-slate-500">{formatNumber(stats?.total ?? 0)} دستگاه</p>
            </button>

            {(stats?.byNvr ?? []).map((nvr) => (
              <button
                key={nvr.nvrId}
                type="button"
                onClick={() => setNvrFilter(String(nvr.nvrId))}
                className={`shrink-0 rounded-xl border px-4 py-3 text-right transition ${
                  nvrFilter === String(nvr.nvrId)
                    ? 'border-blue-600 bg-blue-50 ring-1 ring-blue-600'
                    : 'border-slate-200 bg-white hover:border-blue-300'
                }`}
              >
                <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-800">
                  <ServerIcon className="h-4 w-4 text-blue-600" />
                  {nvr.name}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatNumber(nvr.count)} دوربین · {formatNumber(nvr.active)} فعال
                </p>
              </button>
            ))}

            <button
              type="button"
              onClick={() => setNvrFilter('none')}
              className={`shrink-0 rounded-xl border px-4 py-3 text-right transition ${
                nvrFilter === 'none'
                  ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500'
                  : 'border-slate-200 bg-white hover:border-amber-300'
              }`}
            >
              <p className="flex items-center gap-1.5 text-sm font-semibold text-amber-800">
                <ExclamationTriangleIcon className="h-4 w-4" />
                بدون NVR
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {formatNumber(stats?.withoutNvr ?? 0)} دوربین
              </p>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1">
              <label className="mb-1 block text-xs text-slate-500" htmlFor="camera-search">
                جستجو (بخشی از MAC، IP یا نام)
              </label>
              <div className="relative">
                <MagnifyingGlassIcon className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="camera-search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="مثلاً F0:00 یا 192.168.30.1"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-9 pl-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            <div className="w-40">
              <label className="mb-1 block text-xs text-slate-500" htmlFor="camera-nvr-filter">
                NVR
              </label>
              <select
                id="camera-nvr-filter"
                value={nvrFilter}
                onChange={(event) => setNvrFilter(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">همه</option>
                {(filterOptions?.nvrs ?? []).map((nvr) => (
                  <option key={nvr.id} value={String(nvr.id)}>
                    {nvr.name}
                  </option>
                ))}
                <option value="none">بدون NVR</option>
              </select>
            </div>

            <div className="w-40">
              <label className="mb-1 block text-xs text-slate-500" htmlFor="camera-region-filter">
                منطقه
              </label>
              <select
                id="camera-region-filter"
                value={regionFilter}
                onChange={(event) => setRegionFilter(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">همه</option>
                {(filterOptions?.regions ?? []).map((region) => (
                  <option key={region} value={region}>
                    {region}
                  </option>
                ))}
                <option value="none">بدون منطقه</option>
              </select>
            </div>

            <div className="w-44">
              <label className="mb-1 block text-xs text-slate-500" htmlFor="camera-device-type-filter">
                نوع دستگاه
              </label>
              <select
                id="camera-device-type-filter"
                value={deviceTypeFilter}
                onChange={(event) => setDeviceTypeFilter(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">دوربین‌ها (Camera)</option>
                {(filterOptions?.deviceTypes ?? [])
                  .filter((type) => type.toLowerCase() !== 'camera')
                  .map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                <option value="all">همه دستگاه‌ها</option>
              </select>
            </div>

            <div className="w-36">
              <label className="mb-1 block text-xs text-slate-500" htmlFor="camera-status-filter">
                وضعیت
              </label>
              <select
                id="camera-status-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="">همه</option>
                <option value="On">فعال</option>
                <option value="Off">غیرفعال</option>
                <option value="Unknown">نامشخص</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                >
                  <FunnelIcon className="h-4 w-4" />
                  حذف فیلترها
                </button>
              )}
              <button
                type="button"
                onClick={() => loadCameras()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
                title="بازخوانی"
              >
                <ArrowPathIcon className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                بازخوانی
              </button>
            </div>
          </div>

          <p className="mt-3 text-xs text-slate-500">
            {data ? `${formatNumber(data.filteredTotal)} مورد از ${formatNumber(stats?.total ?? 0)} تجهیز نمایش داده می‌شود` : 'در حال بارگذاری...'}
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <ExclamationTriangleIcon className="h-4 w-4" />
            {error}
          </div>
        )}

        {/* Table */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px] text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-3 py-3 text-right font-medium">تصویر</th>
                  <th className="px-3 py-3 text-right font-medium">نام</th>
                  <th className="px-3 py-3 text-right font-medium">IP</th>
                  <th className="px-3 py-3 text-right font-medium">MAC</th>
                  <th className="px-3 py-3 text-right font-medium">وضعیت</th>
                  <th className="px-3 py-3 text-right font-medium">NVR / کانال</th>
                  <th className="px-3 py-3 text-right font-medium">منطقه</th>
                  <th className="px-3 py-3 text-right font-medium">نوع دستگاه</th>
                  <th className="px-3 py-3 text-left font-medium">عملیات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading && cameras.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-16 text-center text-sm text-slate-400">
                      در حال دریافت اطلاعات...
                    </td>
                  </tr>
                )}
                {!loading && cameras.length === 0 && (
                  <tr>
                    <td colSpan={9} className="px-4 py-16 text-center">
                      <PhotoIcon className="mx-auto h-10 w-10 text-slate-300" />
                      <p className="mt-3 text-sm font-medium text-slate-600">
                        {hasActiveFilters ? 'موردی با این فیلترها پیدا نشد.' : 'هنوز موردی ثبت نشده است.'}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        {hasActiveFilters
                          ? 'فیلترها را تغییر دهید یا حذف کنید.'
                          : 'دستگاه جدید اضافه کنید یا فایل اکسل را وارد کنید.'}
                      </p>
                    </td>
                  </tr>
                )}
                {cameras.map((camera) => {
                  const status = STATUS_META[camera.status as CameraStatus] ?? STATUS_META.Unknown;
                  return (
                    <tr key={camera.id} className="align-top transition hover:bg-blue-50/40">
                      <td className="px-3 py-3">
                        {camera.imagePath ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={camera.imagePath}
                            alt={camera.name}
                            loading="lazy"
                            className="h-12 w-16 rounded-md border border-slate-200 object-cover"
                          />
                        ) : (
                          <div className="grid h-12 w-16 place-items-center rounded-md border border-dashed border-slate-200 bg-slate-50 text-slate-300">
                            <VideoCameraIcon className="h-5 w-5" />
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <p className="font-medium text-slate-800">{camera.name}</p>
                        {(camera.brand || camera.megapixel !== null) && (
                          <p className="mt-0.5 text-xs text-slate-400">
                            {[camera.brand, camera.megapixel !== null ? `${camera.megapixel} مگاپیکسل` : null]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-700" dir="ltr">
                        {camera.ip ?? '—'}
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-slate-700" dir="ltr">
                        {camera.mac ?? '—'}
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${status.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} />
                          {status.label}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {camera.nvrs.length === 0 ? (
                          <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-600/20">
                            بدون NVR
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {camera.nvrs.map((assignment) => (
                              <span
                                key={assignment.id ?? `${assignment.nvrId}-${assignment.channel}`}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-xs text-blue-700"
                              >
                                {assignment.nvrName}
                                {assignment.channel !== null && (
                                  <span className="text-blue-500">کانال {assignment.channel}</span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-xs text-slate-600">{camera.region ?? '—'}</td>
                      <td className="px-3 py-3 text-xs text-slate-600">{camera.deviceType ?? '—'}</td>
                      <td className="px-3 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setFormCamera(camera)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-blue-50 hover:text-blue-700"
                            title="ویرایش"
                            aria-label={`ویرایش ${camera.name}`}
                          >
                            <PencilSquareIcon className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(camera)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-700"
                            title="حذف"
                            aria-label={`حذف ${camera.name}`}
                          >
                            <TrashIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modals */}
      {formCamera && (
        <CameraFormModal
          camera={formCamera === 'new' ? null : formCamera}
          nvrs={filterOptions?.nvrs ?? []}
          regions={filterOptions?.regions ?? []}
          deviceTypes={filterOptions?.deviceTypes ?? []}
          onClose={() => setFormCamera(null)}
          onSaved={(message) => {
            setFormCamera(null);
            showSuccess(message);
            loadCameras();
          }}
        />
      )}

      {showNvrs && (
        <NvrManagerModal
          onClose={() => setShowNvrs(false)}
          onChanged={() => loadCameras()}
        />
      )}

      {showFreeIps && <FreeIpsModal onClose={() => setShowFreeIps(false)} />}

      {showImport && (
        <ImportModal
          onClose={() => setShowImport(false)}
          onImported={(message) => {
            setShowImport(false);
            showSuccess(message);
            loadCameras();
          }}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-rose-50 text-rose-600">
                <TrashIcon className="h-5 w-5" />
              </span>
              <div>
                <h3 className="text-base font-bold text-slate-900">حذف دوربین</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  دوربین «{deleteTarget.name}»
                  {deleteTarget.ip ? ` (${deleteTarget.ip})` : ''} به‌طور کامل حذف می‌شود؛ اتصال‌های آن به
                  NVRها و تصویر ذخیره‌شده هم پاک خواهند شد. این عمل قابل بازگشت نیست.
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleting}
                className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {deleting ? 'در حال حذف...' : 'حذف دوربین'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
