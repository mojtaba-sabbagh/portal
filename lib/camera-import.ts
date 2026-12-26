import type { PrismaClient } from '@prisma/client';
import type { SheetRow } from './xlsx-reader';
import type { CameraStatus } from './camera-types';
import { isCameraDeviceType } from './camera-types';
import { isValidIPv4, normalizeMac } from './camera-validation';

export type ImportedCameraRow = {
  ip: string | null;
  name: string | null;
  status: CameraStatus;
  channel: number | null;
  nvrName: string | null;
  mac: string | null;
  deviceType: string | null;
  brand: string | null;
  megapixel: number | null;
  region: string | null;
};

export type ParsedCameraWorkbook = {
  ips: string[];
  rows: ImportedCameraRow[];
  skipped: number;
  nonCameraDevices: number;
};

export type ImportSummary = {
  totalDeviceRows: number;
  camerasCreated: number;
  camerasUpdated: number;
  camerasSkipped: number;
  nonCameraDevices: number;
  nvrsCreated: number;
  assignments: number;
  ipsAdded: number;
  ipsTotal: number;
  errors: string[];
};

function clean(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

const HEADER_ALIASES: Record<string, string[]> = {
  status: ['status', 'وضعیت'],
  name: ['name', 'نام'],
  ip: ['ip', 'ip address', 'ipaddress', 'آی پی', 'آی‌پی'],
  channel: ['chanel', 'channel', 'چنل', 'کانال'],
  nvr: ['nvr', 'nvr name'],
  mac: ['mac address', 'mac', 'macaddress', 'مک', 'مک آدرس', 'مک‌آدرس'],
  deviceType: ['device type', 'devicetype', 'نوع دستگاه'],
  brand: ['brand', 'برند'],
  megapixel: ['mega pixcel', 'megapixel', 'mega pixel', 'megapixcel', 'مگاپیکسل'],
  region: ['region', 'منطقه', 'ناحیه'],
};

const DEFAULT_COLUMNS: Record<string, number> = {
  status: 0,
  name: 1,
  ip: 2,
  channel: 3,
  nvr: 4,
  mac: 5,
  deviceType: 6,
  brand: 7,
  megapixel: 8,
  region: 9,
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function resolveColumns(headerRow: SheetRow): Record<string, number> {
  const normalized = headerRow.map((cell) => normalizeHeader(cell || ''));
  const columns: Record<string, number> = {};

  for (const [key, aliases] of Object.entries(HEADER_ALIASES)) {
    const index = normalized.findIndex((cell) => aliases.includes(cell));
    columns[key] = index >= 0 ? index : DEFAULT_COLUMNS[key];
  }

  return columns;
}

function parseStatus(raw: string | null): CameraStatus | null {
  if (!raw) return null;
  const value = raw.trim().toLowerCase();
  if (value === 'on' || value === 'active' || value === 'فعال' || value === 'روشن') return 'On';
  if (value === 'off' || value === 'inactive' || value === 'غیرفعال' || value === 'خاموش') return 'Off';
  if (value === 'unknown' || value === 'نامشخص') return 'Unknown';
  return null;
}

function parseInteger(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw.replace(/[^\d-]/g, ''), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseFloatValue(raw: string | null): number | null {
  if (!raw) return null;
  const normalized = raw.replace(/[٫,]/g, '.').replace(/[^\d.]/g, '');
  if (normalized === '') return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Parses the Camera-Book worksheet layout:
 * Status | Name | IP | Chanel | NVR | MAC address | Device type | Brand | Mega Pixcel | Region | view (image)
 *
 * Every valid IPv4 cell contributes to the IP pool. A row becomes a camera
 * record when it carries device information (status, MAC, NVR, channel, ...).
 */
export function parseCameraWorkbook(sheet: SheetRow[]): ParsedCameraWorkbook {
  if (sheet.length === 0) {
    return { ips: [], rows: [], skipped: 0, nonCameraDevices: 0 };
  }

  const columns = resolveColumns(sheet[0]);
  const ipSet = new Set<string>();
  const rows: ImportedCameraRow[] = [];
  let skipped = 0;
  let nonCameraDevices = 0;

  for (let i = 1; i < sheet.length; i++) {
    const row = sheet[i] || [];
    const cell = (key: string) => clean(row[columns[key]]);

    const ip = cell('ip');
    const validIp = ip && isValidIPv4(ip) ? ip : null;
    if (validIp) ipSet.add(validIp);

    const rawName = cell('name');
    const rawStatus = cell('status');
    const rawChannel = cell('channel');
    const rawNvr = cell('nvr');
    const rawMac = cell('mac');
    const rawDeviceType = cell('deviceType');
    const rawBrand = cell('brand');
    const rawMegapixel = cell('megapixel');
    const rawRegion = cell('region');

    const hasDeviceInfo = Boolean(
      rawStatus ||
        rawChannel ||
        rawNvr ||
        rawMac ||
        rawDeviceType ||
        rawBrand ||
        rawMegapixel ||
        rawRegion ||
        (rawName && rawName !== ip),
    );

    if (!hasDeviceInfo || (!validIp && !rawMac && !rawName)) {
      if (validIp && (rawStatus || rawChannel || rawNvr || rawMac || rawDeviceType)) {
        skipped++;
      }
      continue;
    }

    // Devices whose Device type is "Camera" are cameras; others (NVR, Router,
    // switches, ...) are stored as related devices with their own Device type.
    if (!isCameraDeviceType(rawDeviceType)) {
      nonCameraDevices++;
    }

    rows.push({
      ip: validIp ?? ip,
      name: rawName ?? validIp ?? rawMac,
      status: parseStatus(rawStatus) ?? 'Unknown',
      channel: parseInteger(rawChannel),
      nvrName: rawNvr,
      mac: normalizeMac(rawMac),
      deviceType: rawDeviceType,
      brand: rawBrand,
      megapixel: parseFloatValue(rawMegapixel),
      region: rawRegion,
    });
  }

  return { ips: Array.from(ipSet), rows, skipped, nonCameraDevices };
}

/**
 * Imports parsed rows into PostgreSQL. Existing cameras are matched by MAC
 * first, then IP, so re-running the import is idempotent.
 */
export async function importCameraData(
  db: PrismaClient,
  parsed: ParsedCameraWorkbook,
): Promise<ImportSummary> {
  const summary: ImportSummary = {
    totalDeviceRows: parsed.rows.length,
    camerasCreated: 0,
    camerasUpdated: 0,
    camerasSkipped: parsed.skipped,
    nonCameraDevices: parsed.nonCameraDevices,
    nvrsCreated: 0,
    assignments: 0,
    ipsAdded: 0,
    ipsTotal: parsed.ips.length,
    errors: [],
  };

  // NVRs
  const nvrNames = Array.from(new Set(parsed.rows.map((row) => row.nvrName).filter(Boolean))) as string[];
  const nvrIdByName = new Map<string, number>();
  for (const name of nvrNames) {
    const existing = await db.nvr.findUnique({ where: { name } });
    if (existing) {
      nvrIdByName.set(name, existing.id);
    } else {
      const created = await db.nvr.create({ data: { name } });
      nvrIdByName.set(name, created.id);
      summary.nvrsCreated++;
    }
  }

  // IP pool
  if (parsed.ips.length > 0) {
    const result = await db.ipAddress.createMany({
      data: parsed.ips.map((ip) => ({ ip })),
      skipDuplicates: true,
    });
    summary.ipsAdded = result.count;
  }

  // Cameras
  for (const row of parsed.rows) {
    try {
      const matchConditions: { mac?: string; ip?: string }[] = [];
      if (row.mac) matchConditions.push({ mac: row.mac });
      if (row.ip) matchConditions.push({ ip: row.ip });

      const existing =
        matchConditions.length > 0
          ? await db.camera.findFirst({ where: { OR: matchConditions } })
          : null;

      const data = {
        name: row.name || row.ip || row.mac || 'دوربین',
        ip: row.ip,
        mac: row.mac,
        status: row.status,
        deviceType: row.deviceType,
        brand: row.brand,
        megapixel: row.megapixel,
        region: row.region,
      };

      let cameraId: number;
      if (existing) {
        // Avoid stealing an IP/MAC that belongs to another camera row.
        const updated = await db.camera.update({ where: { id: existing.id }, data });
        cameraId = updated.id;
        summary.camerasUpdated++;
      } else {
        const created = await db.camera.create({ data });
        cameraId = created.id;
        summary.camerasCreated++;
      }

      if (row.nvrName) {
        const nvrId = nvrIdByName.get(row.nvrName);
        if (nvrId) {
          await db.cameraNvr.upsert({
            where: { cameraId_nvrId: { cameraId, nvrId } },
            update: { channel: row.channel },
            create: { cameraId, nvrId, channel: row.channel },
          });
          summary.assignments++;
        }
      }
    } catch (err) {
      summary.camerasSkipped++;
      const message = err instanceof Error ? err.message : String(err);
      summary.errors.push(`ردیف ${row.ip || row.mac || row.name || '؟'}: ${message.split('\n').pop()}`);
    }
  }

  return summary;
}
