import { NextRequest, NextResponse } from 'next/server';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { readCameraImage } from '@/lib/camera-images';

type RouteContext = { params: Promise<{ filename: string }> };

export async function GET(req: NextRequest, context: RouteContext) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  const { filename } = await context.params;
  const decoded = decodeURIComponent(filename || '');
  const image = await readCameraImage(decoded);
  if (!image) {
    return NextResponse.json({ error: 'تصویر پیدا نشد.' }, { status: 404 });
  }

  return new NextResponse(new Uint8Array(image.buffer), {
    status: 200,
    headers: {
      'Content-Type': image.mime,
      'Content-Length': String(image.buffer.length),
      'Cache-Control': 'private, max-age=60',
    },
  });
}
