'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  ArrowPathIcon,
  PencilSquareIcon,
  PlusIcon,
  ServerIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { NvrRecord } from '@/lib/camera-types';

type Props = {
  onClose: () => void;
  onChanged: () => void;
};

const inputClass =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20';

export default function NvrManagerModal({ onClose, onChanged }: Props) {
  const [nvrs, setNvrs] = useState<NvrRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [ip, setIp] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadNvrs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/nvrs', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'خطا در دریافت لیست NVRها');
      setNvrs(json.nvrs as NvrRecord[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در دریافت لیست NVRها');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNvrs();
  }, [loadNvrs]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setIp('');
    setDescription('');
    setError('');
  };

  const startEdit = (nvr: NvrRecord) => {
    setEditingId(nvr.id);
    setName(nvr.name);
    setIp(nvr.ip ?? '');
    setDescription(nvr.description ?? '');
    setError('');
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('نام NVR الزامی است.');
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/nvrs', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editingId ?? undefined,
          name: name.trim(),
          ip: ip.trim() || null,
          description: description.trim() || null,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'خطا در ذخیره NVR');
        return;
      }
      resetForm();
      await loadNvrs();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ذخیره NVR');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (nvr: NvrRecord) => {
    const confirmed = window.confirm(
      `NVR «${nvr.name}» حذف شود؟ اتصال ${nvr.cameraCount ?? 0} دوربین به این NVR قطع می‌شود، اما خود دوربین‌ها حذف نمی‌شوند.`,
    );
    if (!confirmed) return;

    setError('');
    try {
      const res = await fetch('/api/nvrs', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: nvr.id }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'خطا در حذف NVR');
      if (editingId === nvr.id) resetForm();
      await loadNvrs();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در حذف NVR');
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="mx-auto my-4 w-full max-w-2xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ServerIcon className="h-5 w-5 text-blue-600" />
            مدیریت NVRها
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

        <div className="space-y-5 px-5 py-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-700">
              {editingId ? 'ویرایش NVR' : 'افزودن NVR جدید'}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor="nvr-name">
                  نام NVR <span className="text-rose-500">*</span>
                </label>
                <input
                  id="nvr-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className={inputClass}
                  placeholder="NVR3"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor="nvr-ip">
                  IP (اختیاری)
                </label>
                <input
                  id="nvr-ip"
                  value={ip}
                  onChange={(event) => setIp(event.target.value)}
                  dir="ltr"
                  className={`${inputClass} font-mono`}
                  placeholder="192.168.30.99"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-slate-500" htmlFor="nvr-description">
                  توضیحات
                </label>
                <input
                  id="nvr-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  className={inputClass}
                  placeholder="مثلاً نگهبانی"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-white"
                >
                  انصراف
                </button>
              )}
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-60"
              >
                {saving ? (
                  <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusIcon className="h-3.5 w-3.5" />
                )}
                {editingId ? 'ذخیره تغییرات' : 'افزودن NVR'}
              </button>
            </div>
          </form>

          <div>
            <p className="mb-2 text-xs font-semibold text-slate-700">
              NVRهای ثبت‌شده ({nvrs.length.toLocaleString('fa-IR')})
            </p>
            {loading && nvrs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">در حال بارگذاری...</p>
            ) : nvrs.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-300 px-3 py-6 text-center text-xs text-slate-500">
                هنوز NVRی ثبت نشده است.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                {nvrs.map((nvr) => (
                  <li key={nvr.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                        {nvr.name}
                        {nvr.ip && (
                          <span dir="ltr" className="font-mono text-xs font-normal text-slate-400">
                            {nvr.ip}
                          </span>
                        )}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {(nvr.cameraCount ?? 0).toLocaleString('fa-IR')} دوربین ·{' '}
                        {(nvr.activeCount ?? 0).toLocaleString('fa-IR')} فعال
                        {nvr.description ? ` · ${nvr.description}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(nvr)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700"
                        title="ویرایش"
                        aria-label={`ویرایش ${nvr.name}`}
                      >
                        <PencilSquareIcon className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(nvr)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                        title="حذف"
                        aria-label={`حذف ${nvr.name}`}
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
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
