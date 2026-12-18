'use client';

import {
  keepPreviousData,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';

import { onboardingKeys } from '@/features/onboarding/hooks/use-onboarding';

import {
  loadExamsApi,
  type DirectoryExam,
  type DirectoryQuery,
  type ExamRequestInput,
  type MyExam,
  type SubjectsInput,
} from '../api';
import { useRecentlyAdded } from '../lib/recently-added';

export const examsKeys = {
  all: ['exams'] as const,
  filters: ['exams', 'filters'] as const,
  directory: (query: DirectoryQuery) => ['exams', 'directory', query] as const,
  directoryExam: (id: string) => ['exams', 'directory-exam', id] as const,
  myExams: ['exams', 'mine'] as const,
};

const STALE_MS = 30_000;

/** Categories and countries for the directory's filters, and where they start. */
export function examFiltersOptions() {
  return queryOptions({
    queryKey: examsKeys.filters,
    queryFn: async () => (await loadExamsApi()).getFilters(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useExamFilters() {
  return useQuery(examFiltersOptions());
}

/** The directory for a search and filters. The previous list stays while the next loads. */
export function useDirectory(query: DirectoryQuery, enabled = true) {
  return useQuery({
    queryKey: examsKeys.directory(query),
    queryFn: async () => (await loadExamsApi()).listDirectory(query),
    placeholderData: keepPreviousData,
    staleTime: STALE_MS,
    retry: 1,
    enabled,
  });
}

/** An exam's directory page; null when it isn't listed. */
export function useDirectoryExam(id: string) {
  return useQuery({
    queryKey: examsKeys.directoryExam(id),
    queryFn: async () => (await loadExamsApi()).getDirectoryExam(id),
    staleTime: STALE_MS,
    retry: 1,
  });
}

/** The exams the candidate is preparing for; the first is the main one. */
export function myExamsOptions() {
  return queryOptions({
    queryKey: examsKeys.myExams,
    queryFn: async () => (await loadExamsApi()).listMyExams(),
    staleTime: STALE_MS,
    retry: 1,
  });
}

export function useMyExams() {
  return useQuery(myExamsOptions());
}

/**
 * After My exams changed: keep the new list, mark the directory's cards at once, then
 * refresh everything that counts or shows these exams (directory, exam pages, onboarding
 * answers, which hold the same exams).
 */
function useMyExamsChanged() {
  const queryClient = useQueryClient();
  return async (exams: MyExam[]) => {
    queryClient.setQueryData(examsKeys.myExams, exams);
    const ids = new Set(exams.map((exam) => exam.id));
    queryClient.setQueriesData<DirectoryExam[]>({ queryKey: ['exams', 'directory'] }, (list) =>
      list?.map((exam) => ({ ...exam, isInMyExams: ids.has(exam.id) })),
    );
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['exams', 'directory'] }),
      queryClient.invalidateQueries({ queryKey: ['exams', 'directory-exam'] }),
      queryClient.invalidateQueries({ queryKey: onboardingKeys.progress }),
    ]);
  };
}

export function useAddMyExam() {
  const changed = useMyExamsChanged();
  const markAdded = useRecentlyAdded((state) => state.add);
  return useMutation({
    mutationFn: async (examId: string) => (await loadExamsApi()).addMyExam(examId),
    onSuccess: async (exams, examId) => {
      markAdded(examId);
      await changed(exams);
    },
  });
}

export function useRemoveMyExam() {
  const changed = useMyExamsChanged();
  const forget = useRecentlyAdded((state) => state.forget);
  return useMutation({
    mutationFn: async (examId: string) => (await loadExamsApi()).removeMyExam(examId),
    onSuccess: async (exams, examId) => {
      forget(examId);
      await changed(exams);
    },
  });
}

export function useSaveExamSubjects(examId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SubjectsInput) => (await loadExamsApi()).saveSubjects(examId, input),
    onSuccess: async (saved) => {
      queryClient.setQueryData<MyExam[]>(examsKeys.myExams, (list) =>
        list?.map((exam) => (exam.id === saved.id ? saved : exam)),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: examsKeys.directoryExam(examId) }),
        queryClient.invalidateQueries({ queryKey: onboardingKeys.progress }),
      ]);
    },
  });
}

export function useRequestExam() {
  return useMutation({
    mutationFn: async (input: ExamRequestInput) => (await loadExamsApi()).requestExam(input),
  });
}
