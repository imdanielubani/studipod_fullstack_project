import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { checkExam } from './onboarding-answers';
import type { OnboardingAnswers } from './onboarding.types';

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
  exams: [
    exam('gb-final-frca', 'Final FRCA', 0),
    exam('gb-primary-frca', 'Primary FRCA', 1),
    exam('gb-mrcp', 'MRCP Part 1', 2),
  ],
  professions: [],
  groups: [],
  levels: [],
  languages: [],
  regions: [],
  countries: [],
});

/** An account saved when onboarding allowed two exams. */
const twoSaved = {
  exam: {
    exams: [
      { examId: 'gb-final-frca', month: '2027-09' },
      { examId: 'gb-primary-frca', month: null, subjects: ['Physics'], weakAreas: [] },
    ],
  },
} as OnboardingAnswers;

describe('checkExam: one exam in onboarding, earlier exams kept', () => {
  it('keeps the second exam of an older account when the step is saved again', () => {
    const saved = checkExam(
      { exams: [{ examId: 'gb-final-frca', month: '2027-10' }] },
      catalogue,
      twoSaved,
    );

    expect(saved.exams).toEqual([
      { examId: 'gb-final-frca', month: '2027-10' },
      { examId: 'gb-primary-frca', month: null, subjects: ['Physics'], weakAreas: [] },
    ]);
  });

  it('replaces the main exam and keeps the others once each', () => {
    const saved = checkExam(
      { exams: [{ examId: 'gb-primary-frca', month: null }] },
      catalogue,
      twoSaved,
    );

    expect(saved.exams.map((choice) => choice.examId)).toEqual(['gb-primary-frca']);
  });

  it('saves one exam for a new candidate', () => {
    const saved = checkExam({ exams: [{ examId: 'gb-mrcp', month: null }] }, catalogue, {});

    expect(saved.exams).toEqual([{ examId: 'gb-mrcp', month: null }]);
  });
});
