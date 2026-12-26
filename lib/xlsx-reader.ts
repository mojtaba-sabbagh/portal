import zlib from 'node:zlib';

/**
 * Tiny dependency-free reader for simple .xlsx workbooks.
 *
 * An .xlsx file is a ZIP archive of XML parts. We only need the cell values of
 * the first worksheet, so this reads the ZIP central directory, inflates the
 * shared-strings and worksheet parts, and parses `<row>` / `<c>` elements.
 * It intentionally supports only what a flat data sheet uses: shared strings,
 * inline strings, plain strings, numbers and booleans.
 */

type ZipEntry = {
  name: string;
  method: number;
  compressedSize: number;
  localHeaderOffset: number;
};

export type SheetRow = string[];

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;

function readZipEntries(buffer: Buffer): Map<string, ZipEntry> {
  const entries = new Map<string, ZipEntry>();

  // The End Of Central Directory record sits at the end, followed by an
  // optional comment of up to 64 KiB.
  const minOffset = Math.max(0, buffer.length - 65557);
  let eocd = -1;
  for (let i = buffer.length - 22; i >= minOffset; i--) {
    if (buffer.readUInt32LE(i) === EOCD_SIGNATURE) {
      eocd = i;
      break;
    }
  }
  if (eocd === -1) {
    throw new Error('فایل اکسل معتبر نیست (ساختار ZIP پیدا نشد)');
  }

  const totalEntries = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);

  for (let i = 0; i < totalEntries; i++) {
    if (offset + 46 > buffer.length || buffer.readUInt32LE(offset) !== CENTRAL_SIGNATURE) {
      break;
    }

    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    entries.set(name, { name, method, compressedSize, localHeaderOffset });
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

function readZipEntry(buffer: Buffer, entry: ZipEntry): Buffer {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length || buffer.readUInt32LE(offset) !== LOCAL_SIGNATURE) {
    throw new Error(`بخش ${entry.name} در فایل اکسل خراب است`);
  }

  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const dataStart = offset + 30 + nameLength + extraLength;
  const compressed = buffer.subarray(dataStart, dataStart + entry.compressedSize);

  if (entry.method === 0) {
    return Buffer.from(compressed);
  }
  if (entry.method === 8) {
    return zlib.inflateRawSync(compressed);
  }

  throw new Error(`روش فشرده‌سازی پشتیبانی نمی‌شود (${entry.method})`);
}

function decodeXml(value: string): string {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (match, entity: string) => {
    switch (entity) {
      case 'amp':
        return '&';
      case 'lt':
        return '<';
      case 'gt':
        return '>';
      case 'quot':
        return '"';
      case 'apos':
        return "'";
      default:
        if (entity.startsWith('#x') || entity.startsWith('#X')) {
          return String.fromCodePoint(parseInt(entity.slice(2), 16));
        }
        if (entity.startsWith('#')) {
          return String.fromCodePoint(parseInt(entity.slice(1), 10));
        }
        return match;
    }
  });
}

function parseSharedStrings(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;

  while ((siMatch = siRegex.exec(xml))) {
    const inner = siMatch[1];
    let text = '';
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner))) {
      text += decodeXml(tMatch[1]);
    }
    strings.push(text);
  }

  return strings;
}

function columnIndexFromRef(ref: string): number {
  const letters = ref.replace(/[^A-Z]/gi, '').toUpperCase();
  let index = 0;
  for (const char of letters) {
    index = index * 26 + (char.charCodeAt(0) - 64);
  }
  return index - 1;
}

function parseWorksheet(xml: string, sharedStrings: string[]): SheetRow[] {
  const rows: SheetRow[] = [];
  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(xml))) {
    const rowXml = rowMatch[1];
    const row: SheetRow = [];
    const cellRegex = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cellMatch: RegExpExecArray | null;
    let fallbackColumn = 0;

    while ((cellMatch = cellRegex.exec(rowXml))) {
      const attrs = cellMatch[1] || '';
      const inner = cellMatch[2] || '';
      const refMatch = /\br="([A-Z]+)\d+"/i.exec(attrs);
      const column = refMatch ? columnIndexFromRef(refMatch[1]) : fallbackColumn;
      fallbackColumn = column + 1;

      const typeMatch = /\bt="([^"]+)"/.exec(attrs);
      const type = typeMatch ? typeMatch[1] : 'n';

      let value = '';
      if (type === 'inlineStr') {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(inner))) {
          value += decodeXml(tMatch[1]);
        }
      } else {
        const vMatch = /<v\b[^>]*>([\s\S]*?)<\/v>/.exec(inner);
        const raw = vMatch ? decodeXml(vMatch[1]) : '';
        if (type === 's') {
          value = sharedStrings[Number.parseInt(raw, 10)] ?? '';
        } else if (type === 'b') {
          value = raw === '1' ? 'TRUE' : 'FALSE';
        } else {
          value = raw;
        }
      }

      while (row.length <= column) row.push('');
      row[column] = value.trim();
    }

    if (row.some((cell) => cell !== '')) {
      rows.push(row);
    }
  }

  return rows;
}

/**
 * Returns the rows of the first worksheet. The first row is the header row.
 */
export function parseXlsxFirstSheet(buffer: Buffer): SheetRow[] {
  const entries = readZipEntries(buffer);

  const sharedStringsEntry = entries.get('xl/sharedStrings.xml');
  const sharedStrings = sharedStringsEntry
    ? parseSharedStrings(readZipEntry(buffer, sharedStringsEntry).toString('utf8'))
    : [];

  const worksheetNames = Array.from(entries.keys())
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const aNum = Number.parseInt(a.match(/sheet(\d+)\.xml$/i)?.[1] ?? '0', 10);
      const bNum = Number.parseInt(b.match(/sheet(\d+)\.xml$/i)?.[1] ?? '0', 10);
      return aNum - bNum;
    });

  if (worksheetNames.length === 0) {
    throw new Error('در فایل اکسل هیچ برگه‌ای پیدا نشد');
  }

  const worksheetEntry = entries.get(worksheetNames[0])!;
  const worksheetXml = readZipEntry(buffer, worksheetEntry).toString('utf8');
  return parseWorksheet(worksheetXml, sharedStrings);
}
