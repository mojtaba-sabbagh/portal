import { NextRequest, NextResponse } from 'next/server';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { getIpPool } from '@/lib/cameras';
import { isValidIPv4 } from '@/lib/camera-validation';
import { getDb } from '@/lib/db';

export async function GET(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    return NextResponse.json(await getIpPool());
  } catch (err) {
    console.error('Failed to load IP pool:', err);
    return NextResponse.json({ error: 'خطا در دریافت لیست IPها' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const rawList: unknown[] = Array.isArray(body.ips) ? body.ips : body.ip ? [body.ip] : [];
    const ips = rawList
      .map((value) => String(value ?? '').trim())
      .filter((value) => value.length > 0);

    if (ips.length === 0) {
      return NextResponse.json({ error: 'حداقل یک آدرس IP وارد کنید.' }, { status: 400 });
    }
    const invalid = ips.filter((ip) => !isValidIPv4(ip));
    if (invalid.length > 0) {
      return NextResponse.json({ error: `آدرس IP معتبر نیست: ${invalid.join(', ')}` }, { status: 400 });
    }

    const unique = Array.from(new Set(ips));
    const result = await getDb().ipAddress.createMany({
      data: unique.map((ip) => ({ ip })),
      skipDuplicates: true,
    });

    return NextResponse.json({ success: true, added: result.count, pool: await getIpPool() });
  } catch (err) {
    console.error('Failed to add IPs:', err);
    return NextResponse.json({ error: 'خطا در افزودن IP' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json().catch(() => ({}));
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'شناسه IP معتبر نیست.' }, { status: 400 });
    }

    const db = getDb();
    const entry = await db.ipAddress.findUnique({ where: { id } });
    if (!entry) return NextResponse.json({ error: 'این IP در استخر ثبت نشده است.' }, { status: 404 });

    const camera = await db.camera.findFirst({ where: { ip: entry.ip }, select: { name: true } });
    if (camera) {
      return NextResponse.json(
        { error: `این IP به دوربین «${camera.name}» اختصاص دارد و قابل حذف از استخر نیست.` },
        { status: 409 },
      );
    }

    await db.ipAddress.delete({ where: { id } });
    return NextResponse.json({ success: true, pool: await getIpPool() });
  } catch (err) {
    console.error('Failed to delete IP:', err);
    return NextResponse.json({ error: 'خطا در حذف IP' }, { status: 500 });
  }
}
