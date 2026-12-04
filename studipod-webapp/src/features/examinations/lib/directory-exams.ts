import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

/**
 * Sample Exam directory for the UI (design 13B · Exam Directory). Nothing here comes from or
 * goes to the server: the catalogue, the counts and "In My exams" are fixed sample data.
 */

/** The field an exam belongs to. The filter starts on the candidate's own (Medical). */
export const EXAM_CATEGORIES = ['medical', 'tech', 'art', 'law', 'business'] as const;
export type ExamCategory = (typeof EXAM_CATEGORIES)[number];
export type CategoryFilter = ExamCategory | 'all';
export const DEFAULT_CATEGORY: CategoryFilter = 'medical';

/** Countries with listed exams, in the order the Country filter shows them. */
export const DIRECTORY_COUNTRIES = ['GB', 'US', 'CA', 'AU'] as const;
export type DirectoryCountry = (typeof DIRECTORY_COUNTRIES)[number];
export type CountryFilter = DirectoryCountry | 'all';

export type DirectoryExam = {
  id: string;
  name: string;
  category: ExamCategory;
  /** The body that sets the exam. */
  organisation: string;
  country: DirectoryCountry;
  /** One line for the card. */
  summary: string;
  /** "About this exam" on the detail page. */
  about: string;
  /** "What it covers": subjects from the official syllabus. */
  covers: readonly string[];
  /** Candidates preparing on StudiPod. */
  preparing: number;
  /** Of those, how many are in or near the viewer's timezone. */
  inTimezone: number;
  /** Months it is usually sat, e.g. ['Mar', 'Jun', 'Oct']. */
  usualMonths: readonly string[];
};

const exam = (entry: DirectoryExam): DirectoryExam => entry;

