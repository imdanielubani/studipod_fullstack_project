import type { CategorisedExam } from '@/features/matching-management/api/contract';

/**
 * Test-only exams for the matching mock, with their Exam directory
 * category. Exams without a category only ever match themselves.
 */
const ANAESTHETICS = 'Anaesthetics';
const MEDICAL_LICENSING = 'Medical licensing';
const NURSING = 'Nursing and midwifery';

export const EXAMS = {
  finalFrca: { id: 'final-frca', name: 'Final FRCA', category: ANAESTHETICS },
  primaryFrca: { id: 'primary-frca', name: 'Primary FRCA', category: ANAESTHETICS },
  plab1: { id: 'plab-1', name: 'PLAB 1', category: MEDICAL_LICENSING },
  nmcCbt: { id: 'nmc-cbt', name: 'NMC CBT', category: NURSING },
  ielts: { id: 'ielts-academic', name: 'IELTS Academic', category: null },
} as const satisfies Record<string, CategorisedExam>;

/** [name, category] for the extra exams a very busy candidate prepares for. */
const MORE_EXAMS: ReadonlyArray<[string, string | null]> = [
  ['PLAB 2', MEDICAL_LICENSING],
  ['USMLE Step 1', MEDICAL_LICENSING],
  ['USMLE Step 2 CK', MEDICAL_LICENSING],
  ['USMLE Step 3', MEDICAL_LICENSING],
  ['AMC MCQ', MEDICAL_LICENSING],
  ['AMC Clinical', MEDICAL_LICENSING],
  ['MCCQE Part 1', MEDICAL_LICENSING],
  ['NMC OSCE', NURSING],
  ['NCLEX-RN', NURSING],
  ['MRCP Part 1', 'Internal medicine'],
  ['MRCP Part 2', 'Internal medicine'],
  ['MRCP PACES', 'Internal medicine'],
  ['MRCS Part A', 'Surgery'],
  ['MRCS Part B', 'Surgery'],
  ['FRCS General Surgery', 'Surgery'],
  ['MRCOG Part 1', 'Obstetrics and gynaecology'],
  ['MRCOG Part 2', 'Obstetrics and gynaecology'],
  ['MRCOG Part 3', 'Obstetrics and gynaecology'],
  ['MRCPCH Theory', 'Paediatrics'],
  ['MRCPCH Clinical', 'Paediatrics'],
  ['MRCPsych Paper A', 'Psychiatry'],
  ['MRCPsych Paper B', 'Psychiatry'],
  ['MRCGP AKT', 'General practice'],
  ['MRCGP SCA', 'General practice'],
  ['FRCR Part 1', 'Radiology'],
  ['FRCR Part 2A', 'Radiology'],
  ['MRCEM Primary', 'Emergency medicine'],
  ['MRCEM SBA', 'Emergency medicine'],
  ['FRCOphth Part 1', 'Ophthalmology'],
  ['DRCOG', 'Obstetrics and gynaecology'],
  ['European Diploma in Anaesthesiology', ANAESTHETICS],
  ['OET Medicine', null],
  ['OET Nursing', null],
  ['TOEFL iBT', null],
];

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

/**
 * 37 exams: Primary FRCA (related to Final FRCA, but not the same), PLAB 1, IELTS
 * Academic and the list above. Long enough to check that every exam list collapses.
 */
export const MANY_EXAMS: readonly CategorisedExam[] = [
  EXAMS.primaryFrca,
  EXAMS.plab1,
  EXAMS.ielts,
  ...MORE_EXAMS.map(([name, category]) => ({ id: slug(name), name, category })),
];
