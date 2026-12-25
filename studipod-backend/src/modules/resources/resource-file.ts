import { inflateRawSync } from 'node:zlib';
import {
  FILE_TYPE_CONTENT_TYPES,
  RESOURCE_FILE_TYPES,
  type ResourceFileTypeName,
} from './resources.constants';

// What a resource file really is, read from its bytes rather than its name or stated type:
// a PDF, a legacy Word or PowerPoint file (OLE compound file), or a Word or PowerPoint
// OOXML file (a zip whose [Content_Types].xml names the main part). Reads only a few small
// ranges, so a 50 MB file in storage is never downloaded whole.

/** Reads bytes `start` to `end` (inclusive) of the file; fewer at its end. */
export type ReadRange = (start: number, end: number) => Promise<Buffer>;

/** What the bytes say. `ole` files name the program in their directory, when it is found. */
export type DetectedFile =
  | { readonly kind: 'pdf' }
  | { readonly kind: 'ole'; readonly program: 'word' | 'powerpoint' | 'other' | null }
  | { readonly kind: 'docx' }
  | { readonly kind: 'pptx' }
  | { readonly kind: 'other' };

/** Other content types browsers send for each type (alongside the main one). */
const OTHER_CONTENT_TYPES: Readonly<Record<ResourceFileTypeName, readonly string[]>> = {
  pdf: ['application/x-pdf'],
  doc: [],
  docx: [],
  ppt: ['application/mspowerpoint'],
  pptx: [],
};
/** Some phones and older browsers send no type, or this one, for any document. */
const GENERIC_CONTENT_TYPES: ReadonlySet<string> = new Set(['', 'application/octet-stream']);

const PDF_MAGIC = Buffer.from('%PDF-', 'ascii');
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
const ZIP_LOCAL = 0x04034b50;
const ZIP_CENTRAL = 0x02014b50;
const ZIP_END = 0x06054b50;
/** The PDF header may follow a little junk; readers look this far. */
const PDF_HEADER_WINDOW = 1024;
/** The end of central directory record (22 bytes) plus the longest zip comment. */
const ZIP_END_WINDOW = 22 + 0xffff;
const MAX_CENTRAL_DIRECTORY = 2 * 1024 * 1024;
const MAX_CONTENT_TYPES_BYTES = 512 * 1024;
const CONTENT_TYPES_NAME = '[Content_Types].xml';
const WORD_MAIN =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const POWERPOINT_MAIN =
  'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml';

/** The type named by the file's extension, or null for anything else. */
export function fileTypeFromName(fileName: string): ResourceFileTypeName | null {
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName.trim());
  const extension = match?.[1]?.toLowerCase() ?? '';
  return (RESOURCE_FILE_TYPES as readonly string[]).includes(extension)
    ? (extension as ResourceFileTypeName)
    : null;
}

/** True when the browser's stated content type fits the type (or says nothing useful). */
export function contentTypeFits(type: ResourceFileTypeName, contentType: string): boolean {
  const stated = contentType.split(';')[0]?.trim().toLowerCase() ?? '';
  return (
    GENERIC_CONTENT_TYPES.has(stated) ||
    stated === FILE_TYPE_CONTENT_TYPES[type] ||
    OTHER_CONTENT_TYPES[type].includes(stated)
  );
}

/** True when the bytes are the type the name says (a renamed file is not). */
export function matchesFileType(type: ResourceFileTypeName, detected: DetectedFile): boolean {
  switch (type) {
    case 'pdf':
      return detected.kind === 'pdf';
    case 'docx':
      return detected.kind === 'docx';
    case 'pptx':
      return detected.kind === 'pptx';
    case 'doc':
      return detected.kind === 'ole' && (detected.program === 'word' || detected.program === null);
    case 'ppt':
      return (
        detected.kind === 'ole' && (detected.program === 'powerpoint' || detected.program === null)
      );
  }
}

/** Reads what a file is. Never throws for odd contents: anything unreadable is `other`. */
export async function detectFile(sizeBytes: number, read: ReadRange): Promise<DetectedFile> {
  if (sizeBytes < 8) return { kind: 'other' };
  try {
    const head = await read(0, Math.min(sizeBytes, PDF_HEADER_WINDOW) - 1);
    if (head.subarray(0, OLE_MAGIC.length).equals(OLE_MAGIC)) {
      return { kind: 'ole', program: await oleProgram(head, sizeBytes, read) };
    }
    if (head.readUInt32LE(0) === ZIP_LOCAL) return await zipKind(sizeBytes, read);
    if (head.indexOf(PDF_MAGIC) !== -1) return { kind: 'pdf' };
    return { kind: 'other' };
  } catch {
    return { kind: 'other' };
  }
}

/** The same for a file held in memory (the seed and tests). */
export function detectBuffer(body: Buffer): Promise<DetectedFile> {
  return detectFile(body.length, (start, end) =>
    Promise.resolve(Buffer.from(body.subarray(start, end + 1))),
  );
}

const OLE_NAMES: readonly {
  readonly name: string;
  readonly program: 'word' | 'powerpoint' | 'other';
}[] = [
  { name: 'WordDocument', program: 'word' },
  { name: 'PowerPoint Document', program: 'powerpoint' },
  { name: 'Workbook', program: 'other' },
  { name: 'Book', program: 'other' },
];

