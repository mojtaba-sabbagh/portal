import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import type { CameraStatus } from '@/lib/camera-types';
import { getCameraList } from '@/lib/cameras';
import PrintButton from './PrintButton';

export const dynamic = 'force-dynamic';

const STATUS_LABELS: Record<CameraStatus, string> = {
  On: 'فعال',
  Off: 'غیرفعال',
  Unknown: 'نامشخص',
};

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function formatNumber(value: number): string {
  return value.toLocaleString('fa-IR');
}

export default async function CameraReportPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const filters = {
    q: firstValue(sp.q) ?? undefined,
    nvr: firstValue(sp.nvr) ?? undefined,
    region: firstValue(sp.region) ?? undefined,
    status: firstValue(sp.status) ?? undefined,
    deviceType: firstValue(sp.deviceType) ?? undefined,
  };

  const data = await getCameraList(filters);
  const { cameras, stats, filterOptions } = data;

  const deviceTypeLabel =
    !filters.deviceType || filters.deviceType.toLowerCase() === 'camera'
      ? 'دوربین‌ها (Camera)'
      : filters.deviceType === 'all'
        ? 'همه دستگاه‌ها'
        : filters.deviceType;

  const title =
    !filters.deviceType || filters.deviceType.toLowerCase() === 'camera'
      ? 'گزارش دوربین‌ها'
      : `گزارش تجهیزات — ${deviceTypeLabel}`;

  const activeFilters: string[] = [];
  if (filters.q) activeFilters.push(`جستجو: ${filters.q}`);
  if (filters.nvr) {
    if (filters.nvr === 'none') activeFilters.push('NVR: بدون NVR');
    else {
      const nvrName = filterOptions.nvrs.find((nvr) => String(nvr.id) === filters.nvr)?.name;
      activeFilters.push(`NVR: ${nvrName ?? filters.nvr}`);
    }
  }
  if (filters.region) {
    activeFilters.push(filters.region === 'none' ? 'منطقه: بدون منطقه' : `منطقه: ${filters.region}`);
  }
  if (filters.status) {
    activeFilters.push(
      `وضعیت: ${STATUS_LABELS[filters.status as CameraStatus] ?? filters.status}`,
    );
  }

  const rows = cameras.flatMap((camera) => {
    if (camera.nvrs.length === 0) {
      return [{ camera, nvrName: null as string | null, channel: null as number | null }];
    }
    return camera.nvrs.map((assignment) => ({
      camera,
      nvrName: assignment.nvrName ?? '—',
      channel: assignment.channel,
    }));
  });

  const generatedAt = new Date().toLocaleString('fa-IR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div dir="rtl" className="min-h-screen bg-slate-100 text-slate-900 print:bg-white">
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        @media print {
          html, body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          .report-table { font-size: 10px; }
          .report-table th, .report-table td { border-color: #64748b !important; }
          .report-table tr { break-inside: avoid; page-break-inside: avoid; }
          .report-table thead { display: table-header-group; }
        }
      `}</style>

      <div className="mx-auto max-w-[1500px] p-4 print:max-w-none print:p-0">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href="/cameras"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            <ArrowRightIcon className="h-4 w-4" />
            بازگشت به مدیریت دوربین‌ها
          </Link>
          <PrintButton />
        </div>

        <div className="rounded-2xl bg-white p-6 shadow-sm print:rounded-none print:p-0 print:shadow-none">
          <header className="mb-5 border-b-2 border-slate-800 pb-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold text-slate-900">{title}</h1>
                <p className="mt-1 text-xs text-slate-500">
                  نوع نمایش: {deviceTypeLabel}
                  {activeFilters.length > 0 ? ` · ${activeFilters.join(' · ')}` : ''}
                </p>
              </div>
              <div className="text-left text-xs leading-5 text-slate-500">
                <p>تاریخ گزارش: {generatedAt}</p>
                <p>تعداد {deviceTypeLabel}: {formatNumber(stats.total)}</p>
              </div>
            </div>
          </header>

          <section className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-5 print:grid-cols-5">
            {[
              ['کل', stats.total],
              ['فعال', stats.active],
              ['غیرفعال', stats.inactive],
              ['روی NVR', stats.withNvr],
              ['بدون NVR', stats.withoutNvr],
            ].map(([label, value]) => (
              <div
                key={String(label)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-center"
              >
                <p className="text-[11px] text-slate-500">{label}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-900">
                  {formatNumber(Number(value))}
                </p>
              </div>
            ))}
          </section>

          <div className="overflow-x-auto print:overflow-visible">
            <table className="report-table w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700">
                  <th className="border border-slate-300 px-2 py-2 text-center font-semibold">ردیف</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">نام دستگاه</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">IP</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">MAC</th>
                  <th className="border border-slate-300 px-2 py-2 text-center font-semibold">وضعیت</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">NVR</th>
                  <th className="border border-slate-300 px-2 py-2 text-center font-semibold">کانال</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">منطقه</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">نوع دستگاه</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">برند</th>
                  <th className="border border-slate-300 px-2 py-2 text-center font-semibold">مگاپیکسل</th>
                  <th className="border border-slate-300 px-2 py-2 text-right font-semibold">توضیحات</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td colSpan={12} className="border border-slate-300 px-3 py-8 text-center text-slate-500">
                      موردی برای نمایش وجود ندارد.
                    </td>
                  </tr>
                )}
                {rows.map((row, index) => (
                  <tr key={`${row.camera.id}-${row.nvrName ?? 'none'}-${row.channel ?? 'x'}-${index}`}>
                    <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums text-slate-600">
                      {formatNumber(index + 1)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-medium text-slate-900">
                      {row.camera.name}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-slate-700" dir="ltr">
                      {row.camera.ip ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 font-mono text-slate-700" dir="ltr">
                      {row.camera.mac ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center">
                      {STATUS_LABELS[row.camera.status] ?? row.camera.status}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                      {row.nvrName ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums text-slate-700">
                      {row.channel !== null ? formatNumber(row.channel) : '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                      {row.camera.region ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                      {row.camera.deviceType ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-700">
                      {row.camera.brand ?? '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums text-slate-700">
                      {row.camera.megapixel !== null ? formatNumber(row.camera.megapixel) : '—'}
                    </td>
                    <td className="border border-slate-300 px-2 py-1.5 text-slate-600">
                      {row.camera.notes ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <footer className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-500">
            <span>
              تعداد {deviceTypeLabel}: {formatNumber(cameras.length)} · تعداد ردیف‌های گزارش (دوربین × NVR):{' '}
              {formatNumber(rows.length)}
            </span>
            <span>سامانه مدیریت دوربین‌ها</span>
          </footer>
        </div>
      </div>
    </div>
  );
}
