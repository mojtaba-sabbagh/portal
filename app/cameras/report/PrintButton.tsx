'use client';

import { PrinterIcon } from '@heroicons/react/24/outline';

export default function PrintButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-blue-500"
    >
      <PrinterIcon className="h-4 w-4" />
      چاپ گزارش
    </button>
  );
}
