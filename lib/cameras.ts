import type { Prisma } from '@prisma/client';
import { getDb } from './db';
import type {
  CameraListResponse,
  CameraRecord,
  CameraStats,
  CameraStatus,
  IpPoolEntry,
  NvrRecord,
} from './camera-types';
import { CAMERA_DEVICE_TYPE } from './camera-types';
import { isValidIPv4 } from './camera-validation';

/** Default list scope: only devices with Device type = "Camera". */
const cameraDeviceTypeWhere: Prisma.CameraWhereInput = {
  deviceType: { equals: CAMERA_DEVICE_TYPE, mode: 'insensitive' },
};

/**
 * Resolves the Device type scope for a request.
 * - undefined/empty => cameras only (default)
 * - "all"           => every device (camera, NVR, router, ...)
 * - anything else   => that exact Device type
 */
function deviceTypeWhereFor(deviceType?: string): Prisma.CameraWhereInput | null {
  const value = deviceType?.trim();
  if (value === 'all') return null;
  if (value) return { deviceType: { equals: value, mode: 'insensitive' } };
  return cameraDeviceTypeWhere;
}

export const cameraInclude = {
  nvrs: {
    include: {
      nvr: { select: { id: true, name: true } },
    },
    orderBy: { channel: 'asc' as const },
  },
} satisfies Prisma.CameraInclude;

type CameraWithNvrs = Prisma.CameraGetPayload<{ include: typeof cameraInclude }>;

export function serializeCamera(camera: CameraWithNvrs): CameraRecord {
  return {
    id: camera.id,
    name: camera.name,
    ip: camera.ip,
    mac: camera.mac,
    status: camera.status as CameraStatus,
    deviceType: camera.deviceType,
    brand: camera.brand,
    megapixel: camera.megapixel,
    region: camera.region,
    imagePath: camera.imagePath,
    notes: camera.notes,
    createdAt: camera.createdAt.toISOString(),
    updatedAt: camera.updatedAt.toISOString(),
    nvrs: camera.nvrs
      .map((assignment) => ({
        id: assignment.id,
        nvrId: assignment.nvrId,
        nvrName: assignment.nvr.name,
        channel: assignment.channel,
      }))
      .sort((a, b) => (a.nvrName ?? '').localeCompare(b.nvrName ?? '', 'fa') || (a.channel ?? 0) - (b.channel ?? 0)),
  };
}

function ipSortValue(ip: string | null): number {
  if (!ip || !isValidIPv4(ip)) return Number.MAX_SAFE_INTEGER;
  return ip.split('.').reduce((acc, part) => acc * 256 + Number(part), 0);
}

export type CameraFilters = {
  q?: string;
  nvr?: string;
  region?: string;
  status?: string;
  deviceType?: string;
};

function buildCameraWhere(filters: CameraFilters): Prisma.CameraWhereInput {
  const and: Prisma.CameraWhereInput[] = [];
  const typeWhere = deviceTypeWhereFor(filters.deviceType);
  if (typeWhere) and.push(typeWhere);

  const q = filters.q?.trim();
  if (q) {
    const or: Prisma.CameraWhereInput[] = [
      { mac: { contains: q, mode: 'insensitive' } },
      { ip: { contains: q, mode: 'insensitive' } },
      { name: { contains: q, mode: 'insensitive' } },
      { deviceType: { contains: q, mode: 'insensitive' } },
      { brand: { contains: q, mode: 'insensitive' } },
    ];

    // Allow searching MAC with dashes or spaces while storing colons.
    const colonized = q.replace(/[-\s]/g, ':').toUpperCase();
    if (colonized !== q.toUpperCase()) {
      or.push({ mac: { contains: colonized, mode: 'insensitive' } });
    }
    and.push({ OR: or });
  }

  if (filters.nvr === 'none') {
    and.push({ nvrs: { none: {} } });
  } else if (filters.nvr) {
    const nvrId = Number(filters.nvr);
    if (Number.isInteger(nvrId) && nvrId > 0) {
      and.push({ nvrs: { some: { nvrId } } });
    }
  }

  if (filters.region === 'none') {
    and.push({ OR: [{ region: null }, { region: '' }] });
  } else if (filters.region) {
    and.push({ region: filters.region });
  }

  if (filters.status && ['On', 'Off', 'Unknown'].includes(filters.status)) {
    and.push({ status: filters.status as CameraStatus });
  }

  return and.length > 0 ? { AND: and } : {};
}

