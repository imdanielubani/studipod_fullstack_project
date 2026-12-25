import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Files for Resource library tests: the committed seed documents (a real PDF, DOCX and
// PPTX) and small hand-made ones (OLE .doc/.ppt headers, a zip that isn't Office, text).

const SEED_DIR = join(__dirname, '..', '..', 'prisma', 'seed-assets', 'resources');

export const seedFile = (name: string): Buffer => readFileSync(join(SEED_DIR, name));

export const realPdf = (): Buffer => seedFile('sqe1-contract-law-essentials.pdf');
export const realDocx = (): Buffer => seedFile('sepsis-recognition-and-first-hour-management.docx');
export const realPptx = (): Buffer => seedFile('common-ecg-patterns-revision-slides.pptx');

/** A stored (uncompressed) zip holding the given files. CRCs are left at zero. */
export function storedZip(files: Readonly<Record<string, string>>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.from(text, 'utf8');
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, data);
    centrals.push(central, nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(centrals.length / 2, 8);
  end.writeUInt16LE(centrals.length / 2, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/**
 * An OLE compound file header with one directory sector naming the stream, the way Word
 * ("WordDocument") and PowerPoint ("PowerPoint Document") files do.
 */
export function oleFile(streamName: string): Buffer {
  const sector = 512;
  const file = Buffer.alloc(sector * 3);
  Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(file, 0);
  file.writeUInt16LE(9, 0x1e);
  file.writeUInt32LE(1, 0x30);
  const directory = (1 + 1) * sector;
  const root = Buffer.from('Root Entry\u0000', 'utf16le');
  root.copy(file, directory);
  file.writeUInt16LE(root.length, directory + 64);
  const stream = Buffer.from(`${streamName}\u0000`, 'utf16le');
  stream.copy(file, directory + 128);
  file.writeUInt16LE(stream.length, directory + 128 + 64);
  return file;
}

const CONTENT_TYPES = (main: string): string =>
  `<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/main.xml" ContentType="${main}"/></Types>`;

export const zipWithoutOffice = (): Buffer =>
  storedZip({ '[Content_Types].xml': CONTENT_TYPES('application/xml'), 'notes.txt': 'Hello' });
export const fakeDocxZip = (): Buffer =>
  storedZip({
    '[Content_Types].xml': CONTENT_TYPES(
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml',
    ),
  });
export const plainText = (): Buffer =>
  Buffer.from('These are not the notes you are looking for.\n');
