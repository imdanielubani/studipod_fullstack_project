import { ApiError } from '@/lib/api/api-error';

import {
  EXAMS_ERROR_CODES,
  MAX_MY_EXAMS,
  type DirectoryExam,
  type DirectoryExamDetail,
  type ExamFilters,
  type ExamsApi,
  type MyExam,
} from '@/features/examinations/api/contract';

/**
 * In-memory Exam directory and My exams for local development (tests only,
 * never in production builds). Changes live for the page session only, and the account
 * starts preparing for Final FRCA (main exam) and FFICM Final. It follows the backend's
 * rules: at most five exams, the last one can't be removed, and removing the main exam
 * makes the next one the main exam (its exam days are cleared).
 *
 * Test scenarios:
 * - A subject or weak area containing "fail" makes saving fail.
 * - Requesting an exam whose name contains "fail" fails.
 */

const DEFAULT_LATENCY_MS = 500;
const MEDICAL = { id: 'medical', label: 'Medical' };
const COUNTRY_NAMES: Record<string, string> = {
  GB: 'United Kingdom',
  US: 'United States',
  CA: 'Canada',
  AU: 'Australia',
};
const ALL_YEAR = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

type CatalogueEntry = Omit<DirectoryExamDetail, 'isInMyExams' | 'myExam' | 'countryName'>;

const entry = (
  id: string,
  name: string,
  countryCode: string,
  details: Pick<
    CatalogueEntry,
    'organisation' | 'summary' | 'about' | 'covers' | 'usualMonths' | 'preparing' | 'inTimezone'
  >,
): CatalogueEntry => ({
  id,
  name,
  countryCode,
  categoryId: MEDICAL.id,
  categoryName: MEDICAL.label,
  ...details,
});

const CATALOGUE: readonly CatalogueEntry[] = [
  entry('gb-final-frca', 'Final FRCA', 'GB', {
    organisation: 'Royal College of Anaesthetists',
    summary: 'The final anaesthesia exam: written papers and structured oral exams.',
    about:
      'The Final FRCA is the last Royal College of Anaesthetists exam. It has a written paper (MCQ and short answers) and a structured oral exam covering clinical anaesthesia and basic sciences.',
    covers: ['Clinical anaesthesia', 'Pharmacology', 'Physiology', 'Intensive care medicine'],
    usualMonths: [3, 9],
    preparing: 1240,
    inTimezone: 980,
  }),
  entry('gb-fficm-final', 'FFICM Final', 'GB', {
    organisation: 'Faculty of Intensive Care Medicine',
    summary: 'Intensive care medicine fellowship: MCQ and oral exam.',
    about:
      'The FFICM Final is the exit exam of intensive care medicine training. It has a multiple-choice paper followed by an oral exam with structured and clinical scenarios.',
    covers: ['Organ support', 'Sepsis & infection', 'Transfer medicine', 'Applied physiology'],
    usualMonths: [4, 10],
    preparing: 410,
    inTimezone: 362,
  }),
  entry('gb-primary-frca', 'Primary FRCA', 'GB', {
    organisation: 'Royal College of Anaesthetists',
    summary: 'The first anaesthesia exam: MCQ, OSCE and structured oral exam.',
    about:
      'The Primary FRCA is the first of the two Royal College of Anaesthetists exams. It has a multiple-choice paper, followed by an OSCE and a structured oral exam.',
    covers: ['Pharmacology', 'Physiology', 'Physics & clinical measurement', 'Anatomy'],
    usualMonths: [3, 6, 10],
    preparing: 1860,
    inTimezone: 1214,
  }),
  entry('gb-plab-1', 'PLAB 1', 'GB', {
    organisation: 'General Medical Council',
    summary: 'Applied knowledge test for international medical graduates.',
    about:
      'PLAB 1 is a written exam of single best answer questions for doctors who qualified outside the UK.',
    covers: ['Clinical medicine', 'Surgery', 'Paediatrics', 'Ethics & law'],
    usualMonths: [2, 5, 8, 11],
    preparing: 5980,
    inTimezone: 2410,
  }),
  entry('us-usmle-step-1', 'USMLE Step 1', 'US', {
    organisation: 'NBME',
    summary: 'Basic sciences for medical licensing in the United States.',
    about:
      'USMLE Step 1 is the first exam of the United States Medical Licensing Examination. It assesses the basic sciences and how they apply to the practice of medicine.',
    covers: ['Anatomy', 'Biochemistry', 'Microbiology', 'Pathology'],
    usualMonths: ALL_YEAR,
    preparing: 7310,
    inTimezone: 540,
  }),
  entry('ca-mccqe-part-i', 'MCCQE Part I', 'CA', {
    organisation: 'Medical Council of Canada',
    summary: 'Medical knowledge and clinical decision-making.',
    about: 'The MCCQE Part I is a one-day computer-based exam from the Medical Council of Canada.',
    covers: ['Medicine', 'Surgery', 'Psychiatry', 'Population health'],
    usualMonths: [4, 8, 10],
    preparing: 1120,
    inTimezone: 95,
  }),
  entry('au-amc-cat-mcq', 'AMC CAT MCQ', 'AU', {
    organisation: 'Australian Medical Council',
    summary: '',
    about: '',
    covers: [],
    usualMonths: [],
    preparing: 0,
    inTimezone: 0,
  }),
];

type Plan = Pick<MyExam, 'examMonth' | 'examDays' | 'subjects' | 'weakAreas'> & { id: string };

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const fold = (text: string) =>
  text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');

const notFound = (message: string) =>
  new ApiError({ status: 404, code: EXAMS_ERROR_CODES.notFound, message });

