import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from '../lib/db';
import { parseXlsxFirstSheet } from '../lib/xlsx-reader';
import { parseCameraWorkbook, importCameraData } from '../lib/camera-import';

dotenv.config();
dotenv.config({ path: path.join(process.cwd(), '.env.local') });

async function main() {
  const filePath = path.resolve(
    process.argv[2] || path.join(process.cwd(), 'scripts', 'data', 'Camera-Book2.xlsx'),
  );

  if (!fs.existsSync(filePath)) {
    console.error(`✗ فایل اکسل پیدا نشد: ${filePath}`);
    process.exit(1);
  }
  if (!process.env.DATABASE_URL) {
    console.error('✗ متغیر DATABASE_URL تنظیم نشده است.');
    process.exit(1);
  }

  console.log(`→ خواندن فایل: ${filePath}`);
  const buffer = fs.readFileSync(filePath);
  const sheet = parseXlsxFirstSheet(buffer);
  const parsed = parseCameraWorkbook(sheet);
  console.log(`→ ${parsed.rows.length} دستگاه (${parsed.rows.length - parsed.nonCameraDevices} دوربین، ${parsed.nonCameraDevices} غیردوربین) و ${parsed.ips.length} آدرس IP در فایل پیدا شد.`);

  const db = getDb();
  try {
    const summary = await importCameraData(db, parsed);
    console.log('✓ ورود اطلاعات دوربین‌ها کامل شد:');
    console.log(`  • دستگاه جدید: ${summary.camerasCreated}`);
    console.log(`  • به‌روزرسانی‌شده: ${summary.camerasUpdated}`);
    if (summary.nonCameraDevices > 0) {
      console.log(`  • دستگاه‌های غیردوربین ثبت‌شده (NVR، Router و ...): ${summary.nonCameraDevices}`);
    }
    console.log(`  • NVR جدید: ${summary.nvrsCreated}`);
    console.log(`  • اتصال دوربین به NVR: ${summary.assignments}`);
    console.log(`  • IP اضافه‌شده به استخر: ${summary.ipsAdded} (از ${summary.ipsTotal})`);
    if (summary.camerasSkipped > 0) {
      console.log(`  • ردشده: ${summary.camerasSkipped}`);
    }
    for (const error of summary.errors.slice(0, 20)) {
      console.warn(`  ! ${error}`);
    }
    if (summary.errors.length > 20) {
      console.warn(`  ! و ${summary.errors.length - 20} خطای دیگر`);
    }
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error('✗ خطا در ورود اطلاعات:', error);
  process.exit(1);
});
