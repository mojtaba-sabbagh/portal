import { NextRequest, NextResponse } from 'next/server';
import type { Prisma } from '@prisma/client';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { validateCameraPayload } from '@/lib/camera-validation';
import { deleteCameraImage, renameCameraImage, saveCameraImage } from '@/lib/camera-images';
import { cameraInclude, readCameraRequest, serializeCamera } from '@/lib/cameras';
import { getDb } from '@/lib/db';

type RouteContext = { params: Promise<{ id: string }> };

function isUniqueViolation(error: unknown): boolean {
  return Boolean(
    error && typeof error === 'object' && 'code' in error && (error as { code?: string }).code === 'P2002',
  );
}

async function parseId(context: RouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number(id);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export async function GET(req: NextRequest, context: RouteContext) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  const id = await parseId(context);
  if (!id) return NextResponse.json({ error: 'شناسه دوربین معتبر نیست.' }, { status: 400 });

  try {
    const camera = await getDb().camera.findUnique({ where: { id }, include: cameraInclude });
    if (!camera) return NextResponse.json({ error: 'دوربین پیدا نشد.' }, { status: 404 });
    return NextResponse.json({ success: true, data: serializeCamera(camera) });
  } catch (err) {
    console.error('Failed to read camera:', err);
    return NextResponse.json({ error: 'خطا در دریافت اطلاعات دوربین' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest, context: RouteContext) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  const id = await parseId(context);
  if (!id) return NextResponse.json({ error: 'شناسه دوربین معتبر نیست.' }, { status: 400 });

  const db = getDb();
  const existing = await db.camera.findUnique({ where: { id }, include: cameraInclude });
  if (!existing) return NextResponse.json({ error: 'دوربین پیدا نشد.' }, { status: 404 });

  try {
    const { payload, image } = await readCameraRequest(req);
    const validation = validateCameraPayload(payload);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.errors.join(' '), errors: validation.errors }, { status: 400 });
    }

    const data = validation.data;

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
      const duplicate = await db.camera.findFirst({
        where: { AND: [{ id: { not: id } }, { OR: conflicts }] },
      });
      if (duplicate) {
        const message =
          data.ip && duplicate.ip === data.ip
            ? `این IP قبلاً برای «${duplicate.name}» ثبت شده است.`
            : `این MAC قبلاً برای «${duplicate.name}» ثبت شده است.`;
        return NextResponse.json({ error: message }, { status: 409 });
      }
    }

    let imagePath = existing.imagePath;
    let oldImageToDelete: string | null = null;
    let savedNewImagePath: string | null = null;

    if (image) {
      if (!data.mac) {
        return NextResponse.json({ error: 'برای آپلود تصویر، MAC دوربین الزامی است.' }, { status: 400 });
      }
      const saved = await saveCameraImage(data.mac, image);
      if (!saved.ok) {
        return NextResponse.json({ error: saved.error }, { status: 400 });
      }
      savedNewImagePath = saved.url;
      if (existing.imagePath && existing.imagePath !== saved.url) {
        oldImageToDelete = existing.imagePath;
      }
      imagePath = saved.url;
    } else if (data.removeImage) {
      oldImageToDelete = existing.imagePath;
      imagePath = null;
    } else if (existing.imagePath && existing.mac !== data.mac && data.mac) {
      imagePath = await renameCameraImage(existing.imagePath, data.mac);
    }

    try {
      await db.camera.update({
        where: { id },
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
          imagePath,
        },
      });

      const keepNvrIds = data.nvrs.map((item) => item.nvrId);
      await db.cameraNvr.deleteMany({
        where: {
          cameraId: id,
          ...(keepNvrIds.length > 0 ? { nvrId: { notIn: keepNvrIds } } : {}),
        },
      });

      for (const assignment of data.nvrs) {
        await db.cameraNvr.upsert({
          where: { cameraId_nvrId: { cameraId: id, nvrId: assignment.nvrId } },
          update: { channel: assignment.channel },
          create: { cameraId: id, nvrId: assignment.nvrId, channel: assignment.channel },
        });
      }

      if (oldImageToDelete) await deleteCameraImage(oldImageToDelete);

      const fresh = await db.camera.findUnique({ where: { id }, include: cameraInclude });
      return NextResponse.json({ success: true, data: fresh ? serializeCamera(fresh) : null });
    } catch (err) {
      if (savedNewImagePath && savedNewImagePath !== existing.imagePath) {
        await deleteCameraImage(savedNewImagePath);
      }
      if (isUniqueViolation(err)) {
        return NextResponse.json({ error: 'IP یا MAC واردشده تکراری است.' }, { status: 409 });
      }
      throw err;
    }
  } catch (err) {
    console.error('Failed to update camera:', err);
    return NextResponse.json({ error: 'خطا در به‌روزرسانی دوربین' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest, context: RouteContext) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  const id = await parseId(context);
  if (!id) return NextResponse.json({ error: 'شناسه دوربین معتبر نیست.' }, { status: 400 });

  try {
    const db = getDb();
    const existing = await db.camera.findUnique({ where: { id } });
    if (!existing) return NextResponse.json({ error: 'دوربین پیدا نشد.' }, { status: 404 });

    await db.camera.delete({ where: { id } });
    await deleteCameraImage(existing.imagePath);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Failed to delete camera:', err);
    return NextResponse.json({ error: 'خطا در حذف دوربین' }, { status: 500 });
  }
}
