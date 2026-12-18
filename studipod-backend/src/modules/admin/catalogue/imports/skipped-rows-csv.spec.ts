import type { SkippedRowView } from './admin-catalogue-imports.service';
import { attachment, csvCell, skippedCsv, skippedFileName } from './skipped-rows-csv';

const row = (n: number, values: string[], note: string): SkippedRowView => ({
  row: n,
  values,
  note,
  display: { item: values[0] ?? '', detail: '', flag: '' },
});

async function text(chunks: AsyncIterable<string>): Promise<string> {
  let out = '';
  for await (const chunk of chunks) out += chunk;
  return out;
}

async function* of(...chunks: SkippedRowView[][]): AsyncGenerator<SkippedRowView[]> {
  for (const chunk of chunks) yield await Promise.resolve(chunk);
}

describe('skipped rows CSV', () => {
  it('writes the header, every chunk in order and why each row was skipped', async () => {
    const csv = await text(
      skippedCsv(
        ['code', 'name', 'live'],
        of(
          [row(3, ['zz', 'Zed', 'yes'], 'Unknown code')],
          [],
          [row(9, ['en', 'En, "GB"', ''], 'Same as row 2')],
        ),
      ),
    );
    expect(csv).toBe(
      'row,code,name,live,why_skipped\r\n' +
        '3,zz,Zed,yes,Unknown code\r\n' +
        '9,en,"En, ""GB""",,Same as row 2\r\n',
    );
  });

  it('quotes cells like the dashboard and never prefixes them', () => {
    expect(csvCell('=SUM(A1)')).toBe('=SUM(A1)');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('names the file after the import and keeps the header safe', () => {
    expect(skippedFileName('exams-dec.CSV')).toBe('exams-dec-skipped.csv');
    expect(attachment('a"b\r\nü.csv')).toBe(
      'attachment; filename="a_b___.csv"; filename*=UTF-8\'\'a%22b%0D%0A%C3%BC.csv',
    );
  });
});
