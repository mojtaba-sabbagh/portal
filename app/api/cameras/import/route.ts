import { NextRequest, NextResponse } from 'next/server';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { importCameraData, parseCameraWorkbook } from '@/lib/camera-import';
import { getDb } from '@/lib/db';
import { parseXlsxFirstSheet } from '@/lib/xlsx-reader';

const MAX_IMPORT_BYTES = 10 * 1024 * 1024;

export async function POST(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const form = await req.formData();
    const file = form.get('file');

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'فایل اکسل انتخاب نشده است.' }, { status: 400 });
    }
    if (!/\.xlsx$/i.test(file.name)) {
      return NextResponse.json({ error: 'فقط فایل با پسوند .xlsx پشتیبانی می‌شود.' }, { status: 400 });
    }
    if (file.size > MAX_IMPORT_BYTES) {
      return NextResponse.json({ error: 'حجم فایل اکسل باید کمتر از ۱۰ مگابایت باشد.' }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let sheet;
    try {
      sheet = parseXlsxFirstSheet(buffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'فایل اکسل قابل خواندن نیست.';
      return NextResponse.json({ error: message }, { status: 400 });
    }

    const parsed = parseCameraWorkbook(sheet);
    if (parsed.rows.length === 0) {
      return NextResponse.json(
        { error: 'در فایل اکسل ردیف دوربینی پیدا نشد. ستون‌های Status, Name, IP, NVR, MAC address را بررسی کنید.' },
        { status: 400 },
      );
    }

    const summary = await importCameraData(getDb(), parsed);
    return NextResponse.json({ success: true, summary });
  } catch (err) {
    console.error('Failed to import cameras:', err);
    return NextResponse.json({ error: 'خطا در ورود اطلاعات از فایل اکسل' }, { status: 500 });
  }
}
