import {
  checkRows,
  IMPORT_LIMITS,
  importRowsProblem,
  megabytes,
  type ImportCatalogue,
} from './catalogue-import-rules';
import { monthsText, readCovers, readMonths } from './exam-import-fields';

const catalogue: ImportCatalogue = {
  exams: [
    {
      id: 'gb-final-frca',
      name: 'Final FRCA',
      countryCode: 'GB',
      live: true,
      groupId: 'health',
      organisation: 'Royal College of Anaesthetists',
      summary: 'The final anaesthesia exam.',
      about: '',
      covers: ['Clinical anaesthesia'],
      usualMonths: [3, 9],
    },
  ],
  countryCodes: new Set(['GB', 'NG']),
  professions: [],
  groups: [
    { id: 'health', name: 'Health' },
    { id: 'law', name: 'Law' },
  ],
  languages: [],
};

const row = (...values: string[]) => ({ row: 2, values });

describe('exam import rows', () => {
  it('reads every column of a new exam', () => {
    const [checked] = checkRows(
      'exams',
      [
        row(
          'MRCEM Primary',
          'gb',
          'health',
          'Royal College of Emergency Medicine',
          'Basic sciences.',
          ' About it. ',
          'Anatomy; Physiology',
          'Sep; Mar',
          '',
        ),
      ],
      catalogue,
    );
    expect(checked).toMatchObject({
      outcome: 'new',
      display: { item: 'MRCEM Primary', detail: 'GB', flag: 'Yes' },
      change: {
        list: 'exams',
        name: 'MRCEM Primary',
        countryCode: 'GB',
        live: true,
        groupId: 'health',
        organisation: 'Royal College of Emergency Medicine',
        summary: 'Basic sciences.',
        about: 'About it.',
        covers: ['Anatomy', 'Physiology'],
        usualMonths: [3, 9],
      },
    });
  });

  it('keeps what empty cells leave out and lists each change', () => {
    const same = checkRows('exams', [row('Final FRCA', 'GB')], catalogue)[0];
    expect(same).toMatchObject({ outcome: 'unchanged', display: { flag: 'Yes' } });

    const [changed] = checkRows(
      'exams',
      [row('final frca', 'GB', 'Law', '', 'New summary.', '', 'none', 'All year', 'no')],
      catalogue,
    );
    expect(changed?.outcome).toBe('update');
    expect(changed?.note).toBe(
      'Category: Health → Law · Summary changed · What it covers changed · Usual months: All year · Live → Hidden',
    );
    expect(changed?.change).toEqual({
      list: 'exams',
      id: 'gb-final-frca',
      name: 'final frca',
      countryCode: 'GB',
      live: false,
      groupId: 'law',
      summary: 'New summary.',
      covers: [],
      usualMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    });
  });

  it('skips rows with a bad category, month or length', () => {
    const notes = checkRows(
      'exams',
      [
        row('A', 'GB', 'Cooking'),
        row('B', 'GB', '', '', '', '', '', 'Marchember'),
        row('C', 'GB', '', '', 'x'.repeat(161)),
        row('D', 'GB', '', '', '', '', Array.from({ length: 13 }, (_, i) => `S${i}`).join(';')),
      ],
      catalogue,
    ).map((r) => r.note);
    expect(notes).toEqual([
      'Unknown category Cooking',
      'Unknown month marchember',
      'Summary is longer than 160 characters',
      'What it covers has more than 12 subjects',
    ]);
  });
});

describe('profession and language import rows', () => {
  const data: ImportCatalogue = {
    ...catalogue,
    professions: [
      {
        id: 'dentist',
        name: 'Dentist',
        groupId: 'health',
        groupName: 'Health',
        popular: true,
        live: false,
      },
    ],
    languages: [
      { code: 'en', name: 'English', live: false },
      { code: 'fr', name: 'French', live: true },
    ],
  };

  it('keeps a profession’s group, popular and live when their cells are empty', () => {
    const checked = checkRows(
      'professions',
      [
        { row: 2, values: ['Dentist', '', '', ''] },
        { row: 3, values: ['Nurse', '', '', ''] },
        { row: 4, values: ['Barrister', 'law', '', ''] },
      ],
      data,
    );
    expect(checked.map((r) => [r.outcome, r.note])).toEqual([
      ['unchanged', 'Already in the list'],
      ['skipped', 'Group is empty'],
      ['new', null],
    ]);
    expect(checked[2]?.change).toEqual({
      list: 'professions',
      name: 'Barrister',
      groupId: 'law',
      popular: false,
      live: true,
    });
    const [changed] = checkRows(
      'professions',
      [{ row: 2, values: ['dentist', 'Law', 'no', 'yes'] }],
      data,
    );
    expect(changed?.note).toBe('Group: Health → Law · Removed from popular · Hidden → Live');
  });

  it('keeps a language’s name and status when their cells are empty', () => {
    const checked = checkRows(
      'languages',
      [
        { row: 2, values: ['en', '', ''] },
        { row: 3, values: ['de', 'French', 'yes'] },
        { row: 4, values: ['am', 'Amharic', ''] },
      ],
      data,
    );
    expect(checked.map((r) => [r.outcome, r.note])).toEqual([
      ['unchanged', 'Already in the list'],
      ['skipped', 'French is already in the list with another code'],
      ['new', null],
    ]);
    expect(checked[2]?.change).toEqual({
      list: 'languages',
      exists: false,
      code: 'am',
      name: 'Amharic',
      live: true,
    });
  });
});

