import { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { checkExam } from './onboarding-answers';
import type { OnboardingAnswers } from './onboarding.types';

const exam = (id: string, name: string, sortOrder: number, countryCode = 'GB') => ({
  id,
  name,
  countryCode,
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
    exam('us-usmle-step-1', 'USMLE Step 1', 3, 'US'),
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

describe('checkExam: only the onboarding exam is checked against Where you are', () => {
  const gbOnly = {
    location: {
      homeCountry: 'GB',
      countries: ['GB'],
      regionId: 'gb-eng',
      timezone: 'Europe/London',
    },
  } as unknown as OnboardingAnswers;
  /** Final FRCA from onboarding, then a US exam added later in My exams. */
  const withMyExams = {
    ...gbOnly,
    exam: {
      exams: [
        { examId: 'gb-final-frca', month: '2027-09' },
        { examId: 'us-usmle-step-1', month: null, subjects: ['Anatomy'], weakAreas: ['Anatomy'] },
      ],
    },
  } as OnboardingAnswers;

  it('finishes again with an exam from another country added in My exams', () => {
    // What finish() checks: every saved answer against the saved countries.
    const saved = checkExam(withMyExams.exam!, catalogue, withMyExams);

    expect(saved.exams).toEqual(withMyExams.exam!.exams);
  });

  it('keeps that exam when the exam step is saved again', () => {
    const saved = checkExam(
      { exams: [{ examId: 'gb-primary-frca', month: null }] },
      catalogue,
      withMyExams,
    );

    expect(saved.exams.map((choice) => choice.examId)).toEqual([
      'gb-primary-frca',
      'us-usmle-step-1',
    ]);
  });

  it('still refuses an onboarding exam outside the chosen countries', () => {
    let error: unknown;
    try {
      checkExam({ exams: [{ examId: 'us-usmle-step-1', month: null }] }, catalogue, gbOnly);
    } catch (caught) {
      error = caught;
    }

    expect((error as { details?: unknown }).details).toEqual([
      { field: 'exams.examId', issue: 'notInYourCountries' },
    ]);
  });
});
