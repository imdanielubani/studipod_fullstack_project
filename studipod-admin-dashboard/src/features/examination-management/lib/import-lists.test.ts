import { describe, expect, it } from 'vitest';

import type {
  CatalogueCountry,
  CatalogueExam,
  CatalogueLanguage,
  CatalogueProfession,
  ProfessionGroup,
} from '../api/contract';
import { parseCsv, parseCsvInSlices, parseCsvRows, toCsv } from './csv';
import {
  checkImport,
  checkImportInSlices,
  exportRows,
  FILE_TOO_LARGE,
  fileProblem,
  IMPORT_LIMITS,
  IMPORT_LIMITS_NOTE,
  LIST_INFO,
  readYesNo,
  skippedFileName,
  skippedRowsTable,
  type CatalogueSnapshot,
} from './import-lists';

const at = '2026-11-12T10:00:00Z';
const exam = (id: string, name: string, countryCode: string, live = true): CatalogueExam => ({
  id,
  name,
  countryCode,
  countryName: countryCode,
  groupId: null,
  groupName: null,
  organisation: '',
  summary: '',
  about: '',
  covers: [],
  usualMonths: [],
  status: live ? 'live' : 'hidden',
  candidates: 0,
  updatedAt: at,
  updatedBy: null,
});
const country = (code: string): CatalogueCountry => ({
  code,
  name: code,
  hidden: false,
  regionKind: 'region',
  regions: 0,
  timezones: [],
  exams: 0,
  candidates: 0,
});
const group: ProfessionGroup = {
  id: 'health',
  name: 'Health',
  professions: 1,
  exams: 0,
  professionNames: [],
  candidates: 0,
};
const profession: CatalogueProfession = {
  id: 'dentist',
  name: 'Dentist',
  groupId: 'health',
  groupName: 'Health',
  popular: false,
  status: 'live',
  candidates: 0,
  updatedAt: at,
};
const language: CatalogueLanguage = {
  code: 'en',
  name: 'English',
  status: 'live',
  mainCandidates: 0,
  otherCandidates: 0,
};

const data: CatalogueSnapshot = {
  exams: [exam('ng-mdcn', 'MDCN Assessment', 'NG'), exam('gb-sqe1', 'SQE1', 'GB', false)],
  countries: [country('NG'), country('GB'), country('US')],
  professions: [profession],
  groups: [group],
  languages: [language],
};

describe('CSV', () => {
  it('reads quoted cells, doubled quotes, CRLF and a byte-order mark', () => {
    const text =
      '﻿name,country_code,live\r\n"MRCP, Part 1",GB,yes\r\n"The ""new"" one",NG,no\r\n\r\n';
    expect(parseCsv(text)).toEqual({
      header: ['name', 'country_code', 'live'],
      rows: [
        ['MRCP, Part 1', 'GB', 'yes'],
        ['The "new" one', 'NG', 'no'],
      ],
    });
  });

  it('keeps line breaks inside quotes and fills missing cells', () => {
    expect(parseCsvRows('a,b\n"x\ny"\n')).toEqual([['a', 'b'], ['x\ny']]);
    expect(parseCsv('a,b\nx\n').rows).toEqual([['x', '']]);
  });

  it('writes cells that need quotes and round-trips', () => {
    const csv = toCsv(['name', 'note'], [['A, B', 'say "hi"']]);
    expect(csv).toBe('name,note\r\n"A, B","say ""hi"""\r\n');
    expect(parseCsv(csv).rows).toEqual([['A, B', 'say "hi"']]);
  });
});

describe('fileProblem', () => {
  it('names the missing template columns', () => {
    const problem = fileProblem('exams', 'exams-us.csv', parseCsv('name,live\nX,yes'));
    expect(problem?.title).toBe('exams-us.csv can’t be imported');
    expect(problem?.detail).toContain('Missing: country_code.');
  });

  it('rejects a file with no rows or too many', () => {
    expect(fileProblem('exams', 'a.csv', parseCsv('name,country_code,live\n'))?.detail).toContain(
      'no rows',
    );
    const file = (rows: number) => `name,country_code,live\n${'X,GB,yes\n'.repeat(rows)}`;
    expect(fileProblem('exams', 'a.csv', parseCsv(file(50_000)))).toBeNull();
    expect(fileProblem('exams', 'a.csv', parseCsv(file(50_001)))).toEqual({
      title: 'a.csv can’t be imported',
      detail: 'It has 50,001 rows; the limit is 50,000. Split it into smaller files.',
    });
  });

  it('states the limits from one constant', () => {
    expect(IMPORT_LIMITS).toEqual({ rows: 50_000, bytes: 25 * 1024 * 1024, cell: 2_000 });
    expect(IMPORT_LIMITS_NOTE).toBe('CSV, UTF-8 · up to 50,000 rows · 25 MB');
    expect(FILE_TOO_LARGE).toBe(
      'It’s larger than 25 MB. Split it into smaller files and import them one at a time.',
    );
  });

  it('accepts a file that matches the template', () => {
    expect(fileProblem('exams', 'a.csv', parseCsv('name,country_code,live\nX,GB,yes'))).toBeNull();
  });
});

