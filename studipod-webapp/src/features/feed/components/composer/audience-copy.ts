'use client';

import { useTranslations } from 'next-intl';

import { joinExams, summariseAudience, type AudienceChoice } from './composer-model';
import { useMyExamNames } from './composer-exams';

/** The words for who sees a post: the pill, the footer line and the "Post shared" toast. */
export function useAudienceCopy(choice: AudienceChoice) {
  const t = useTranslations('Feed.Composer');
  const summary = summariseAudience(choice, useMyExamNames());
  switch (summary.type) {
    case 'oneExam':
      return {
        pill: t('audience.pillOneExam', { exam: summary.exam }),
        shared: t('audience.sharedOneExam', { exam: summary.exam }),
        toast: t('toast.sharedOneExam', { exam: summary.exam }),
        icon: 'users' as const,
      };
    case 'someExams':
      return {
        pill: t('audience.pillSomeExams', { count: summary.exams.length }),
        shared: t('audience.sharedSomeExams', { list: joinExams(summary.exams) }),
        toast: t('toast.sharedSomeExams', { count: summary.exams.length }),
        icon: 'users' as const,
      };
    case 'allExams':
      return {
        pill: t('audience.pillAllExams'),
        shared: t('audience.sharedAllExams', { count: summary.count }),
        toast: t('toast.sharedAllExams'),
        icon: 'users' as const,
      };
    case 'partners':
      return {
        pill: t('audience.pillPartners'),
        shared: t('audience.sharedPartners'),
        toast: t('toast.sharedPartners'),
        icon: 'user' as const,
      };
    default:
      return {
        pill: t('audience.pillEveryone'),
        shared: t('audience.sharedEveryone'),
        toast: t('toast.sharedEveryone'),
        icon: 'globe' as const,
      };
  }
}
