import { ApiException } from '../../common/exceptions/api.exception';
import type { OnboardingAnswers } from '../onboarding/onboarding.types';
import { MAX_MY_EXAMS } from './exams.constants';
import {
  addExam,
  removeExam,
  saveExamSubjects,
  subjectsOf,
  type MyExamsState,
} from './my-exams-answers';

const DAYS = {
  days: [{ date: '2027-09-15', slot: 'morning' as const, start: '06:00', end: '12:00' }],
};

function state(
  answers: OnboardingAnswers,
  answered = ['exam', 'subjects', 'exam-days'],
): MyExamsState {
  return { answers, completedSteps: ['welcome', 'location', ...answered], answeredSteps: answered };
}

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof ApiException ? error.code : 'other';
  }
  return undefined;
}

const TWO: OnboardingAnswers = {
  exam: {
    exams: [
      { examId: 'gb-final-frca', month: '2027-09' },
      { examId: 'gb-fficm-final', month: null, subjects: ['Sepsis'], weakAreas: ['Ventilation'] },
    ],
  },
  subjects: { subjects: ['Pharmacology'], weakAreas: ['Physics'] },
  'exam-days': DAYS,
};

describe('addExam', () => {
  it('adds the exam at the end without a month and leaves the input unchanged', () => {
    const before = state({ exam: { exams: [{ examId: 'gb-final-frca', month: '2027-09' }] } });
    const after = addExam(before, 'gb-plab-1');
    expect(after.answers.exam?.exams).toEqual([
      { examId: 'gb-final-frca', month: '2027-09' },
      { examId: 'gb-plab-1', month: null },
    ]);
    expect(before.answers.exam?.exams).toHaveLength(1);
  });

  it('returns the same state when the exam is already there', () => {
    const before = state(TWO);
    expect(addExam(before, 'gb-fficm-final')).toBe(before);
  });

  it('marks the exam step answered for a candidate with no exam yet', () => {
    const after = addExam(state({}, []), 'gb-plab-1');
    expect(after.answeredSteps).toContain('exam');
    expect(after.completedSteps).toContain('exam');
  });

  it(`adds a ${MAX_MY_EXAMS}th exam`, () => {
    const exams = Array.from({ length: MAX_MY_EXAMS - 1 }, (_, n) => ({
      examId: `e${n}`,
      month: null,
    }));
    const after = addExam(state({ exam: { exams } }), 'gb-plab-1');
    expect(after.answers.exam?.exams).toHaveLength(MAX_MY_EXAMS);
  });

  it(`refuses a ${MAX_MY_EXAMS + 1}th exam`, () => {
    const exams = Array.from({ length: MAX_MY_EXAMS }, (_, n) => ({
      examId: `e${n}`,
      month: null,
    }));
    expect(codeOf(() => addExam(state({ exam: { exams } }), 'gb-plab-1'))).toBe('MY_EXAMS_LIMIT');
  });
});

describe('removeExam', () => {
  it('removes a second exam with its own subjects, keeping the main exam’s answers', () => {
    const after = removeExam(state(TWO), 'gb-fficm-final');
    expect(after.answers.exam?.exams).toEqual([{ examId: 'gb-final-frca', month: '2027-09' }]);
    expect(after.answers.subjects).toEqual(TWO.subjects);
    expect(after.answers['exam-days']).toEqual(DAYS);
    expect(after.answeredSteps).toEqual(['exam', 'subjects', 'exam-days']);
  });

  it('promotes the next exam when the main one is removed: its subjects, no exam days', () => {
    const after = removeExam(state(TWO), 'gb-final-frca');
    expect(after.answers.exam?.exams).toEqual([{ examId: 'gb-fficm-final', month: null }]);
    expect(after.answers.subjects).toEqual({ subjects: ['Sepsis'], weakAreas: ['Ventilation'] });
    expect(after.answers['exam-days']).toBeUndefined();
    expect(after.answeredSteps).toEqual(['exam', 'subjects']);
  });

  it('drops the subjects answer when the promoted exam has none', () => {
    const answers: OnboardingAnswers = {
      ...TWO,
      exam: {
        exams: [
          { examId: 'gb-final-frca', month: null },
          { examId: 'gb-plab-1', month: null },
        ],
      },
    };
    const after = removeExam(state(answers), 'gb-final-frca');
    expect(after.answers.subjects).toBeUndefined();
    expect(after.answeredSteps).toEqual(['exam']);
  });

  it('refuses the last exam and an exam the candidate does not have', () => {
    const one = state({ exam: { exams: [{ examId: 'gb-final-frca', month: null }] } });
    expect(codeOf(() => removeExam(one, 'gb-final-frca'))).toBe('MY_EXAMS_LAST_EXAM');
    expect(codeOf(() => removeExam(state(TWO), 'gb-plab-1'))).toBe('NOT_FOUND');
  });
});

describe('saveExamSubjects', () => {
  it('saves the main exam’s lists as the subjects answer, without duplicates', () => {
    const after = saveExamSubjects(state(TWO), 'gb-final-frca', {
      subjects: ['Physiology', 'physiology', 'Anatomy'],
      weakAreas: [],
    });
    expect(after.answers.subjects).toEqual({ subjects: ['Physiology', 'Anatomy'], weakAreas: [] });
  });

  it('removes the subjects answer when both lists are cleared', () => {
    const after = saveExamSubjects(state(TWO), 'gb-final-frca', { subjects: [], weakAreas: [] });
    expect(after.answers.subjects).toBeUndefined();
    expect(after.answeredSteps).not.toContain('subjects');
  });

  it('keeps another exam’s lists on its own choice', () => {
    const after = saveExamSubjects(state(TWO), 'gb-fficm-final', {
      subjects: ['Renal'],
      weakAreas: [],
    });
    const second = after.answers.exam?.exams[1];
    expect(second).toEqual({ examId: 'gb-fficm-final', month: null, subjects: ['Renal'] });
    expect(after.answers.subjects).toEqual(TWO.subjects);
    expect(subjectsOf(after.answers, second!, false)).toEqual({
      subjects: ['Renal'],
      weakAreas: [],
    });
  });

  it('refuses an exam the candidate does not have', () => {
    expect(
      codeOf(() => saveExamSubjects(state(TWO), 'gb-plab-1', { subjects: [], weakAreas: [] })),
    ).toBe('NOT_FOUND');
  });
});