export const DIRECTORY_EXAMS: readonly DirectoryExam[] = [
  exam({
    id: 'final-frca',
    name: 'Final FRCA',
    category: 'medical',
    organisation: 'Royal College of Anaesthetists',
    country: 'GB',
    summary: 'The final anaesthesia exam: written papers and structured oral exams.',
    about:
      'The Final FRCA is the last Royal College of Anaesthetists exam. It has a written paper (MCQ and short answers) and a structured oral exam covering clinical anaesthesia and basic sciences.',
    covers: [
      'Clinical anaesthesia',
      'Pharmacology',
      'Physiology',
      'Physics & clinical measurement',
      'Intensive care medicine',
      'Paediatric anaesthesia',
      'Obstetric anaesthesia',
      'Pain medicine',
    ],
    preparing: 1240,
    inTimezone: 980,
    usualMonths: ['Mar', 'Sep'],
  }),
  exam({
    id: 'fficm-final',
    name: 'FFICM Final',
    category: 'medical',
    organisation: 'Faculty of Intensive Care Medicine',
    country: 'GB',
    summary: 'Intensive care medicine fellowship: MCQ and oral exam.',
    about:
      'The FFICM Final is the exit exam of intensive care medicine training. It has a multiple-choice paper followed by an oral exam with structured and clinical scenarios.',
    covers: [
      'Organ support',
      'Sepsis & infection',
      'Transfer medicine',
      'Applied physiology',
      'Ethics & end-of-life care',
    ],
    preparing: 410,
    inTimezone: 362,
    usualMonths: ['Apr', 'Oct'],
  }),
  exam({
    id: 'primary-frca',
    name: 'Primary FRCA',
    category: 'medical',
    organisation: 'Royal College of Anaesthetists',
    country: 'GB',
    summary: 'The first anaesthesia exam: MCQ, OSCE and structured oral exam.',
    about:
      'The Primary FRCA is the first of the two Royal College of Anaesthetists exams. It has a multiple-choice paper, followed by an OSCE and a structured oral exam. Most candidates sit it during core training.',
    covers: [
      'Pharmacology',
      'Physiology',
      'Physics & clinical measurement',
      'Clinical anaesthesia',
      'Anatomy',
      'Statistics',
    ],
    preparing: 1860,
    inTimezone: 1214,
    usualMonths: ['Mar', 'Jun', 'Oct'],
  }),
  exam({
    id: 'mrcp-uk-part-1',
    name: 'MRCP (UK) Part 1',
    category: 'medical',
    organisation: 'Royal College of Physicians',
    country: 'GB',
    summary: 'Best-of-five questions across general medicine.',
    about:
      'MRCP (UK) Part 1 is the first written exam of the Membership of the Royal Colleges of Physicians. It tests the knowledge of medicine and basic sciences behind clinical practice.',
    covers: [
      'Cardiology',
      'Respiratory medicine',
      'Gastroenterology',
      'Neurology',
      'Clinical sciences',
    ],
    preparing: 3420,
    inTimezone: 2160,
    usualMonths: ['Jan', 'May', 'Aug'],
  }),
  exam({
    id: 'mrcs-part-a',
    name: 'MRCS Part A',
    category: 'medical',
    organisation: 'Royal College of Surgeons',
    country: 'GB',
    summary: 'Applied basic sciences and principles of surgery.',
    about:
      'MRCS Part A is the written part of the Membership of the Royal College of Surgeons. It covers the applied basic sciences and the principles of surgery in general.',
    covers: ['Applied anatomy', 'Physiology', 'Pathology', 'Principles of surgery'],
    preparing: 2105,
    inTimezone: 1380,
    usualMonths: ['Jan', 'Apr', 'Sep'],
  }),
  exam({
    id: 'plab-1',
    name: 'PLAB 1',
    category: 'medical',
    organisation: 'General Medical Council',
    country: 'GB',
    summary: 'Applied knowledge test for international medical graduates.',
    about:
      'PLAB 1 is a written exam of single best answer questions for doctors who qualified outside the UK. It checks that candidates can apply their knowledge to the care of patients.',
    covers: [
      'Clinical medicine',
      'Surgery',
      'Obstetrics & gynaecology',
      'Paediatrics',
      'Ethics & law',
    ],
    preparing: 5980,
    inTimezone: 2410,
    usualMonths: ['Feb', 'May', 'Aug', 'Nov'],
  }),
  exam({
    id: 'mrcog-part-1',
    name: 'MRCOG Part 1',
    category: 'medical',
    organisation: 'Royal College of Obstetricians and Gynaecologists',
    country: 'GB',
    summary: 'Basic and clinical sciences for obstetrics and gynaecology.',
    about:
      'MRCOG Part 1 is the first exam of the Membership of the Royal College of Obstetricians and Gynaecologists. It tests the basic and clinical sciences behind the specialty.',
    covers: ['Anatomy', 'Embryology', 'Endocrinology', 'Pharmacology', 'Biostatistics'],
    preparing: 960,
    inTimezone: 610,
    usualMonths: ['Jan', 'Jul'],
  }),
  exam({
    id: 'usmle-step-1',
    name: 'USMLE Step 1',
    category: 'medical',
    organisation: 'NBME',
    country: 'US',
    summary: 'Basic sciences for medical licensing in the United States.',
    about:
      'USMLE Step 1 is the first exam of the United States Medical Licensing Examination. It assesses the basic sciences and how they apply to the practice of medicine.',
    covers: ['Anatomy', 'Biochemistry', 'Microbiology', 'Pathology', 'Pharmacology'],
    preparing: 7310,
    inTimezone: 540,
    usualMonths: ['All year'],
  }),
  exam({
    id: 'mccqe-part-1',
    name: 'MCCQE Part I',
    category: 'medical',
    organisation: 'Medical Council of Canada',
    country: 'CA',
    summary: 'Medical knowledge and clinical decision-making.',
    about:
      'The MCCQE Part I is a one-day computer-based exam from the Medical Council of Canada. It assesses medical knowledge and clinical decision-making.',
    covers: ['Medicine', 'Surgery', 'Paediatrics', 'Psychiatry', 'Population health'],
    preparing: 1120,
    inTimezone: 95,
    usualMonths: ['Apr', 'Aug', 'Oct'],
  }),
  exam({
    id: 'amc-cat-mcq',
    name: 'AMC CAT MCQ',
    category: 'medical',
    organisation: 'Australian Medical Council',
    country: 'AU',
    summary: 'Computer-adaptive MCQ for overseas-trained doctors.',
    about:
      'The AMC CAT MCQ is a computer-adaptive multiple-choice exam for doctors who trained outside Australia. It covers the principles and practice of medicine across the main disciplines.',
    covers: [
      'Adult health',
      'Child health',
      'Women’s health',
      'Mental health',
      'Population health',
    ],
    preparing: 2640,
    inTimezone: 120,
    usualMonths: ['Feb', 'May', 'Aug', 'Nov'],
  }),
];

