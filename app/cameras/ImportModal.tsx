'use client';

import { useState } from 'react';
import {
  ArrowPathIcon,
  ArrowUpTrayIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';

type ImportSummary = {
  totalDeviceRows: number;
  camerasCreated: number;
  camerasUpdated: number;
  camerasSkipped: number;
  nonCameraDevices: number;
  nvrsCreated: number;
  assignments: number;
  ipsAdded: number;
  ipsTotal: number;
  errors: string[];
};

type Props = {
  onClose: () => void;
  onImported: (message: string) => void;
};

export default function ImportModal({ onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!file) {
      setError('فایل اکسل انتخاب نشده است.');
      return;
    }

    const formData = new FormData();
    formData.append('file', file);

    setBusy(true);
    try {
      const res = await fetch('/api/cameras/import', { method: 'POST', body: formData });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || 'خطا در ورود اطلاعات از فایل اکسل');
        return;
      }
      setSummary(json.summary as ImportSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ورود اطلاعات از فایل اکسل');
    } finally {
      setBusy(false);
    }
  };

  const summaryMessage = () => {
    if (!summary) return 'ورود اطلاعات انجام شد.';
    return `ورود از اکسل انجام شد: ${summary.camerasCreated} مورد جدید، ${summary.camerasUpdated} مورد به‌روزرسانی.`;
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-sm">
      <div className="mx-auto my-4 w-full max-w-xl rounded-2xl bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <ArrowUpTrayIcon className="h-5 w-5 text-blue-600" />
            ورود دوربین‌ها از فایل اکسل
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
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs leading-6 text-slate-600">
            <p className="font-semibold text-slate-700">ساختار مورد انتظار برگه اول فایل:</p>
            <p className="mt-1">
              ستون‌های <span dir="ltr">Status</span>، <span dir="ltr">Name</span>،{' '}
              <span dir="ltr">IP</span>، <span dir="ltr">Chanel</span>، <span dir="ltr">NVR</span>،{' '}
              <span dir="ltr">MAC address</span>، <span dir="ltr">Device type</span>،{' '}
              <span dir="ltr">Brand</span>، <span dir="ltr">Mega Pixcel</span>،{' '}
              <span dir="ltr">Region</span>. ردیف‌هایی که <span dir="ltr">Device type</span> آن‌ها{' '}
              <span dir="ltr">Camera</span> است دوربین محسوب می‌شوند و در نمای پیش‌فرض و آمار دوربین‌ها
              شمرده می‌شوند؛ سایر دستگاه‌ها (NVR، Router و ...) با نوع خودشان ثبت می‌شوند و از فیلتر «نوع
              دستگاه» قابل مشاهده‌اند. تمام IPهای معتبر فایل به استخر IPهای خالی اضافه می‌شوند و
              دستگاه‌های موجود بر اساس MAC یا IP به‌روزرسانی می‌شوند.
            </p>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {!summary ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="camera-import-file">
                  فایل اکسل (.xlsx)
                </label>
                <input
                  id="camera-import-file"
                  type="file"
                  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-xs file:font-medium file:text-blue-700 hover:file:bg-blue-100"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={busy}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  disabled={busy || !file}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {busy ? <ArrowPathIcon className="h-4 w-4 animate-spin" /> : <ArrowUpTrayIcon className="h-4 w-4" />}
                  {busy ? 'در حال پردازش...' : 'شروع ورود اطلاعات'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                <CheckCircleIcon className="h-5 w-5" />
                ورود اطلاعات با موفقیت انجام شد.
              </div>

              <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
                {[
                  ['ردیف‌های دستگاه', summary.totalDeviceRows],
                  ['دوربین جدید', summary.camerasCreated],
                  ['به‌روزرسانی‌شده', summary.camerasUpdated],
                  ['دستگاه غیردوربین', summary.nonCameraDevices],
                  ['NVR جدید', summary.nvrsCreated],
                  ['اتصال به NVR', summary.assignments],
                  ['IP اضافه‌شده', summary.ipsAdded],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-[11px] text-slate-500">{label}</p>
                    <p className="mt-0.5 font-bold text-slate-800 tabular-nums">
                      {Number(value).toLocaleString('fa-IR')}
                    </p>
                  </div>
                ))}
              </div>

              {summary.errors.length > 0 && (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <p className="mb-1 font-semibold">
                    {summary.errors.length.toLocaleString('fa-IR')} ردیف با خطا مواجه شد:
                  </p>
                  <ul className="list-inside list-disc space-y-0.5">
                    {summary.errors.slice(0, 10).map((item, index) => (
                      <li key={index}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onImported(summaryMessage())}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                >
                  بستن و نمایش لیست
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