describe('checkImport', () => {
  it('sorts exam rows into new, updated, unchanged and skipped', () => {
    const csv = [
      'name,country_code,live',
      'MRCEM Primary,NG,yes',
      'MDCN Assessment,NG,no',
      'SQE1,GB,no',
      'PLAB 3,ZZ,yes',
      ',NG,yes',
      'USMLE Step 3,US,maybe',
      'NCLEX-PN,USA,yes',
      'mrcem primary,NG,yes',
    ].join('\n');
    const check = checkImport('exams', 'exams.csv', parseCsv(csv), data);
    expect(check.rows.map((row) => [row.row, row.outcome, row.note])).toEqual([
      [2, 'new', null],
      [3, 'update', 'Live → Hidden'],
      [4, 'unchanged', 'Already in the list'],
      [5, 'skipped', 'Unknown country code ZZ'],
      [6, 'skipped', 'Name is empty'],
      [7, 'skipped', '“live” must be yes or no'],
      [8, 'skipped', 'Use the 2-letter country code, like US'],
      [9, 'skipped', 'Same as row 2'],
    ]);
    expect(check).toMatchObject({ added: 1, updated: 1, unchanged: 1, skipped: 5 });
    expect(check.rows[1]?.change).toEqual({
      list: 'exams',
      id: 'ng-mdcn',
      name: 'MDCN Assessment',
      countryCode: 'NG',
      live: false,
    });
  });

  it('reads the exam directory columns and keeps what empty cells leave out', () => {
    const csv = [
      'name,country_code,category,exam_body,summary,about,covers,usual_months,live',
      'MRCEM Primary,GB,health,RCEM,Basic sciences.,,"Anatomy; Physiology; anatomy","Sep, March",',
      'MDCN Assessment,NG,Health,,,,,All year,',
      'SQE1,GB,none,,,,none,none,',
      'PLAB 2,GB,Cooking,,,,,,',
      'PLAB 1,GB,,,,,,Smarch,',
    ].join('\n');
    const check = checkImport('exams', 'exams.csv', parseCsv(csv), data);
    expect(check.rows.map((row) => [row.outcome, row.note])).toEqual([
      ['new', null],
      ['update', 'Category: No category → Health · Usual months: All year'],
      ['unchanged', 'Already in the list'],
      ['skipped', 'Unknown category Cooking'],
      ['skipped', 'Unknown month smarch'],
    ]);
    expect(check.rows[0]?.change).toEqual({
      list: 'exams',
      name: 'MRCEM Primary',
      countryCode: 'GB',
      live: true,
      groupId: 'health',
      organisation: 'RCEM',
      summary: 'Basic sciences.',
      covers: ['Anatomy', 'Physiology'],
      usualMonths: [3, 9],
    });
    // Empty "live" keeps a hidden exam hidden.
    expect(check.rows[2]?.display.flag).toBe('No');
    expect(check.rows[1]?.change).toEqual({
      list: 'exams',
      id: 'ng-mdcn',
      name: 'MDCN Assessment',
      countryCode: 'NG',
      groupId: 'health',
      usualMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    });
  });

  it('only needs name and country code, and refuses very long cells', () => {
    expect(fileProblem('exams', 'a.csv', parseCsv('name,country_code\nX,GB'))).toBeNull();
    const long = `name,country_code,about\nX,GB,${'a'.repeat(2001)}`;
    expect(fileProblem('exams', 'a.csv', parseCsv(long))?.detail).toBe(
      'Row 2 has a cell longer than 2,000 characters. Shorten it and try again.',
    );
  });

  it('keeps a profession’s popular, live and group when their cells are empty', () => {
    const hidden: CatalogueSnapshot = {
      ...data,
      professions: [{ ...profession, popular: true, status: 'hidden' }],
    };
    const csv = 'name,group,popular,live\nDentist,,,\nDentist,,no,yes\nNew one,,,';
    const check = checkImport('professions', 'p.csv', parseCsv(csv), hidden);
    expect(check.rows.map((row) => [row.outcome, row.note])).toEqual([
      ['unchanged', 'Already in the list'],
      ['skipped', 'Same as row 2'],
      ['skipped', 'Group is empty'],
    ]);
    expect(check.rows[0]?.display).toEqual({ item: 'Dentist', detail: 'Health', flag: 'No' });
    const changed = checkImport(
      'professions',
      'p.csv',
      parseCsv('name,popular,live\nDentist,no,yes'),
      hidden,
    );
    expect(changed.rows[0]?.note).toBe('Removed from popular · Hidden → Live');
    expect(fileProblem('professions', 'p.csv', parseCsv('name,popular\nDentist,yes'))).toBeNull();
  });

  it('keeps a language’s name and status when their cells are empty', () => {
    const hidden: CatalogueSnapshot = {
      ...data,
      languages: [
        { ...language, status: 'hidden' },
        { ...language, code: 'fr', name: 'French' },
      ],
    };
    const csv = 'code,name,live\nen,,\nen,,yes\nde,French,yes';
    const check = checkImport('languages', 'l.csv', parseCsv(csv), hidden);
    expect(check.rows.map((row) => [row.outcome, row.note])).toEqual([
      ['unchanged', 'Already in the list'],
      ['skipped', 'Same as row 2'],
      ['skipped', 'French is already in the list with another code'],
    ]);
    expect(check.rows[0]?.display.flag).toBe('No');
  });

  it('checks professions against groups and describes changes', () => {
    const csv =
      'name,group,popular,live\nDentist,Health,yes,yes\nRadiographer,Health,,\nPilot,Aviation,no,yes';
    const check = checkImport('professions', 'p.csv', parseCsv(csv), data);
    expect(check.rows.map((row) => [row.outcome, row.note])).toEqual([
      ['update', 'Added to popular'],
      ['new', null],
      ['skipped', 'Unknown group Aviation'],
    ]);
  });

  it('checks language codes and renames', () => {
    const csv = 'code,name,live\nen,English (UK),yes\ntl,Tagalog,yes\nTagalog,Tagalog,yes';
    const check = checkImport('languages', 'l.csv', parseCsv(csv), data);
    expect(check.rows.map((row) => [row.outcome, row.note])).toEqual([
      ['update', 'Renamed from English'],
      ['new', null],
      ['skipped', 'Use the ISO 639-1 code, like tl'],
    ]);
  });
});

