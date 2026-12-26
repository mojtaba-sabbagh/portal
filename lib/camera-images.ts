import { mkdir, readdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { normalizeMac } from './camera-validation';

/**
 * Camera images live in `public/cameras/` and are named after the camera MAC
 * address (`F0-00-01-08-F0-83.jpg`). Files added to `public/` at runtime are
 * not served by Next's static handler in production, so they are exposed via
 * `/api/camera-images/[filename]` (which also enforces camera auth).
 */

export const CAMERA_IMAGE_DIR = path.join(process.cwd(), 'public', 'cameras');
export const CAMERA_IMAGE_URL_PREFIX = '/api/camera-images/';
export const MAX_CAMERA_IMAGE_BYTES = 5 * 1024 * 1024;

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
};

const IMAGE_FILENAME_REGEX = /^[0-9A-F]{2}(?:-[0-9A-F]{2}){5}\.(?:jpg|jpeg|png|webp|gif)$/;

export function macFileBase(mac: string): string {
  const normalized = normalizeMac(mac) ?? mac;
  return normalized.replace(/:/g, '-').toUpperCase();
}

export function isValidImageFilename(filename: string): boolean {
  return IMAGE_FILENAME_REGEX.test(filename);
}

export function mimeForImageFilename(filename: string): string | null {
  const ext = filename.split('.').pop()?.toLowerCase() ?? '';
  return EXT_TO_MIME[ext] ?? null;
}

export function filenameFromImageUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith(CAMERA_IMAGE_URL_PREFIX)) return null;
  const filename = url.slice(CAMERA_IMAGE_URL_PREFIX.length);
  return isValidImageFilename(filename) ? filename : null;
}

async function removeExistingImagesForBase(base: string) {
  let files: string[];
  try {
    files = await readdir(CAMERA_IMAGE_DIR);
  } catch {
    return;
  }

  await Promise.all(
    files
      .filter((name) => name.startsWith(`${base}.`) && isValidImageFilename(name))
      .map((name) => unlink(path.join(CAMERA_IMAGE_DIR, name)).catch(() => undefined)),
  );
}

export type SaveImageResult = { ok: true; url: string } | { ok: false; error: string };

export async function saveCameraImage(mac: string, file: File): Promise<SaveImageResult> {
  const normalizedMac = normalizeMac(mac);
  if (!normalizedMac) {
    return { ok: false, error: 'برای آپلود تصویر، ابتدا MAC معتبر دوربین را وارد کنید.' };
  }

  const ext = MIME_TO_EXT[file.type];
  if (!ext) {
    return { ok: false, error: 'فرمت تصویر مجاز نیست (JPG، PNG، WEBP یا GIF).' };
  }
  if (file.size <= 0) {
    return { ok: false, error: 'فایل تصویر خالی است.' };
  }
  if (file.size > MAX_CAMERA_IMAGE_BYTES) {
    return { ok: false, error: 'حجم تصویر باید کمتر از ۵ مگابایت باشد.' };
  }

  const base = macFileBase(normalizedMac);
  await mkdir(CAMERA_IMAGE_DIR, { recursive: true });
  await removeExistingImagesForBase(base);

  const filename = `${base}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(CAMERA_IMAGE_DIR, filename), buffer);

  return { ok: true, url: `${CAMERA_IMAGE_URL_PREFIX}${filename}` };
}

export async function deleteCameraImage(url: string | null | undefined): Promise<void> {
  const filename = filenameFromImageUrl(url);
  if (!filename) return;
  await unlink(path.join(CAMERA_IMAGE_DIR, filename)).catch(() => undefined);
}

/** Renames the stored image when the camera MAC changes. Returns the new URL. */
export async function renameCameraImage(url: string | null | undefined, newMac: string): Promise<string | null> {
  const filename = filenameFromImageUrl(url);
  if (!filename || !url) return url ?? null;

  const normalized = normalizeMac(newMac);
  if (!normalized) return url;

  const ext = filename.split('.').pop()!.toLowerCase();
  const newFilename = `${macFileBase(normalized)}.${ext}`;
  if (newFilename === filename) return url;

  const oldPath = path.join(CAMERA_IMAGE_DIR, filename);
  const newPath = path.join(CAMERA_IMAGE_DIR, newFilename);

  try {
    await rename(oldPath, newPath);
  } catch {
    // Source file was removed manually; keep the old URL untouched.
    return url;
  }

  return `${CAMERA_IMAGE_URL_PREFIX}${newFilename}`;
}

export async function readCameraImage(filename: string): Promise<{ buffer: Buffer; mime: string } | null> {
  if (!isValidImageFilename(filename)) return null;
  const mime = mimeForImageFilename(filename);
  if (!mime) return null;

  const filePath = path.join(CAMERA_IMAGE_DIR, filename);
  try {
    const info = await stat(filePath);
    if (!info.isFile()) return null;
    return { buffer: await readFile(filePath), mime };
  } catch {
    return null;
  }
}
