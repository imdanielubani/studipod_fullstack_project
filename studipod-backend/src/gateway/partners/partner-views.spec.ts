import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { aboutOf, examsOf } from './partner-views';

describe('aboutOf', () => {
  it('shows their About you text', () => {
    expect(
      aboutOf({
        profession: { professionId: null, educationLevelId: null, about: 'Happy to examine.' },
      }),
    ).toBe('Happy to examine.');
  });

  it('is null when they have not written one', () => {
    expect(aboutOf({})).toBeNull();
    expect(aboutOf({ profession: { professionId: null, educationLevelId: null } })).toBeNull();
    expect(
      aboutOf({ profession: { professionId: null, educationLevelId: null, about: '  ' } }),
    ).toBeNull();
  });
});

const exam = (id: string, name: string, sortOrder: number, groupId: string | null = null) => ({
  id,
  name,
  countryCode: 'GB',
  groupId,
  organisation: '',
  summary: '',
  about: '',
  covers: [],
  usualMonths: [],
  live: true,
  sortOrder,
});

const catalogue = new CatalogueSnapshot({
  exams: [
    exam('final', 'Final FRCA', 0, 'anaesthetics'),
    exam('mrcp', 'MRCP Part 1', 1),
    exam('primary', 'Primary FRCA', 2, 'anaesthetics'),
  ],
  professions: [],
  groups: [{ id: 'anaesthetics', name: 'Anaesthetics', sortOrder: 0 }],
  levels: [],
  languages: [],
  regions: [],
  countries: [],
});

describe('examsOf', () => {
  const theirs = {
    exam: {
      exams: [
        { examId: 'mrcp', month: '2027-03' },
        { examId: 'final', month: '2027-09' },
        { examId: 'requested-not-listed', month: null },
      ],
    },
  };

  it('lists every exam of a partner, main first, marking the shared ones', () => {
    expect(examsOf(theirs, ['final'], catalogue, { all: true })).toEqual([
      { id: 'mrcp', name: 'MRCP Part 1', date: 'Mar 2027', shared: false, related: false },
      { id: 'final', name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
    ]);
  });

  it('keeps only the shared exams for someone who isn’t a partner', () => {
    expect(examsOf(theirs, ['final'], catalogue, { all: false })).toEqual([
      { id: 'final', name: 'Final FRCA', date: 'Sep 2027', shared: true, related: false },
    ]);
  });

  it('adds their related exams when they let related exams find them', () => {
    const related = {
      exam: {
        exams: [
          { examId: 'primary', month: null },
          { examId: 'mrcp', month: null },
        ],
      },
      visibility: {
        visibility: 'everyone' as const,
        showProfession: true,
        showEducationLevel: true,
        showExamDate: true,
      },
    };

    expect(examsOf(related, ['final'], catalogue, { all: false })).toEqual([
      { id: 'primary', name: 'Primary FRCA', date: null, shared: false, related: true },
    ]);
    expect(examsOf({ exam: related.exam }, ['final'], catalogue, { all: false })).toEqual([]);
  });

  it('leaves the months out when they hide their exam date', () => {
    const hidden = {
      ...theirs,
      visibility: {
        visibility: 'same-exam' as const,
        showProfession: true,
        showEducationLevel: true,
        showExamDate: false,
      },
    };

    expect(examsOf(hidden, [], catalogue, { all: true }).map((item) => item.date)).toEqual([
      null,
      null,
    ]);
  });
});
