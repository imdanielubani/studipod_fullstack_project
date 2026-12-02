/**
 * Small RFC 4180 CSV reader and writer for catalogue imports and exports:
 * quoted fields, doubled quotes, commas and line breaks inside quotes, CRLF
 * or LF line endings and a leading byte-order mark.
 */

export type CsvTable = {
  /** Header names, trimmed and lower-cased. */
  header: string[];
  /** Data rows, each with one value per header column (missing cells are ""). */
  rows: string[][];
};

/** Splits CSV text into rows of raw cell values. */
export function parseCsvRows(text: string): string[][] {
  const input = text.startsWith('﻿') ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && input[i + 1] === '\n') i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  // Blank lines (often at the end of a file) are not rows.
  return rows.filter((cells) => cells.some((value) => value.trim() !== ''));
}

/** Reads a CSV file's text into a header and data rows. */
export function parseCsv(text: string): CsvTable {
  const [headerRow = [], ...dataRows] = parseCsvRows(text);
  const header = headerRow.map((name) => name.trim().toLowerCase());
  const rows = dataRows.map((cells) => header.map((_, index) => cells[index] ?? ''));
  return { header, rows };
}

function escapeCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** Writes rows as CSV text with CRLF line endings, as spreadsheets expect. */
export function toCsv(header: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>>) {
  return [header, ...rows].map((cells) => cells.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}

/** Saves CSV text as a file in the browser's downloads. */
export function downloadCsv(fileName: string, csv: string): void {
  // The byte-order mark makes Excel read the file as UTF-8.
  const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