/**
 * The program an OLE compound file belongs to, from the stream names in its first directory
 * sector (Word keeps "WordDocument", PowerPoint "PowerPoint Document"). Null when that
 * sector names none of them.
 */
async function oleProgram(
  head: Buffer,
  sizeBytes: number,
  read: ReadRange,
): Promise<'word' | 'powerpoint' | 'other' | null> {
  if (head.length < 0x34) return null;
  const sectorShift = head.readUInt16LE(0x1e);
  if (sectorShift !== 9 && sectorShift !== 12) return null;
  const sectorSize = 1 << sectorShift;
  const firstDirectory = head.readUInt32LE(0x30);
  const start = (firstDirectory + 1) * sectorSize;
  if (start + 128 > sizeBytes) return null;
  const sector = await read(start, Math.min(sizeBytes, start + sectorSize) - 1);
  for (let offset = 0; offset + 128 <= sector.length; offset += 128) {
    const nameBytes = Math.min(sector.readUInt16LE(offset + 64), 64);
    if (nameBytes < 2) continue;
    const name = sector.subarray(offset, offset + nameBytes - 2).toString('utf16le');
    const known = OLE_NAMES.find((entry) => entry.name === name);
    if (known) return known.program;
  }
  return null;
}

interface ZipEntry {
  readonly method: number;
  readonly compressedSize: number;
  readonly localHeaderOffset: number;
}

/** A Word or PowerPoint OOXML file, from the main part its [Content_Types].xml names. */
async function zipKind(sizeBytes: number, read: ReadRange): Promise<DetectedFile> {
  const entry = await findZipEntry(sizeBytes, read, CONTENT_TYPES_NAME);
  if (!entry || entry.compressedSize > MAX_CONTENT_TYPES_BYTES) return { kind: 'other' };
  const local = await read(entry.localHeaderOffset, entry.localHeaderOffset + 29);
  if (local.length < 30 || local.readUInt32LE(0) !== ZIP_LOCAL) return { kind: 'other' };
  const dataStart = entry.localHeaderOffset + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
  if (entry.compressedSize === 0 || dataStart + entry.compressedSize > sizeBytes) {
    return { kind: 'other' };
  }
  const data = await read(dataStart, dataStart + entry.compressedSize - 1);
  let xml: string;
  if (entry.method === 0) xml = data.toString('utf8');
  else if (entry.method === 8) {
    xml = inflateRawSync(data, { maxOutputLength: 4 * MAX_CONTENT_TYPES_BYTES }).toString('utf8');
  } else return { kind: 'other' };
  if (xml.includes(`"${WORD_MAIN}"`)) return { kind: 'docx' };
  if (xml.includes(`"${POWERPOINT_MAIN}"`)) return { kind: 'pptx' };
  return { kind: 'other' };
}

/** Finds a file in a zip's central directory (read from the end of the file). */
async function findZipEntry(
  sizeBytes: number,
  read: ReadRange,
  name: string,
): Promise<ZipEntry | null> {
  const tailStart = Math.max(0, sizeBytes - ZIP_END_WINDOW);
  const tail = await read(tailStart, sizeBytes - 1);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === ZIP_END) {
      end = i;
      break;
    }
  }
  if (end === -1) return null;
  const directorySize = tail.readUInt32LE(end + 12);
  const directoryOffset = tail.readUInt32LE(end + 16);
  if (
    directorySize === 0 ||
    directorySize > MAX_CENTRAL_DIRECTORY ||
    directoryOffset + directorySize > sizeBytes
  ) {
    return null;
  }
  const directory = await read(directoryOffset, directoryOffset + directorySize - 1);
  let offset = 0;
  while (offset + 46 <= directory.length && directory.readUInt32LE(offset) === ZIP_CENTRAL) {
    const nameLength = directory.readUInt16LE(offset + 28);
    const extraLength = directory.readUInt16LE(offset + 30);
    const commentLength = directory.readUInt16LE(offset + 32);
    const entryName = directory.subarray(offset + 46, offset + 46 + nameLength).toString('utf8');
    if (entryName === name) {
      return {
        method: directory.readUInt16LE(offset + 10),
        compressedSize: directory.readUInt32LE(offset + 20),
        localHeaderOffset: directory.readUInt32LE(offset + 42),
      };
    }
    offset += 46 + nameLength + extraLength + commentLength;
  }
  return null;
}

// Control characters are what file systems refuse, so the pattern names them on purpose.
// eslint-disable-next-line no-control-regex
const UNSAFE_NAME = /[\\/:*?"<>|\u0000-\u001f\u007f]+/g;
const NAME_MAX = 100;

/**
 * The name a downloaded file is saved under: the title without characters file systems
 * refuse, then the extension of its type ("Sepsis notes.pdf").
 */
export function downloadFileName(title: string, type: ResourceFileTypeName): string {
  const base =
    title.replace(UNSAFE_NAME, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').trim() ||
    'StudiPod resource';
  return `${base.slice(0, NAME_MAX).trim()}.${type}`;
}

/** A chosen file's name, kept for administrators: no path, no control characters. */
export function cleanFileName(fileName: string, type: ResourceFileTypeName): string {
  const base = fileName.split(/[\\/]/).pop() ?? '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f]+/g, '').trim();
  return (cleaned || `resource.${type}`).slice(0, 255);
}
