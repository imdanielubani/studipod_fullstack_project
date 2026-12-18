import { ApiException } from '../../../../../common/exceptions/api.exception';
import { IMPORT_LIMITS } from '../catalogue-import-rules';
import { ImportBodyPipe } from './import-body.pipe';

const about = 'About this exam. '.repeat(24);
const examRow = (i: number) => ({
  row: i + 2,
  values: [
    `Exam ${i}`,
    'GB',
    'Health',
    'Royal College',
    'A summary.',
    about,
    'A; B',
    'Mar; Sep',
    'yes',
  ],
});
const body = (rows: unknown[]) => ({ list: 'exams', fileName: 'exams.csv', rows });

async function validate(value: unknown): Promise<{ details?: { field: string; issue: string }[] }> {
  try {
    await new ImportBodyPipe().transform(value);
    return {};
  } catch (error: unknown) {
    if (!(error instanceof ApiException)) throw error;
    return { details: [...error.details] };
  }
}

describe('ImportBodyPipe', () => {
  it('accepts 50,000 rows quickly and refuses 50,001', async () => {
    const rows = Array.from({ length: IMPORT_LIMITS.rows }, (_, i) => examRow(i));
    const started = performance.now();
    expect(await validate(body(rows))).toEqual({});
    // The global pipe took about 3.5 s here (2.5 s copying rows, 1 s nested validation).
    expect(performance.now() - started).toBeLessThan(5_000); // Copying every row took 3.4 s alone; this takes well under 1 s on an idle machine.

    const refused = await validate(body([...rows, examRow(IMPORT_LIMITS.rows)]));
    expect(refused.details).toEqual([{ field: 'rows', issue: 'arrayMaxSize' }]);
  }, 30_000);

  it('names the first malformed row', async () => {
    const refused = await validate(body([examRow(0), { row: 3, values: ['a'], extra: true }]));
    expect(refused.details).toEqual([{ field: 'rows', issue: 'importRows' }]);
    expect(await validate(body([]))).toEqual({
      details: [{ field: 'rows', issue: 'arrayMinSize' }],
    });
    expect(await validate({ ...body([examRow(0)]), list: 'regions', extra: 1 })).toEqual({
      details: [
        { field: 'extra', issue: 'whitelistValidation' },
        { field: 'list', issue: 'isIn' },
      ],
    });
    expect((await validate(null)).details?.map((d) => d.field)).toEqual([
      'list',
      'fileName',
      'rows',
    ]);
  });
});

it('trims the file name and keeps the rows as sent', async () => {
  const rows = [examRow(0)];
  const parsed = await new ImportBodyPipe().transform({ ...body(rows), fileName: ' a.csv ' });
  expect(parsed).toMatchObject({ list: 'exams', fileName: 'a.csv' });
  expect(parsed.rows).toBe(rows);
});
