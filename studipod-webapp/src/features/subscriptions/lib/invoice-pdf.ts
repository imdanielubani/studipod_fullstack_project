/**
 * A one-page PDF of an invoice, made in the browser (Download PDF). Plain Helvetica text lines;
 * nothing is sent anywhere.
 */

export type PdfLine = { text: string; size?: number; isBold?: boolean; gapBefore?: number };

const PAGE = { width: 595, height: 842, margin: 56 } as const;

/** Windows-1252 codes for the few characters outside Latin-1 that invoices use. */
const WIN_ANSI: Record<string, number> = { '•': 0x95, '–': 0x96, '’': 0x92, '‘': 0x91, '€': 0x80 };

function encode(text: string): number[] {
  return Array.from(text, (char) => {
    const code = char.charCodeAt(0);
    if (WIN_ANSI[char] !== undefined) return WIN_ANSI[char]!;
    return code < 256 ? code : 0x3f;
  });
}

function escapeText(bytes: number[]): number[] {
  return bytes.flatMap((byte) =>
    byte === 0x28 || byte === 0x29 || byte === 0x5c ? [0x5c, byte] : [byte],
  );
}

const ascii = (text: string) => Array.from(text, (char) => char.charCodeAt(0));

/** Builds the PDF bytes: a page, two fonts and one content stream. */
export function invoicePdf(lines: readonly PdfLine[]): Uint8Array {
  const content: number[] = [];
  let y = PAGE.height - PAGE.margin;
  for (const line of lines) {
    const size = line.size ?? 11;
    y -= (line.gapBefore ?? 0) + size * 1.5;
    content.push(
      ...ascii(`BT /${line.isBold ? 'F2' : 'F1'} ${size} Tf ${PAGE.margin} ${y.toFixed(1)} Td (`),
      ...escapeText(encode(line.text)),
      ...ascii(') Tj ET\n'),
    );
  }

  const objects: number[][] = [
    ascii('<< /Type /Catalog /Pages 2 0 R >>'),
    ascii('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    ascii(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] ` +
        '/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
    ),
    ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'),
    ascii('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'),
    [...ascii(`<< /Length ${content.length} >>\nstream\n`), ...content, ...ascii('\nendstream')],
  ];

  const bytes: number[] = ascii('%PDF-1.4\n');
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(bytes.length);
    bytes.push(...ascii(`${index + 1} 0 obj\n`), ...body, ...ascii('\nendobj\n'));
  });
  const xref = bytes.length;
  bytes.push(
    ...ascii(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`),
    ...offsets.flatMap((offset) => ascii(`${String(offset).padStart(10, '0')} 00000 n \n`)),
    ...ascii(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`),
  );
  return new Uint8Array(bytes);
}

/** Saves the PDF to the person's downloads under `fileName`. */
export function downloadPdf(fileName: string, lines: readonly PdfLine[]): void {
  const bytes = invoicePdf(lines);
  const url = URL.createObjectURL(
    new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
