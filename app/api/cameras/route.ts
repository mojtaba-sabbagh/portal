import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { validateCameraPayload } from '@/lib/camera-validation';
import { deleteCameraImage, saveCameraImage } from '@/lib/camera-images';
import { cameraInclude, getCameraList, readCameraRequest, serializeCamera } from '@/lib/cameras';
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
    const searchParams = req.nextUrl.searchParams;
    const result = await getCameraList({
      q: searchParams.get('q') ?? undefined,
      nvr: searchParams.get('nvr') ?? undefined,
      region: searchParams.get('region') ?? undefined,
      status: searchParams.get('status') ?? undefined,
      deviceType: searchParams.get('deviceType') ?? undefined,
    });
    return NextResponse.json(result);
  } catch (err) {
    console.error('Failed to list cameras:', err);
    return NextResponse.json({ error: 'خطا در دریافت لیست دوربین‌ها' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const { payload, image } = await readCameraRequest(req);
    const validation = validateCameraPayload(payload);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.errors.join(' '), errors: validation.errors }, { status: 400 });
    }

    const data = validation.data;
    const db = getDb();

    if (data.nvrs.length > 0) {
      const count = await db.nvr.count({ where: { id: { in: data.nvrs.map((item) => item.nvrId) } } });
      if (count !== data.nvrs.length) {
        return NextResponse.json({ error: 'یکی از NVRهای انتخاب‌شده معتبر نیست.' }, { status: 400 });
      }
    }

    const conflicts: Prisma.CameraWhereInput[] = [];
    if (data.ip) conflicts.push({ ip: data.ip });
    if (data.mac) conflicts.push({ mac: data.mac });
    if (conflicts.length > 0) {
      const existing = await db.camera.findFirst({ where: { OR: conflicts } });
      if (existing) {
        const message =
          data.ip && existing.ip === data.ip
            ? `این IP قبلاً برای «${existing.name}» ثبت شده است.`
            : `این MAC قبلاً برای «${existing.name}» ثبت شده است.`;
        return NextResponse.json({ error: message }, { status: 409 });
      }
    }

    let savedImageUrl: string | null = null;
    if (image) {
      if (!data.mac) {
        return NextResponse.json({ error: 'برای آپلود تصویر، MAC دوربین الزامی است.' }, { status: 400 });
      }
      const saved = await saveCameraImage(data.mac, image);
      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 400 });
      }
      savedImageUrl = saved.url;
    }

    try {
      const created = await db.camera.create({
        data: {
          name: data.name,
          ip: data.ip,
          mac: data.mac,
          status: data.status,
          deviceType: data.deviceType,
          brand: data.brand,
          megapixel: data.megapixel,
          region: data.region,
          notes: data.notes,
          imagePath: savedImageUrl,
          nvrs: {
            create: data.nvrs.map((item) => ({ nvrId: item.nvrId, channel: item.channel })),
          },
        },
        include: cameraInclude,
      });

      return NextResponse.json({ success: true, data: serializeCamera(created) }, { status: 201 });
    } catch (err) {
      if (savedImageUrl) await deleteCameraImage(savedImageUrl);
      if (isUniqueViolation(err)) {
        return NextResponse.json({ error: 'IP یا MAC واردشده تکراری است.' }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error('Failed to create camera:', err);
    return NextResponse.json({ error: 'خطا در ثبت دوربین' }, { status: 500 });
  }
}
