'use client';

import { useTranslations } from 'next-intl';

import { isApiError } from '@/lib/api/api-error';

import { EXAMS_ERROR_CODES, MAX_MY_EXAMS } from '../api';

/** What to tell the candidate when adding, removing or saving an exam failed. */
export function useExamProblem() {
  const t = useTranslations('Exams.problems');
  return (error: unknown): string => {
    if (!isApiError(error)) return t('generic');
    switch (error.code) {
      case EXAMS_ERROR_CODES.limit:
        return t('limit', { limit: MAX_MY_EXAMS });
      case EXAMS_ERROR_CODES.lastExam:
        return t('lastExam');
      case EXAMS_ERROR_CODES.notFound:
        return t('notFound');
      default:
        // A 422 on save names the subject or weak area the server refused.
        return error.status === 422 && error.message ? error.message : t('generic');
    }
  };
}