describe('exam import fields', () => {
  it('reads months in names, numbers or all year, and writes them back', () => {
    expect(readMonths('March, sept 3')).toEqual({ kind: 'set', value: [3, 9] });
    expect(readMonths('')).toEqual({ kind: 'keep' });
    expect(readMonths('None')).toEqual({ kind: 'set', value: [] });
    expect(readMonths('13')).toEqual({ kind: 'bad', note: 'Unknown month 13' });
    expect(monthsText([3, 9])).toBe('Mar; Sep');
    expect(monthsText([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])).toBe('All year');
  });

  it('splits subjects on semicolons and drops repeats', () => {
    expect(readCovers('Anatomy;  physiology ; ANATOMY;')).toEqual({
      kind: 'set',
      value: ['Anatomy', 'physiology'],
    });
  });
});

describe('import limits and row shapes', () => {
  it('takes 50,000 rows in a 25 MB file and a 32 MB body', () => {
    expect(IMPORT_LIMITS.rows).toBe(50_000);
    expect(megabytes(IMPORT_LIMITS.fileBytes)).toBe('25 MB');
    expect(megabytes(IMPORT_LIMITS.bodyBytes)).toBe('32 MB');
  });

  it('accepts well-formed rows and names the first bad one', () => {
    expect(importRowsProblem([{ row: 2, values: ['a', ''] }])).toBeNull();
    expect(importRowsProblem('rows')).toBe('rows must be an array');
    expect(importRowsProblem([{ row: 2, values: [] }, null])).toBe(
      'rows.1: must be an object with row and values',
    );
    expect(importRowsProblem([{ row: 2, values: [], extra: 1 }])).toBe(
      'rows.0: property extra should not exist',
    );
    expect(importRowsProblem([{ row: 1, values: [] }])).toMatch(/^rows\.0: row must be/);
    expect(importRowsProblem([{ row: 2.5, values: [] }])).toMatch(/^rows\.0: row must be/);
    expect(importRowsProblem([{ row: 2, values: 'a' }])).toBe('rows.0: values must be an array');
    expect(importRowsProblem([{ row: 2, values: Array<string>(13).fill('') }])).toBe(
      'rows.0: values must have at most 12 cells',
    );
    expect(importRowsProblem([{ row: 2, values: [3] }])).toBe(
      'rows.0: each value must be a string',
    );
    expect(importRowsProblem([{ row: 2, values: ['x'.repeat(2_001)] }])).toBe(
      'rows.0: each value must be at most 2000 characters',
    );
  });
});

describe('checking 50,000 rows', () => {
  const ROWS = 50_000;
  const exams: ImportCatalogue['exams'] = Array.from({ length: ROWS }, (_, i) => ({
    id: `gb-exam-${i}`,
    name: `Exam ${i}`,
    countryCode: 'GB',
    live: true,
    groupId: null,
    organisation: '',
    summary: '',
    about: '',
    covers: [],
    usualMonths: [],
  }));

  it('matches every row against a large catalogue in linear time', () => {
    const data = { ...catalogue, exams };
    // Half the rows are already in the list (one with a new summary), half are new,
    // and the last repeats the first in other letters.
    const rows = Array.from({ length: ROWS }, (_, i) => ({
      row: i + 2,
      values: [`EXAM ${i * 2}`, 'gb', '', '', i === 0 ? 'New summary.' : '', '', '', '', ''],
    }));
    rows.push({ row: ROWS + 2, values: ['exam 0', 'GB', '', '', '', '', '', '', ''] });

    const started = performance.now();
    const checked = checkRows('exams', rows, data);
    const elapsed = performance.now() - started;

    const count = (outcome: string) => checked.filter((r) => r.outcome === outcome).length;
    expect(count('update')).toBe(1);
    expect(count('unchanged')).toBe(ROWS / 2 - 1);
    expect(count('new')).toBe(ROWS / 2);
    expect(checked.at(-1)).toMatchObject({ outcome: 'skipped', note: 'Same as row 2' });
    expect(checked[0]?.change).toMatchObject({ id: 'gb-exam-0', summary: 'New summary.' });
    // Scanning the catalogue for each row took minutes; maps take well under a second.
    expect(elapsed).toBeLessThan(20_000); // Quadratic checking takes minutes; a busy machine stays well under this.
  });

  it('matches the first item when the catalogue has two with the same key', () => {
    const data: ImportCatalogue = {
      ...catalogue,
      professions: [
        {
          id: 'nurse',
          name: 'Nurse',
          groupId: 'health',
          groupName: 'Health',
          popular: false,
          live: true,
        },
        {
          id: 'nurse-2',
          name: 'NURSE',
          groupId: 'law',
          groupName: 'Law',
          popular: false,
          live: true,
        },
      ],
      groups: [...catalogue.groups, { id: 'law-2', name: 'law' }],
    };
    const [checked] = checkRows(
      'professions',
      [{ row: 2, values: ['nurse', 'LAW', '', ''] }],
      data,
    );
    expect(checked?.change).toMatchObject({ id: 'nurse', groupId: 'law' });
  });
});
