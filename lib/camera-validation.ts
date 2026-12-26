import type { CameraStatus } from './camera-types';
import { CAMERA_DEVICE_TYPE, CAMERA_STATUSES } from './camera-types';

export type CameraNvrPayload = {
  nvrId: number;
  channel: number | null;
};

export type CameraPayload = {
  name: string;
  ip: string | null;
  mac: string | null;
  status: CameraStatus;
  deviceType: string | null;
  brand: string | null;
  megapixel: number | null;
  region: string | null;
  notes: string | null;
  nvrs: CameraNvrPayload[];
  removeImage: boolean;
};

export type ValidationResult =
  | { ok: true; data: CameraPayload }
  | { ok: false; errors: string[] };

export function emptyToNull(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text === '' ? null : text;
}

export function isValidIPv4(value: string): boolean {
  const parts = value.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) >= 0 && Number(part) <= 255);
}

/** Accepts AA:BB:CC:DD:EE:FF, AA-BB-... or 12 bare hex digits. */
export function normalizeMac(raw: unknown): string | null {
  const text = emptyToNull(raw);
  if (!text) return null;

  const hex = text.replace(/[^0-9a-fA-F]/g, '').toUpperCase();
  if (hex.length !== 12) return null;

  return hex.match(/.{2}/g)!.join(':');
}

function parseMegapixel(raw: unknown): number | null | 'invalid' {
  const text = emptyToNull(raw);
  if (text === null) return null;
  const normalized = text.replace(/[٫,]/g, '.').replace(/[^\d.]/g, '');
  if (normalized === '' || Number.isNaN(Number(normalized))) return 'invalid';
  const value = Number(normalized);
  if (value < 0 || value > 1000) return 'invalid';
  return value;
}

export function validateCameraPayload(input: unknown): ValidationResult {
  const errors: string[] = [];
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const name = emptyToNull(source.name);
  if (!name) errors.push('نام دستگاه الزامی است.');
  else if (name.length > 255) errors.push('نام دستگاه حداکثر ۲۵۵ کاراکتر است.');

  const ip = emptyToNull(source.ip);
  if (ip && !isValidIPv4(ip)) errors.push('آدرس IP معتبر نیست (مثال: 192.168.30.10).');

  const rawMac = emptyToNull(source.mac);
  const mac = normalizeMac(rawMac);
  if (rawMac && !mac) errors.push('آدرس MAC معتبر نیست (مثال: F0:00:01:08:F0:83).');

  const status = String(source.status ?? 'On') as CameraStatus;
  if (!CAMERA_STATUSES.includes(status)) errors.push('وضعیت انتخابی معتبر نیست.');

  // Any device type can be registered (Camera, NVR, Router, ...); default is Camera.
  const deviceType = emptyToNull(source.deviceType) ?? CAMERA_DEVICE_TYPE;
  if (deviceType.length > 120) errors.push('نوع دستگاه حداکثر ۱۲۰ کاراکتر است.');

  const brand = emptyToNull(source.brand);
  if (brand && brand.length > 120) errors.push('برند حداکثر ۱۲۰ کاراکتر است.');

  const region = emptyToNull(source.region);
  if (region && region.length > 120) errors.push('منطقه حداکثر ۱۲۰ کاراکتر است.');

  const notes = emptyToNull(source.notes);
  if (notes && notes.length > 5000) errors.push('توضیحات حداکثر ۵۰۰۰ کاراکتر است.');

  const megapixel = parseMegapixel(source.megapixel);
  if (megapixel === 'invalid') errors.push('مقدار مگاپیکسل باید عددی بین ۰ تا ۱۰۰۰ باشد.');

  const rawNvrs = Array.isArray(source.nvrs) ? source.nvrs : [];
  const seen = new Set<number>();
  const nvrs: CameraNvrPayload[] = [];
  for (const item of rawNvrs) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const nvrId = Number(record.nvrId);
    if (!Number.isInteger(nvrId) || nvrId <= 0 || seen.has(nvrId)) continue;
    seen.add(nvrId);

    const rawChannel = emptyToNull(record.channel);
    let channel: number | null = null;
    if (rawChannel !== null) {
      const parsed = Number(rawChannel);
      if (!Number.isInteger(parsed) || parsed < 0 || parsed > 1024) {
        errors.push('شماره کانال باید عدد صحیح بین ۰ تا ۱۰۲۴ باشد.');
        continue;
      }
      channel = parsed;
    }
    nvrs.push({ nvrId, channel });
  }

  if (errors.length > 0) return { ok: false, errors };

  return {
    ok: true,
    data: {
      name: name!,
      ip,
      mac,
      status,
      deviceType,
      brand,
      megapixel: megapixel as number | null,
      region,
      notes,
      nvrs,
      removeImage: source.removeImage === true || source.removeImage === 'true',
    },
  };
}
