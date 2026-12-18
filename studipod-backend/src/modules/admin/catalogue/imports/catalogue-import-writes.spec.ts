import type { Prisma } from '../../../../database/prisma/generated/client';
import type { ImportCatalogue, RowChange } from './catalogue-import-rules';
import {
  batches,
  freeId,
  planWrites,
  writeImport,
  WRITE_BATCH_ROWS,
} from './catalogue-import-writes';

const ACTOR = '0f8fad5b-d9cb-469f-a165-70867728950e';

const data: ImportCatalogue = {
  exams: [
    {
      id: 'gb-final-frca',
      name: 'Final FRCA',
      countryCode: 'GB',
      live: true,
      groupId: 'health',
      organisation: 'Royal College of Anaesthetists',
      summary: 'The final anaesthesia exam.',
      about: 'About it.',
      covers: ['Clinical anaesthesia'],
      usualMonths: [3, 9],
    },
    {
      id: 'gb-plab',
      name: 'PLAB 9',
      countryCode: 'GB',
      live: true,
      groupId: null,
      organisation: '',
      summary: '',
      about: '',
      covers: [],
      usualMonths: [],
    },
  ],
  countryCodes: new Set(['GB']),
  professions: [
    {
      id: 'nurse',
      name: 'Nurse',
      groupId: 'health',
      groupName: 'Health',
      popular: false,
      live: true,
    },
  ],
  groups: [{ id: 'health', name: 'Health' }],
  languages: [{ code: 'en', name: 'English', live: true }],
};
const ORDER = { exams: 10, professions: 20, languages: 30 };

describe('planWrites', () => {
  it('gives new exams free ids and sort orders in file order', () => {
    const changes: RowChange[] = [
      { list: 'exams', name: 'PLAB', countryCode: 'GB', live: true },
      { list: 'exams', name: 'Plab!', countryCode: 'GB', live: false, summary: 'Short.' },
      { list: 'exams', name: 'MRCP', countryCode: 'NG', live: true, groupId: 'health' },
    ];
    const { creates, updates } = planWrites(changes, data, ORDER);
    expect(updates.exams).toEqual([]);
    expect(creates.exams.map((e) => [e.id, e.sort_order, e.status])).toEqual([
      ['gb-plab-2', 11, 'LIVE'],
      ['gb-plab-3', 12, 'HIDDEN'],
      ['ng-mrcp', 13, 'LIVE'],
    ]);
    expect(creates.exams[1]).toEqual({
      id: 'gb-plab-3',
      name: 'Plab!',
      country_code: 'GB',
      group_id: null,
      organisation: '',
      summary: 'Short.',
      about: '',
      covers: [],
      usual_months: [],
      status: 'HIDDEN',
      sort_order: 12,
    });
    expect(ORDER.exams).toBe(10);
  });

  it('writes an updated exam as it was with the row’s changes', () => {
    const { updates } = planWrites(
      [
        {
          list: 'exams',
          id: 'gb-final-frca',
          name: 'final frca',
          countryCode: 'GB',
          groupId: null,
          summary: 'New summary.',
        },
        { list: 'exams', id: 'gb-plab', name: 'PLAB 9', countryCode: 'GB', live: false },
      ],
      data,
      ORDER,
    );
    expect(updates.exams).toEqual([
      {
        id: 'gb-final-frca',
        group_id: null,
        organisation: 'Royal College of Anaesthetists',
        summary: 'New summary.',
        about: 'About it.',
        covers: ['Clinical anaesthesia'],
        usual_months: [3, 9],
        status: 'LIVE',
      },
      {
        id: 'gb-plab',
        group_id: null,
        organisation: '',
        summary: '',
        about: '',
        covers: [],
        usual_months: [],
        status: 'HIDDEN',
      },
    ]);
  });

  it('plans professions and languages', () => {
    const { creates, updates } = planWrites(
      [
        {
          list: 'professions',
          id: 'nurse',
          name: 'Nurse',
          groupId: 'health',
          popular: true,
          live: false,
        },
        { list: 'professions', name: 'Nurse!', groupId: 'health', popular: false, live: true },
        { list: 'languages', exists: true, code: 'en', name: 'English (UK)', live: false },
        { list: 'languages', exists: false, code: 'tl', name: 'Tagalog', live: true },
      ],
      data,
      ORDER,
    );
    expect(updates.professions).toEqual([
      { id: 'nurse', group_id: 'health', popular: true, status: 'HIDDEN' },
    ]);
    expect(creates.professions).toEqual([
      {
        id: 'nurse-2',
        name: 'Nurse!',
        group_id: 'health',
        popular: false,
        status: 'LIVE',
        sort_order: 21,
      },
    ]);
    expect(updates.languages).toEqual([{ code: 'en', name: 'English (UK)', status: 'HIDDEN' }]);
    expect(creates.languages).toEqual([
      { code: 'tl', name: 'Tagalog', status: 'LIVE', sort_order: 31 },
    ]);
  });
});

describe('freeId and batches', () => {
  it('reserves each id it gives', () => {
    const taken = new Set(['a', 'a-2']);
    expect([freeId('a', taken), freeId('a', taken), freeId('b', taken)]).toEqual([
      'a-3',
      'a-4',
      'b',
    ]);
  });

  it('slices rows into batches', () => {
    expect(batches([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(batches([])).toEqual([]);
    expect(batches(Array.from({ length: 2_500 }, (_, i) => i)).map((b) => b.length)).toEqual([
      WRITE_BATCH_ROWS,
      WRITE_BATCH_ROWS,
      500,
    ]);
  });
});

describe('writeImport', () => {
  it('sends one statement per batch, updates before new rows', async () => {
    const calls: string[] = [];
    const tx = {
      $executeRaw: (strings: TemplateStringsArray) => {
        calls.push(/(UPDATE|INSERT INTO) (\w+)/.exec(strings.join(''))?.slice(1).join(' ') ?? '?');
        return Promise.resolve(0);
      },
    } as unknown as Prisma.TransactionClient;
    const exams = Array.from({ length: 2_001 }, (_, i): RowChange => ({
      list: 'exams',
      name: `Exam ${i}`,
      countryCode: 'GB',
      live: true,
    }));
    const writes = planWrites(
      [
        ...exams,
        { list: 'exams', id: 'gb-plab', name: 'PLAB 9', countryCode: 'GB', live: false },
        {
          list: 'professions',
          id: 'nurse',
          name: 'Nurse',
          groupId: 'health',
          popular: true,
          live: true,
        },
        { list: 'languages', exists: true, code: 'en', name: 'English', live: false },
        { list: 'languages', exists: false, code: 'tl', name: 'Tagalog', live: true },
      ],
      data,
      ORDER,
    );
    await writeImport(tx, writes, ACTOR);
    expect(calls).toEqual([
      'UPDATE catalogue_exams',
      'UPDATE catalogue_professions',
      'UPDATE catalogue_languages',
      'INSERT INTO catalogue_exams',
      'INSERT INTO catalogue_exams',
      'INSERT INTO catalogue_exams',
      'INSERT INTO catalogue_languages',
    ]);
  });
});
