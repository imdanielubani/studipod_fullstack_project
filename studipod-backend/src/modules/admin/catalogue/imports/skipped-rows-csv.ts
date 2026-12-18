import type { SkippedRowView } from './admin-catalogue-imports.service';

/**
 * The skipped rows file the dashboard downloads: `row`, the template columns, then
 * `why_skipped`, with CRLF line endings. Cells are quoted the way the dashboard quotes
 * them, and nothing is prefixed, so the fixed file can be imported again as it is.
 */
export function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

const line = (cells: readonly string[]): string => `${cells.map(csvCell).join(',')}\r\n`;

export function skippedCsvHeader(columns: readonly string[]): string {
  return line(['row', ...columns, 'why_skipped']);
}

export function skippedCsvRows(rows: readonly SkippedRowView[]): string {
  return rows.map((r) => line([String(r.row), ...r.values, r.note])).join('');
}

/** "exams-nigeria-dec.csv" → "exams-nigeria-dec-skipped.csv". */
export function skippedFileName(fileName: string): string {
  return `${fileName.replace(/\.csv$/i, '')}-skipped.csv`;
}

/** The header, then each chunk of rows as it is read: the file is never held whole. */
export async function* skippedCsv(
  columns: readonly string[],
  chunks: AsyncIterable<SkippedRowView[]>,
): AsyncGenerator<string> {
  yield skippedCsvHeader(columns);
  for await (const rows of chunks) {
    if (rows.length > 0) yield skippedCsvRows(rows);
  }
}

/**
 * Content-Disposition for a name typed by whoever imported the file: an ASCII fallback
 * plus the UTF-8 name (RFC 6266), so quotes or line breaks can't break the header.
 */
export function attachment(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\]/g, '_');
  const utf8 = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${utf8}`;
}