export async function getCameraList(filters: CameraFilters): Promise<CameraListResponse> {
  const db = getDb();
  const scopeWhere = deviceTypeWhereFor(filters.deviceType);

  const [filtered, scopedDevices, deviceTypeRows, nvrRows] = await Promise.all([
    db.camera.findMany({ where: buildCameraWhere(filters), include: cameraInclude }),
    db.camera.findMany({
      where: scopeWhere ?? {},
      select: {
        id: true,
        status: true,
        region: true,
        deviceType: true,
        nvrs: { select: { nvrId: true } },
      },
    }),
    db.camera.findMany({ select: { deviceType: true }, distinct: ['deviceType'] }),
    db.nvr.findMany({
      orderBy: { name: 'asc' },
      include: {
        cameras: {
          where: scopeWhere ? { camera: scopeWhere } : {},
          include: { camera: { select: { status: true } } },
        },
      },
    }),
  ]);

  const cameras = filtered
    .map(serializeCamera)
    .sort((a, b) => ipSortValue(a.ip) - ipSortValue(b.ip) || a.name.localeCompare(b.name, 'fa'));

  const stats: CameraStats = {
    total: scopedDevices.length,
    active: scopedDevices.filter((camera) => camera.status === 'On').length,
    inactive: scopedDevices.filter((camera) => camera.status === 'Off').length,
    unknown: scopedDevices.filter((camera) => camera.status === 'Unknown').length,
    withNvr: scopedDevices.filter((camera) => camera.nvrs.length > 0).length,
    withoutNvr: scopedDevices.filter((camera) => camera.nvrs.length === 0).length,
    byNvr: nvrRows.map((nvr) => ({
      nvrId: nvr.id,
      name: nvr.name,
      count: nvr.cameras.length,
      active: nvr.cameras.filter((assignment) => assignment.camera.status === 'On').length,
    })),
  };

  const regions = Array.from(new Set(scopedDevices.map((c) => c.region).filter(Boolean) as string[])).sort((a, b) =>
    a.localeCompare(b, 'fa'),
  );
  const deviceTypes = Array.from(
    new Set(deviceTypeRows.map((row) => row.deviceType).filter(Boolean) as string[]),
  ).sort((a, b) => a.localeCompare(b, 'fa'));

  return {
    cameras,
    filteredTotal: cameras.length,
    stats,
    filterOptions: {
      nvrs: nvrRows.map((nvr) => ({ id: nvr.id, name: nvr.name })),
      regions,
      deviceTypes,
    },
  };
}

export async function getNvrList(): Promise<NvrRecord[]> {
  const db = getDb();
  const rows = await db.nvr.findMany({
    orderBy: { name: 'asc' },
    include: {
      cameras: {
        where: { camera: cameraDeviceTypeWhere },
        include: { camera: { select: { status: true } } },
      },
    },
  });

  return rows.map((nvr) => ({
    id: nvr.id,
    name: nvr.name,
    ip: nvr.ip,
    description: nvr.description,
    cameraCount: nvr.cameras.length,
    activeCount: nvr.cameras.filter((assignment) => assignment.camera.status === 'On').length,
  }));
}

export type IpPoolResponse = {
  entries: IpPoolEntry[];
  freeCount: number;
  usedCount: number;
  totalInPool: number;
};

export async function getIpPool(): Promise<IpPoolResponse> {
  const db = getDb();
  const [pool, cameras] = await Promise.all([
    db.ipAddress.findMany({ orderBy: { id: 'asc' } }),
    db.camera.findMany({ where: { ip: { not: null } }, select: { id: true, name: true, ip: true } }),
  ]);

  const usedByIp = new Map<string, { id: number; name: string }>();
  for (const camera of cameras) {
    if (camera.ip) usedByIp.set(camera.ip, { id: camera.id, name: camera.name });
  }

  const entries: IpPoolEntry[] = pool
    .map((entry) => ({
      id: entry.id,
      ip: entry.ip,
      note: entry.note,
      usedBy: usedByIp.get(entry.ip) ?? null,
    }))
    .sort((a, b) => ipSortValue(a.ip) - ipSortValue(b.ip));

  const freeCount = entries.filter((entry) => !entry.usedBy).length;

  return {
    entries,
    freeCount,
    usedCount: entries.length - freeCount,
    totalInPool: entries.length,
  };
}

export async function readCameraRequest(req: Request): Promise<{ payload: unknown; image: File | null }> {
  const contentType = req.headers.get('content-type') || '';

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const rawPayload = form.get('payload');

    let payload: unknown = {};
    if (typeof rawPayload === 'string') {
      try {
        payload = JSON.parse(rawPayload);
      } catch {
        payload = {};
      }
    }

    const image = form.get('image');
    const file = image instanceof File && image.size > 0 ? image : null;
    return { payload, image: file };
  }

  const payload = await req.json().catch(() => ({}));
  return { payload, image: null };
}