describe('helpers', () => {
  it('reads yes and no in their usual spellings', () => {
    expect(readYesNo('Yes', false)).toBe(true);
    expect(readYesNo('0', true)).toBe(false);
    expect(readYesNo('', true)).toBe(true);
    expect(readYesNo('maybe', true)).toBeNull();
  });

  it('builds the skipped-rows file', () => {
    expect(skippedFileName('exams-nigeria-dec.csv')).toBe('exams-nigeria-dec-skipped.csv');
    expect(
      skippedRowsTable(
        ['name', 'country_code', 'live'],
        [{ row: 6, values: ['PLAB 3', 'ZZ', 'yes'], note: 'Unknown country code ZZ' }],
      ),
    ).toEqual({
      header: ['row', 'name', 'country_code', 'live', 'why_skipped'],
      rows: [['6', 'PLAB 3', 'ZZ', 'yes', 'Unknown country code ZZ']],
    });
  });

  it('exports in template columns, filtered by country and status', () => {
    expect(exportRows({ list: 'exams', scope: 'all', status: 'hidden' }, data)).toEqual([
      { live: false, cells: ['SQE1', 'GB', '', '', '', '', '', '', 'no'] },
    ]);
    expect(exportRows({ list: 'exams', scope: 'NG', status: 'all' }, data)).toEqual([
      { live: true, cells: ['MDCN Assessment', 'NG', '', '', '', '', '', '', 'yes'] },
    ]);
  });

  it('exports every exam field so the file imports back unchanged', () => {
    const detailed: CatalogueSnapshot = {
      ...data,
      exams: [
        {
          ...exam('gb-final-frca', 'Final FRCA', 'GB'),
          groupId: 'health',
          groupName: 'Health',
          organisation: 'Royal College of Anaesthetists',
          summary: 'The final anaesthesia exam.',
          about: 'Line one.\nLine two.',
          covers: ['Clinical anaesthesia', 'Pharmacology'],
          usualMonths: [3, 9],
        },
      ],
    };
    const [row] = exportRows({ list: 'exams', scope: 'all', status: 'all' }, detailed);
    expect(row?.cells).toEqual([
      'Final FRCA',
      'GB',
      'Health',
      'Royal College of Anaesthetists',
      'The final anaesthesia exam.',
      'Line one.\nLine two.',
      'Clinical anaesthesia; Pharmacology',
      'Mar; Sep',
      'yes',
    ]);
    const file = parseCsv(toCsv(LIST_INFO.exams.columns, [row!.cells]));
    expect(checkImport('exams', 'back.csv', file, detailed).rows[0]?.outcome).toBe('unchanged');
  });

  it('offers templates whose example rows are all new and valid', () => {
    const withTech: CatalogueSnapshot = {
      ...data,
      groups: [...data.groups, { ...group, id: 'tech', name: 'Tech' }],
    };
    for (const list of ['exams', 'professions', 'languages'] as const) {
      const { columns, templateRows } = LIST_INFO[list];
      const file = parseCsv(toCsv(columns, templateRows));
      expect(fileProblem(list, `${list}-template.csv`, file)).toBeNull();
      expect(checkImport(list, 't.csv', file, withTech).rows.map((r) => r.outcome)).toEqual([
        'new',
        'new',
      ]);
    }
    expect(LIST_INFO.professions.columns).toEqual(['name', 'group', 'popular', 'live']);
    expect(LIST_INFO.languages.columns).toEqual(['code', 'name', 'live']);
  });

  it('offers a template with every exam form field', () => {
    expect(LIST_INFO.exams.columns).toEqual([
      'name',
      'country_code',
      'category',
      'exam_body',
      'summary',
      'about',
      'covers',
      'usual_months',
      'live',
    ]);
    const template = parseCsv(toCsv(LIST_INFO.exams.columns, LIST_INFO.exams.templateRows));
    expect(fileProblem('exams', 'exams-template.csv', template)).toBeNull();
    expect(
      checkImport('exams', 'exams-template.csv', template, data).rows.map((r) => r.outcome),
    ).toEqual(['new', 'new']);
  });
});