/** Exams already in My exams in the sample account (design: Final FRCA and FFICM Final). */
export const SAMPLE_MY_EXAM_IDS: readonly string[] = ['final-frca', 'fficm-final'];

/** The exam a `?preview=added` page has just added (design "Added to My exams (toast)"). */
export const SAMPLE_ADDED_EXAM_ID = 'primary-frca';

export const DIRECTORY_PREVIEWS = ['default', 'added', 'loading', 'error'] as const;
export type DirectoryPreview = (typeof DIRECTORY_PREVIEWS)[number];

const isOneOf = <T extends string>(list: readonly T[], value: unknown): value is T =>
  typeof value === 'string' && (list as readonly string[]).includes(value);

export function parseDirectoryPreview(value: unknown): DirectoryPreview {
  return isOneOf(DIRECTORY_PREVIEWS, value) ? value : 'default';
}

export function parseCategory(value: unknown): CategoryFilter {
  if (value === 'all') return 'all';
  return isOneOf(EXAM_CATEGORIES, value) ? value : DEFAULT_CATEGORY;
}

export function parseCountry(value: unknown): CountryFilter {
  return isOneOf(DIRECTORY_COUNTRIES, value) ? value : 'all';
}

/** Search text from the URL: one string, trimmed of nothing (the field shows it as typed). */
export function parseQuery(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, MAX_QUERY_LENGTH) : '';
}

export const MAX_QUERY_LENGTH = 100;

export type DirectoryFilters = {
  query: string;
  category: CategoryFilter;
  country: CountryFilter;
};

function normalise(text: string): string {
  return text
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '');
}

/** Exams in the category and country whose name, body or summary contains the search. */
export function filterDirectory(
  exams: readonly DirectoryExam[],
  { query, category, country }: DirectoryFilters,
): DirectoryExam[] {
  const needle = normalise(query.trim());
  return exams.filter(
    (entry) =>
      (category === 'all' || entry.category === category) &&
      (country === 'all' || entry.country === country) &&
      (needle === '' ||
        [entry.name, entry.organisation, entry.summary].some((text) =>
          normalise(text).includes(needle),
        )),
  );
}

export function findDirectoryExam(id: string): DirectoryExam | null {
  return DIRECTORY_EXAMS.find((entry) => entry.id === id) ?? null;
}

/** `/exams/primary-frca`. */
export function directoryExamHref(id: string): Route {
  return `${SHELL_ROUTES.examDirectory}/${encodeURIComponent(id)}` as Route;
}

/**
 * `/exams?q=MRC&category=all&country=GB` for the current filters. Defaults are left out, so
 * the plain directory stays `/exams`.
 */
export function directorySearch({ query, category, country }: DirectoryFilters): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (category !== DEFAULT_CATEGORY) params.set('category', category);
  if (country !== 'all') params.set('country', country);
  const search = params.toString();
  return search ? `?${search}` : '';
}
