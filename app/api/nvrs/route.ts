import { NextRequest, NextResponse } from 'next/server';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { getNvrList } from '@/lib/cameras';
import { emptyToNull, isValidIPv4 } from '@/lib/camera-validation';
import { getDb } from '@/lib/db';

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002',
  );
}

export async function GET(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json({ nvrs: await getNvrList() });
  } catch (err) {
    console.error('Failed to list NVRs:', err);
    return NextResponse.json({ error: 'خطا در دریافت لیست NVRها' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const name = emptyToNull(body.name);
    const ip = emptyToNull(body.ip);
    const description = emptyToNull(body.description);

    if (!name) return NextResponse.json({ error: 'نام NVR الزامی است.' }, { status: 400 });
    if (name.length > 120) return NextResponse.json({ error: 'نام NVR حداکثر ۱۲۰ کاراکتر است.' }, { status: 400 });
    if (ip && !isValidIPv4(ip)) {
      return NextResponse.json({ error: 'آدرس IP مربوط به NVR معتبر نیست.' }, { status: 400 });
    }
    if (description && description.length > 500) {
      return NextResponse.json({ error: 'توضیحات NVR حداکثر ۵۰۰ کاراکتر است.' }, { status: 400 });
    }

    try {
      const created = await getDb().nvr.create({ data: { name, ip, description } });
      return NextResponse.json({ success: true, data: created }, { status: 201 });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return NextResponse.json({ error: 'NVRی با این نام قبلاً ثبت شده است.' }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error('Failed to create NVR:', err);
    return NextResponse.json({ error: 'خطا در ثبت NVR' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const id = Number(body.id);
    const name = emptyToNull(body.name);
    const ip = emptyToNull(body.ip);
    const description = emptyToNull(body.description);

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'شناسه NVR معتبر نیست.' }, { status: 400 });
    }
    if (!name) return NextResponse.json({ error: 'نام NVR الزامی است.' }, { status: 400 });
    if (name.length > 120) return NextResponse.json({ error: 'نام NVR حداکثر ۱۲۰ کاراکتر است.' }, { status: 400 });
    if (ip && !isValidIPv4(ip)) {
      return NextResponse.json({ error: 'آدرس IP مربوط به NVR معتبر نیست.' }, { status: 400 });
    }

    const db = getDb();
    const existing = await db.nvr.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'NVR پیدا نشد.' }, { status: 404 });

    try {
      const updated = await db.nvr.update({ where: { id }, data: { name, ip, description } });
      return NextResponse.json({ success: true, data: updated });
    } catch (err) {
      if (isUniqueViolation(err)) {
        return NextResponse.json({ error: 'NVRی با این نام قبلاً ثبت شده است.' }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error('Failed to update NVR:', err);
    return NextResponse.json({ error: 'خطا در به‌روزرسانی NVR' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'شناسه NVR معتبر نیست.' }, { status: 400 });
    }

    const db = getDb();
    const existing = await db.nvr.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'NVR پیدا نشد.' }, { status: 404 });

    await db.nvr.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to delete NVR:', err);
    return NextResponse.json({ error: 'خطا در حذف NVR' }, { status: 500 });
  }
}
