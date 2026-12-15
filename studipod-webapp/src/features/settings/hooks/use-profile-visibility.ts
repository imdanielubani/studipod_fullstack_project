'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { partnersKeys } from '@/features/matching/hooks/use-partners';
import {
  loadOnboardingApi,
  VISIBILITY_OPTIONS,
  type OnboardingProgress,
  type VisibilityAnswer,
} from '@/features/onboarding/api';
import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';
import { sessionsSource } from '@/features/sessions/api';

import type { Privacy } from '../lib/settings-store';

/** The Privacy & visibility choices kept with the onboarding visibility answer. */
export type ProfileVisibility = Pick<
  Privacy,
  | 'visibility'
  | 'showProfession'
  | 'showEducation'
  | 'showExam'
  | 'showAvailability'
  | 'useActivity'
>;

/** What the switches describe: the candidate's own details, as the server words them. */
export type ProfileDetails = {
  /** "Medical doctor"; empty when not chosen. */
  profession: string;
  /** "Postgraduate"; empty when not chosen. */
  education: string;
  /** "Final FRCA · Sep 2027"; empty without an exam. */
  exam: string;
  /** "Final FRCA"; empty without an exam. */
  examName: string;
  /** "15–16 Sep 2027" or "3 days"; empty without study days. */
  studyDays: string;
};

/** Before anything is saved (or when the step was skipped): what the API reads it as. */
export const DEFAULT_VISIBILITY: ProfileVisibility = {
  visibility: 'same-exam',
  showProfession: true,
  showEducation: true,
  showExam: true,
  showAvailability: true,
  useActivity: true,
};

const visibilityAnswerSchema = z.object({
  visibility: z.enum(VISIBILITY_OPTIONS),
  showProfession: z.boolean(),
  showEducationLevel: z.boolean(),
  showExamDate: z.boolean(),
  showAvailability: z.boolean().optional(),
  useActivity: z.boolean().optional(),
});

/** The saved answer as Settings shows it; anything missing or malformed reads as the default. */
export function visibilityOf(answers: OnboardingProgress['answers']): ProfileVisibility {
  const parsed = visibilityAnswerSchema.safeParse(answers.visibility);
  if (!parsed.success) return DEFAULT_VISIBILITY;
  const saved = parsed.data;
  return {
    visibility: saved.visibility,
    showProfession: saved.showProfession,
    showEducation: saved.showEducationLevel,
    showExam: saved.showExamDate,
    showAvailability: saved.showAvailability ?? true,
    useActivity: saved.useActivity ?? true,
  };
}

/** Every choice, in the API's names (the step's four and Settings' two). */
export function answerOf(choices: ProfileVisibility): Required<VisibilityAnswer> {
  return {
    visibility: choices.visibility,
    showProfession: choices.showProfession,
    showEducationLevel: choices.showEducation,
    showExamDate: choices.showExam,
    showAvailability: choices.showAvailability,
    useActivity: choices.useActivity,
  };
}

const SEPARATOR = ' · ';

/**
 * The candidate's details from the server's summaries: "Medical doctor · Postgraduate"
 * names the profession first (when one is chosen) and the education level last.
 */
export function detailsOf(progress: OnboardingProgress): ProfileDetails {
  const { summaries, answers } = progress;
  const parts = (summaries.profession ?? '').split(SEPARATOR).filter(Boolean);
  const hasLevel = Boolean(answers.profession?.educationLevelId);
  const hasJob = Boolean(answers.profession?.professionId) && parts.length > (hasLevel ? 1 : 0);
  const exam = summaries.exam ?? '';
  const hasExam = (answers.exam?.exams.length ?? 0) > 0;
  return {
    profession: hasJob ? (parts[0] ?? '') : '',
    education: hasLevel ? (parts.at(-1) ?? '') : '',
    exam: hasExam ? exam : '',
    examName: hasExam ? (exam.split(SEPARATOR)[0] ?? '') : '',
    studyDays: summaries['exam-days'] ?? '',
  };
}

export type ProfileVisibilityState =
  | { isLive: false }
  | {
      isLive: true;
      status: 'loading' | 'error' | 'ready';
      choices: ProfileVisibility;
      details: ProfileDetails | null;
      retry: () => void;
      /** Saves every choice with `change` applied; false when it couldn't (it goes back). */
      save: (change: Partial<ProfileVisibility>) => Promise<boolean>;
    };

/**
 * Who can find you and what your profile shows, kept by the API with the onboarding
 * visibility answer (`GET /onboarding`, `PUT /onboarding/steps/visibility`): each change
 * sends every choice, shows at once, and goes back if it can't be saved. Find partners
 * loads again after a change, since what it may show has changed. With the built-in sample
 * there is no API: Settings keeps the choices itself (`isLive: false`).
 */
export function useProfileVisibility(): ProfileVisibilityState {
  const isLive = sessionsSource() !== 'sample';
  const queryClient = useQueryClient();
  // The same query as onboarding and Availability (one cache), only when there is an API.
  const progress = useQuery({
    queryKey: onboardingKeys.progress,
    queryFn: async () => (await loadOnboardingApi()).getProgress(),
    enabled: isLive,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
    retry: 1,
  });
  const mutation = useMutation({
    mutationFn: async (answer: VisibilityAnswer) =>
      (await loadOnboardingApi()).saveStep('visibility', answer),
    onError: () => {
      // Another change may have been saved meanwhile: show what the server has.
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.progress });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(onboardingKeys.progress, saved);
      void queryClient.invalidateQueries({ queryKey: partnersKeys.all });
    },
  });

  if (!isLive) return { isLive: false };
  const data = progress.data;
  const choices = data ? visibilityOf(data.answers) : DEFAULT_VISIBILITY;
  return {
    isLive: true,
    status: data ? 'ready' : progress.isError ? 'error' : 'loading',
    choices,
    details: data ? detailsOf(data) : null,
    retry: () => void progress.refetch(),
    save: async (change) => {
      // Never send defaults over choices that haven't loaded.
      const current = queryClient.getQueryData<OnboardingProgress>(onboardingKeys.progress);
      if (!current) return false;
      const next = answerOf({ ...visibilityOf(current.answers), ...change });
      // The change shows straight away (a load still on its way would overwrite it).
      void queryClient.cancelQueries({ queryKey: onboardingKeys.progress });
      queryClient.setQueryData<OnboardingProgress>(onboardingKeys.progress, {
        ...current,
        answers: { ...current.answers, visibility: next },
      });
      try {
        await mutation.mutateAsync(next);
        return true;
      } catch {
        // Goes back; onError then loads what the server has, in case another change saved.
        queryClient.setQueryData(onboardingKeys.progress, current);
        return false;
      }
    },
  };
}
