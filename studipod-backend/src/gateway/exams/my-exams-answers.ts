import { checkSubjects } from '../onboarding/onboarding-answers';
import type { ExamChoice, OnboardingAnswers, SubjectsAnswer } from '../onboarding/onboarding.types';
import { MAX_MY_EXAMS } from './exams.constants';
import { examNotFound, lastExam, myExamsLimit } from './exams.errors';

// My exams is the candidate's onboarding exam answer: the first exam is the main one, its
// subjects are the `subjects` answer (onboarding step 5) and its exam days the `exam-days`
// answer (step 7). Exams after the first keep their own subjects on their choice. These
// functions return the next state and never change the one they are given.

export interface MyExamsState {
  readonly answers: OnboardingAnswers;
  readonly completedSteps: readonly string[];
  readonly answeredSteps: readonly string[];
}

/** A copy without the given keys. */
function omit<T extends object, K extends keyof T>(value: T, ...keys: K[]): Omit<T, K> {
  const copy: Partial<T> = { ...value };
  for (const key of keys) delete copy[key];
  return copy as Omit<T, K>;
}

const withStep = (steps: readonly string[], step: string): string[] =>
  steps.includes(step) ? [...steps] : [...steps, step];
const withoutStep = (steps: readonly string[], step: string): string[] =>
  steps.filter((item) => item !== step);

export const myExamChoices = (answers: OnboardingAnswers): readonly ExamChoice[] =>
  answers.exam?.exams ?? [];

/** Adds an exam at the end. Already there: nothing changes (adding twice is harmless). */
export function addExam(state: MyExamsState, examId: string): MyExamsState {
  const exams = myExamChoices(state.answers);
  if (exams.some((choice) => choice.examId === examId)) return state;
  if (exams.length >= MAX_MY_EXAMS) throw myExamsLimit();
  return {
    answers: {
      ...state.answers,
      exam: { ...state.answers.exam, exams: [...exams, { examId, month: null }] },
    },
    completedSteps: withStep(state.completedSteps, 'exam'),
    answeredSteps: withStep(state.answeredSteps, 'exam'),
  };
}

/**
 * Removes an exam with everything that belongs to it; the last one can't be removed.
 * Removing the main exam makes the next one main: its own subjects become the `subjects`
 * answer, and the exam days (the days the old main exam is sat) are deleted.
 */
export function removeExam(state: MyExamsState, examId: string): MyExamsState {
  const exams = myExamChoices(state.answers);
  const index = exams.findIndex((choice) => choice.examId === examId);
  if (index === -1) throw examNotFound('This exam isn’t in your exams.');
  if (exams.length <= 1) throw lastExam();
  const remaining = exams.filter((choice) => choice.examId !== examId);
  if (index > 0) {
    return {
      ...state,
      answers: { ...state.answers, exam: { ...state.answers.exam, exams: remaining } },
    };
  }

  const [next, ...others] = remaining as [ExamChoice, ...ExamChoice[]];
  const { subjects = [], weakAreas = [], ...promoted } = next;
  const answers = omit(state.answers, 'subjects', 'exam-days');
  const hasSubjects = subjects.length > 0 || weakAreas.length > 0;
  let answeredSteps = withoutStep(state.answeredSteps, 'exam-days');
  answeredSteps = hasSubjects
    ? withStep(answeredSteps, 'subjects')
    : withoutStep(answeredSteps, 'subjects');
  return {
    answers: {
      ...answers,
      exam: { ...state.answers.exam, exams: [promoted, ...others] },
      ...(hasSubjects ? { subjects: { subjects: [...subjects], weakAreas: [...weakAreas] } } : {}),
    },
    completedSteps: [...state.completedSteps],
    answeredSteps,
  };
}

/**
 * Saves an exam's subjects and weak areas (normalised as onboarding step 5 does). The main
 * exam's are the `subjects` answer; clearing both lists removes that answer.
 */
export function saveExamSubjects(
  state: MyExamsState,
  examId: string,
  input: SubjectsAnswer,
): MyExamsState {
  const exams = myExamChoices(state.answers);
  const index = exams.findIndex((choice) => choice.examId === examId);
  if (index === -1) throw examNotFound('This exam isn’t in your exams.');
  const { subjects, weakAreas } = checkSubjects(input);
  const isEmpty = subjects.length === 0 && weakAreas.length === 0;

  if (index === 0) {
    const answers = omit(state.answers, 'subjects');
    return {
      answers: isEmpty ? answers : { ...answers, subjects: { subjects, weakAreas } },
      completedSteps: withStep(state.completedSteps, 'subjects'),
      answeredSteps: isEmpty
        ? withoutStep(state.answeredSteps, 'subjects')
        : withStep(state.answeredSteps, 'subjects'),
    };
  }

  const updated = exams.map((choice, position) => {
    if (position !== index) return choice;
    const plain = omit(choice, 'subjects', 'weakAreas');
    return {
      ...plain,
      ...(subjects.length > 0 ? { subjects } : {}),
      ...(weakAreas.length > 0 ? { weakAreas } : {}),
    };
  });
  return {
    ...state,
    answers: { ...state.answers, exam: { ...state.answers.exam, exams: updated } },
  };
}

/** An exam's subjects and weak areas, wherever they are kept. */
export function subjectsOf(
  answers: OnboardingAnswers,
  choice: ExamChoice,
  isPrimary: boolean,
): SubjectsAnswer {
  if (isPrimary) {
    return {
      subjects: answers.subjects?.subjects ?? [],
      weakAreas: answers.subjects?.weakAreas ?? [],
    };
  }
  return { subjects: choice.subjects ?? [], weakAreas: choice.weakAreas ?? [] };
}
