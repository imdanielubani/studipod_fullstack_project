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

/** Where a parse has got to, so a large file can be read a slice at a time. */
type CsvCursor = {
  input: string;
  index: number;
  rows: string[][];
  row: string[];
  cell: string;
  inQuotes: boolean;
};

/** The characters that end an unquoted run of text. */
const SPECIAL = /[",\r\n]/g;

function startCsv(text: string): CsvCursor {
  const input = text.startsWith('\uFEFF') ? text.slice(1) : text;
  return { input, index: 0, rows: [], row: [], cell: '', inQuotes: false };
}

/**
 * Reads rows until at least `chars` more characters are read (at the end of a row) or the
 * text ends. Jumps between quotes, commas and line breaks rather than walking each
 * character, so 25 MB reads in under a second. Returns true at the end.
 */
function readCsv(cursor: CsvCursor, chars: number): boolean {
  const { input } = cursor;
  const stop = cursor.index + chars;
  while (cursor.index < input.length) {
    if (cursor.inQuotes) {
      const quote = input.indexOf('"', cursor.index);
      if (quote === -1) {
        cursor.cell += input.slice(cursor.index);
        cursor.index = input.length;
      } else if (input[quote + 1] === '"') {
        cursor.cell += input.slice(cursor.index, quote + 1);
        cursor.index = quote + 2;
      } else {
        cursor.cell += input.slice(cursor.index, quote);
        cursor.inQuotes = false;
        cursor.index = quote + 1;
      }
      continue;
    }
    SPECIAL.lastIndex = cursor.index;
    const match = SPECIAL.exec(input);
    const at = match ? match.index : input.length;
    cursor.cell += input.slice(cursor.index, at);
    cursor.index = at + 1;
    const char = match?.[0];
    if (char === '"') {
      cursor.inQuotes = true;
    } else if (char === ',') {
      cursor.row.push(cursor.cell);
      cursor.cell = '';
    } else if (char !== undefined) {
      if (char === '\r' && input[cursor.index] === '\n') cursor.index += 1;
      cursor.row.push(cursor.cell);
      cursor.rows.push(cursor.row);
      cursor.row = [];
      cursor.cell = '';
      if (cursor.index >= stop) return cursor.index >= input.length && finishCsv(cursor);
    }
  }
  return finishCsv(cursor);
}

/** Keeps a last row without a line break. Always true. */
function finishCsv(cursor: CsvCursor): true {
  if (cursor.cell !== '' || cursor.row.length > 0) {
    cursor.row.push(cursor.cell);
    cursor.rows.push(cursor.row);
    cursor.row = [];
    cursor.cell = '';
  }
  return true;
}

// Blank lines (often at the end of a file) are not rows.
const withoutBlankLines = (rows: string[][]) =>
  rows.filter((cells) => cells.some((value) => value.trim() !== ''));

/** Splits CSV text into rows of raw cell values. */
export function parseCsvRows(text: string): string[][] {
  const cursor = startCsv(text);
  readCsv(cursor, Number.POSITIVE_INFINITY);
  return withoutBlankLines(cursor.rows);
}

function toTable([headerRow = [], ...dataRows]: string[][]): CsvTable {
  const header = headerRow.map((name) => name.trim().toLowerCase());
  const rows = dataRows.map((cells) => header.map((_, index) => cells[index] ?? ''));
  return { header, rows };
}

/** Reads a CSV file's text into a header and data rows. */
export function parseCsv(text: string): CsvTable {
  return toTable(parseCsvRows(text));
}

/**
 * Characters read between pauses. Measured on 50,000 rows (22 MB): 0.7 s in all, no slice
 * over 60 ms; reading it in one go froze the page for 3.4 s.
 */
export const CSV_SLICE_CHARS = 1_000_000;

/** Lets the browser paint and handle input before the next slice of work. */
export const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

/**
 * parseCsv for large files: reads a slice at a time and lets the page respond in between.
 * Resolves to null when `isCancelled` says the file is no longer wanted.
 */
export async function parseCsvInSlices(
  text: string,
  {
    isCancelled = () => false,
    onProgress,
    sliceChars = CSV_SLICE_CHARS,
  }: {
    isCancelled?: () => boolean;
    /** From 0 to 1. */
    onProgress?: (share: number) => void;
    sliceChars?: number;
  } = {},
): Promise<CsvTable | null> {
  const cursor = startCsv(text);
  while (!readCsv(cursor, sliceChars)) {
    onProgress?.(cursor.index / cursor.input.length);
    await nextTask();
    if (isCancelled()) return null;
  }
  return toTable(withoutBlankLines(cursor.rows));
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
