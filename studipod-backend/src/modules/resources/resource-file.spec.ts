import {
  fakeDocxZip,
  oleFile,
  plainText,
  realDocx,
  realPdf,
  realPptx,
  zipWithoutOffice,
} from '../../../test/fixtures/resource-files';
import { attachmentDisposition } from '../../integrations/cloudflare-r2/object-storage';
import {
  cleanFileName,
  contentTypeFits,
  detectBuffer,
  downloadFileName,
  fileTypeFromName,
  matchesFileType,
} from './resource-file';

describe('resource files', () => {
  it('reads the type from the extension, whatever its case', () => {
    expect(fileTypeFromName('Notes.PDF')).toBe('pdf');
    expect(fileTypeFromName('slides.pptx ')).toBe('pptx');
    expect(fileTypeFromName('old.doc')).toBe('doc');
    expect(fileTypeFromName('photo.png')).toBeNull();
    expect(fileTypeFromName('no-extension')).toBeNull();
    expect(fileTypeFromName('virus.pdf.exe')).toBeNull();
  });

  it('accepts the browser type when it fits the extension or says nothing useful', () => {
    expect(contentTypeFits('pdf', 'application/pdf')).toBe(true);
    expect(contentTypeFits('pdf', 'application/x-pdf')).toBe(true);
    expect(contentTypeFits('docx', '')).toBe(true);
    expect(contentTypeFits('pptx', 'application/octet-stream')).toBe(true);
    expect(contentTypeFits('pdf', 'image/png')).toBe(false);
    expect(contentTypeFits('docx', 'application/pdf')).toBe(false);
  });

  it('recognises real PDF, Word and PowerPoint files from their bytes', async () => {
    expect(await detectBuffer(realPdf())).toEqual({ kind: 'pdf' });
    expect(await detectBuffer(realDocx())).toEqual({ kind: 'docx' });
    expect(await detectBuffer(realPptx())).toEqual({ kind: 'pptx' });
    expect(matchesFileType('pdf', await detectBuffer(realPdf()))).toBe(true);
    expect(matchesFileType('docx', await detectBuffer(realDocx()))).toBe(true);
    expect(matchesFileType('pptx', await detectBuffer(realPptx()))).toBe(true);
  });

  it('rejects a renamed file: the extension says one type, the bytes another', async () => {
    expect(matchesFileType('docx', await detectBuffer(realPdf()))).toBe(false);
    expect(matchesFileType('pdf', await detectBuffer(realDocx()))).toBe(false);
    expect(matchesFileType('docx', await detectBuffer(realPptx()))).toBe(false);
    expect(matchesFileType('pptx', await detectBuffer(realDocx()))).toBe(false);
    expect(matchesFileType('pdf', await detectBuffer(plainText()))).toBe(false);
  });

  it('needs the Office main part, not just any zip', async () => {
    expect(await detectBuffer(zipWithoutOffice())).toEqual({ kind: 'other' });
    expect(matchesFileType('docx', await detectBuffer(zipWithoutOffice()))).toBe(false);
    expect(await detectBuffer(fakeDocxZip())).toEqual({ kind: 'docx' });
  });

  it('tells Word and PowerPoint OLE files apart', async () => {
    const doc = await detectBuffer(oleFile('WordDocument'));
    const ppt = await detectBuffer(oleFile('PowerPoint Document'));
    const xls = await detectBuffer(oleFile('Workbook'));
    expect(doc).toEqual({ kind: 'ole', program: 'word' });
    expect(ppt).toEqual({ kind: 'ole', program: 'powerpoint' });
    expect(matchesFileType('doc', doc)).toBe(true);
    expect(matchesFileType('ppt', doc)).toBe(false);
    expect(matchesFileType('ppt', ppt)).toBe(true);
    expect(matchesFileType('doc', xls)).toBe(false);
    expect(matchesFileType('pdf', doc)).toBe(false);
  });

  it('treats tiny or broken files as other', async () => {
    expect(await detectBuffer(Buffer.from('%PDF'))).toEqual({ kind: 'other' });
    const broken = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(40)]);
    expect(await detectBuffer(broken)).toEqual({ kind: 'other' });
  });

  it('saves downloads under the title, without characters file systems refuse', () => {
    expect(downloadFileName('PLAB 1 High Yield Revision Checklist', 'pdf')).toBe(
      'PLAB 1 High Yield Revision Checklist.pdf',
    );
    expect(downloadFileName('Cardio: "Loops" / Reflexes?', 'docx')).toBe(
      'Cardio Loops Reflexes.docx',
    );
    expect(downloadFileName('...', 'pptx')).toBe('StudiPod resource.pptx');
    expect(downloadFileName('a'.repeat(300), 'pdf')).toHaveLength(104);
  });

  it('builds an attachment disposition with a plain and a UTF-8 name', () => {
    expect(attachmentDisposition('Révision cardio.pdf')).toBe(
      `attachment; filename="R_vision cardio.pdf"; filename*=UTF-8''R%C3%A9vision%20cardio.pdf`,
    );
  });

  it('keeps only the chosen file’s own name', () => {
    expect(cleanFileName('C:\\Users\\Amara\\notes.pdf', 'pdf')).toBe('notes.pdf');
    expect(cleanFileName('', 'docx')).toBe('resource.docx');
  });
});