describe('large files', () => {
  const ROWS = 50_000;
  const about = 'A multiple choice exam on the sciences behind the specialty. '.repeat(6);
  /** About 500 characters a row, with a quoted cell holding a comma and doubled quotes. */
  const bigFile = () =>
    toCsv(
      LIST_INFO.exams.columns,
      Array.from({ length: ROWS }, (_, i) => [
        `Exam ${i}`,
        'GB',
        'Health',
        'Royal College, "Examiners"',
        'A summary.',
        about,
        'Anatomy; Physiology',
        'Mar; Sep',
        'yes',
      ]),
    );

  it('reads a slice at a time with the same result as reading at once', async () => {
    const text = 'a,b\r\n"x, ""y""",2\n\n"multi\nline",3\nlast,4';
    const shares: number[] = [];
    const sliced = await parseCsvInSlices(text, {
      sliceChars: 4,
      onProgress: (share) => shares.push(share),
    });
    expect(sliced).toEqual(parseCsv(text));
    expect(sliced?.rows).toEqual([
      ['x, "y"', '2'],
      ['multi\nline', '3'],
      ['last', '4'],
    ]);
    expect(shares.length).toBeGreaterThan(1);
    expect(await parseCsvInSlices(text, { sliceChars: 4, isCancelled: () => true })).toBeNull();
  });

  it('reads and checks 50,000 rows in short slices', async () => {
    const text = bigFile();
    expect(text.length).toBeLessThan(IMPORT_LIMITS.bytes);
    let longest = 0;
    let last = performance.now();
    const onProgress = () => {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    };
    const table = await parseCsvInSlices(text, { onProgress });
    expect(table?.rows).toHaveLength(ROWS);
    expect(table?.rows[0]?.[3]).toBe('Royal College, "Examiners"');
    expect(fileProblem('exams', 'big.csv', table!)).toBeNull();
    last = performance.now();
    const check = await checkImportInSlices('exams', 'big.csv', table!, data, { onProgress });
    expect(check).toMatchObject({ added: ROWS, skipped: 0 });
    // Measured: 0.7 s to read 22 MB, no slice over 100 ms. Short slices keep the page
    // painting and taking clicks in between.
    expect(longest).toBeLessThan(1_000);
  }, 60_000);

  it('checks in slices with the same result as checking at once, and can stop', async () => {
    const table = parseCsv(
      'name,country_code,live\nMDCN Assessment,NG,yes\nNew one,GB,yes\nnew one,GB,no\nBad,ZZ,yes',
    );
    expect(await checkImportInSlices('exams', 'a.csv', table, data, { sliceRows: 1 })).toEqual(
      checkImport('exams', 'a.csv', table, data),
    );
    expect(
      await checkImportInSlices('exams', 'a.csv', table, data, {
        sliceRows: 1,
        isCancelled: () => true,
      }),
    ).toBeNull();
  });
});