/** `latencyMs` sets how long each call takes (tests use 0). */
export function createMockExamsApi({ latencyMs = DEFAULT_LATENCY_MS } = {}): ExamsApi {
  const LATENCY_MS = latencyMs;
  let plans: readonly Plan[] = [
    {
      id: 'gb-final-frca',
      examMonth: '2027-09',
      examDays: ['2027-09-15'],
      subjects: ['Clinical anaesthesia', 'Pharmacology', 'Physics & clinical measurement'],
      weakAreas: ['Physics & clinical measurement'],
    },
    {
      id: 'gb-fficm-final',
      examMonth: '2028-04',
      examDays: [],
      subjects: ['Organ support', 'Transfer medicine'],
      weakAreas: ['Transfer medicine'],
    },
  ];

  const find = (id: string) => CATALOGUE.find((exam) => exam.id === id);
  const toMyExam = (plan: Plan, index: number): MyExam => {
    const exam = find(plan.id);
    if (!exam) throw notFound('This exam isn’t listed.');
    return {
      ...plan,
      name: exam.name,
      countryCode: exam.countryCode,
      countryName: COUNTRY_NAMES[exam.countryCode] ?? exam.countryCode,
      categoryId: exam.categoryId,
      categoryName: exam.categoryName,
      organisation: exam.organisation,
      isPrimary: index === 0,
      isListed: true,
    };
  };
  const myExams = () => plans.map(toMyExam);
  const toDirectory = (exam: CatalogueEntry): DirectoryExam => ({
    id: exam.id,
    name: exam.name,
    countryCode: exam.countryCode,
    countryName: COUNTRY_NAMES[exam.countryCode] ?? exam.countryCode,
    categoryId: exam.categoryId,
    categoryName: exam.categoryName,
    organisation: exam.organisation,
    summary: exam.summary,
    preparing: exam.preparing,
    isInMyExams: plans.some((plan) => plan.id === exam.id),
  });

  return {
    async getFilters(): Promise<ExamFilters> {
      await delay(LATENCY_MS / 2);
      const codes = [...new Set(CATALOGUE.map((exam) => exam.countryCode))];
      return {
        categories: [MEDICAL],
        countries: codes
          .map((code) => ({ code, name: COUNTRY_NAMES[code] ?? code }))
          .sort((a, b) => a.name.localeCompare(b.name, 'en-GB')),
        defaultCategory: MEDICAL.id,
        homeCountry: 'GB',
      };
    },

    async listDirectory({ q, category, country }) {
      await delay(LATENCY_MS);
      const needle = fold(q?.trim() ?? '');
      return CATALOGUE.filter(
        (exam) =>
          (!category || exam.categoryId === category) &&
          (!country || exam.countryCode === country) &&
          (needle === '' ||
            [exam.name, exam.organisation, exam.summary].some((text) =>
              fold(text).includes(needle),
            )),
      ).map(toDirectory);
    },

    async getDirectoryExam(id) {
      await delay(LATENCY_MS);
      const exam = find(id);
      if (!exam) return null;
      const index = plans.findIndex((plan) => plan.id === id);
      const plan = plans[index];
      return {
        ...toDirectory(exam),
        about: exam.about,
        covers: exam.covers,
        usualMonths: exam.usualMonths,
        inTimezone: exam.inTimezone,
        myExam: plan ? toMyExam(plan, index) : null,
      };
    },

    async listMyExams() {
      await delay(LATENCY_MS);
      return myExams();
    },

    async addMyExam(examId) {
      await delay(LATENCY_MS);
      if (!find(examId)) throw notFound('This exam isn’t listed.');
      if (plans.some((plan) => plan.id === examId)) return myExams();
      if (plans.length >= MAX_MY_EXAMS) {
        throw new ApiError({
          status: 422,
          code: EXAMS_ERROR_CODES.limit,
          message: `You can prepare for up to ${MAX_MY_EXAMS} exams. Remove one to add another.`,
          meta: { limit: MAX_MY_EXAMS },
        });
      }
      plans = [
        ...plans,
        { id: examId, examMonth: null, examDays: [], subjects: [], weakAreas: [] },
      ];
      return myExams();
    },

    async removeMyExam(examId) {
      await delay(LATENCY_MS);
      const index = plans.findIndex((plan) => plan.id === examId);
      if (index === -1) throw notFound('This exam isn’t in your exams.');
      if (plans.length === 1) {
        throw new ApiError({
          status: 409,
          code: EXAMS_ERROR_CODES.lastExam,
          message: 'Your only exam can’t be removed.',
        });
      }
      const rest = plans.filter((plan) => plan.id !== examId);
      // The next exam becomes the main one; exam days belonged to the old main exam.
      plans =
        index === 0 ? rest.map((plan, i) => (i === 0 ? { ...plan, examDays: [] } : plan)) : rest;
      return myExams();
    },

    async saveSubjects(examId, { subjects, weakAreas }) {
      await delay(LATENCY_MS);
      const index = plans.findIndex((plan) => plan.id === examId);
      if (index === -1) throw notFound('This exam isn’t in your exams.');
      if ([...subjects, ...weakAreas].some((item) => item.toLowerCase().includes('fail'))) {
        throw new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Try again.' });
      }
      plans = plans.map((plan) =>
        plan.id === examId ? { ...plan, subjects: [...subjects], weakAreas: [...weakAreas] } : plan,
      );
      return myExams()[index] as MyExam;
    },

    async requestExam({ name }) {
      await delay(LATENCY_MS);
      if (name.toLowerCase().includes('fail')) {
        throw new ApiError({ status: 503, code: 'SERVICE_UNAVAILABLE', message: 'Try again.' });
      }
    },
  };
}
