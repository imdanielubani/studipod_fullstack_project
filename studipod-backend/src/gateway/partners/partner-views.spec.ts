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

const exam = (id: string, name: string, sortOrder: number) => ({
  id,
  name,
  countryCode: 'GB',
  groupId: null,
  organisation: '',
  summary: '',
  about: '',
  covers: [],
  usualMonths: [],
  live: true,
  sortOrder,
});

const catalogue = new CatalogueSnapshot({
  exams: [exam('final', 'Final FRCA', 0), exam('mrcp', 'MRCP Part 1', 1)],
  professions: [],
  groups: [],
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
      { id: 'mrcp', name: 'MRCP Part 1', date: 'Mar 2027', shared: false },
      { id: 'final', name: 'Final FRCA', date: 'Sep 2027', shared: true },
    ]);
  });

  it('keeps only the shared exams for someone who isn’t a partner', () => {
    expect(examsOf(theirs, ['final'], catalogue, { all: false })).toEqual([
      { id: 'final', name: 'Final FRCA', date: 'Sep 2027', shared: true },
    ]);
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
