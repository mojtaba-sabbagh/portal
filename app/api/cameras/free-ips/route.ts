import { NextRequest, NextResponse } from 'next/server';
import { authenticateCameraRequest } from '@/lib/camera-auth';
import { getIpPool } from '@/lib/cameras';

export async function GET(req: NextRequest) {
  const auth = authenticateCameraRequest(req);
  if (!auth.ok) return auth.response;

  try {
    const pool = await getIpPool();
    const freeEntries = pool.entries.filter((entry) => !entry.usedBy);
    return NextResponse.json({
      freeIps: freeEntries.map((entry) => entry.ip),
      freeCount: pool.freeCount,
      totalInPool: pool.totalInPool,
      entries: pool.entries,
    });
  } catch (err) {
    console.error('Failed to list free IPs:', err);
    return NextResponse.json({ error: 'خطا در دریافت IPهای خالی' }, { status: 500 });
  }
}
