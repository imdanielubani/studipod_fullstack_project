import type { ResourceFileTypeName } from './resources.constants';

// The StudiPod team study documents every Resource library starts with. The files are
// written by prisma/seed/resources/generate-seed-resources.ts into prisma/seed-assets/resources/
// and committed. Each is for a catalogue exam or a whole exam category from the catalogue
// seed migration; one whose exam or category is missing is skipped.

export interface ResourceSeed {
  /** Stable, stored on the row, so seeding is idempotent. */
  readonly key: string;
  readonly file: string;
  readonly type: ResourceFileTypeName;
  readonly title: string;
  readonly description: string;
  readonly examId?: string;
  readonly categoryId?: string;
}

export const RESOURCE_SEED_DIR = ['prisma', 'seed-assets', 'resources'] as const;

export const RESOURCE_SEEDS: readonly ResourceSeed[] = [
  {
    key: 'plab-1-high-yield-checklist',
    file: 'plab-1-high-yield-revision-checklist.pdf',
    type: 'pdf',
    title: 'PLAB 1 High Yield Revision Checklist',
    description:
      'A topic by topic checklist for the last four weeks before PLAB 1: emergencies to manage first time, chronic disease thresholds, ethics and law, and practice questions with answers.',
    examId: 'gb-plab-1',
  },
  {
    key: 'usmle-step-1-cardiovascular-physiology',
    file: 'usmle-step-1-cardiovascular-physiology-summary.docx',
    type: 'docx',
    title: 'USMLE Step 1 Cardiovascular Physiology Summary',
    description:
      'The cardiovascular equations, pressure volume loops and reflexes Step 1 asks about most, with worked practice questions.',
    examId: 'us-usmle-step-1',
  },
  {
    key: 'nclex-rn-medication-safety',
    file: 'nclex-rn-medication-safety-and-dosage-calculations.pptx',
    type: 'pptx',
    title: 'NCLEX RN Medication Safety and Dosage Calculations',
    description:
      'Slides on the rights of medication administration, high alert medications and dosage calculations, with worked examples and practice questions.',
    examId: 'us-nclex-rn',
  },
  {
    key: 'nmcn-nursing-fundamentals-questions',
    file: 'nursing-fundamentals-practice-questions-with-answers.pdf',
    type: 'pdf',
    title: 'Nursing Fundamentals Practice Questions with Answers',
    description:
      'Practice questions with answers on infection prevention, vital signs, safe care, positioning, communication and documentation.',
    examId: 'ng-nmcn-licensure',
  },
  {
    key: 'final-frca-difficult-airway',
    file: 'final-frca-difficult-airway-quick-reference.pdf',
    type: 'pdf',
    title: 'Final FRCA Difficult Airway Quick Reference',
    description:
      'Predicting a difficult airway, planning before induction and the stepwise approach from Plan A to front of neck access, with practice questions.',
    examId: 'gb-final-frca',
  },
  {
    key: 'mrcp-part-1-acid-base',
    file: 'mrcp-part-1-acid-base-interpretation-guide.docx',
    type: 'docx',
    title: 'MRCP Part 1 Acid Base Interpretation Guide',
    description:
      'Normal values, a five step method for blood gases, causes to remember and worked examples with the anion gap.',
    examId: 'gb-mrcp-uk-part-1',
  },
  {
    key: 'health-twelve-week-study-plan',
    file: 'twelve-week-study-planning-toolkit.pptx',
    type: 'pptx',
    title: 'Twelve Week Study Planning Toolkit',
    description:
      'A twelve week plan for any health licensing exam: covering the syllabus, timed practice, full mocks, spaced repetition and working with a study partner.',
    categoryId: 'health',
  },
  {
    key: 'mdcn-sepsis-first-hour',
    file: 'sepsis-recognition-and-first-hour-management.docx',
    type: 'docx',
    title: 'Sepsis Recognition and First Hour Management',
    description:
      'Definitions, red flags to screen for, the first hour bundle and practice questions on sepsis and septic shock.',
    examId: 'ng-mdcn-assessment',
  },
  {
    key: 'usmle-step-2-ecg-patterns',
    file: 'common-ecg-patterns-revision-slides.pptx',
    type: 'pptx',
    title: 'Common ECG Patterns Revision Slides',
    description:
      'A systematic way to read an ECG, then rhythm, ischaemia and electrolyte patterns, with practice questions.',
    examId: 'us-usmle-step-2-ck',
  },
  {
    key: 'sqe1-contract-law-essentials',
    file: 'sqe1-contract-law-essentials.pdf',
    type: 'pdf',
    title: 'SQE1 Contract Law Essentials',
    description:
      'Formation, terms, vitiating factors and remedies in the contract law of England and Wales, with the leading cases and practice questions.',
    examId: 'gb-sqe1',
  },
];
