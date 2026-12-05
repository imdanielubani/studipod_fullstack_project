import { describe, expect, it } from 'vitest';

import type {
  CatalogueCountry,
  CatalogueExam,
  CatalogueLanguage,
  CatalogueProfession,
  ProfessionGroup,
} from '../api/contract';
import { parseCsv, parseCsvRows, toCsv } from './csv';
import {
  checkImport,
  exportRows,
  fileProblem,
  previewRows,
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
    const many = `name,country_code,live\n${'X,GB,yes\n'.repeat(1001)}`;
    expect(fileProblem('exams', 'a.csv', parseCsv(many))?.detail).toContain('the limit is 1,000');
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

  it('previews the first rows and keeps some skipped ones in view', () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({
      row: index + 2,
      values: [],
      display: { item: '', detail: '', flag: '' },
      outcome: index === 9 ? ('skipped' as const) : ('new' as const),
      note: null,
    }));
    expect(previewRows(rows, 6).map((row) => row.row)).toEqual([2, 3, 4, 5, 6, 11]);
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
      { live: false, cells: ['SQE1', 'GB', 'no'] },
    ]);
    expect(exportRows({ list: 'exams', scope: 'NG', status: 'all' }, data)).toEqual([
      { live: true, cells: ['MDCN Assessment', 'NG', 'yes'] },
    ]);
  });
});
