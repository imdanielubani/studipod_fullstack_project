'use client';

import { useTranslations } from 'next-intl';

import type { MessagesProblem } from '../hooks/use-messages';
import { clockOf } from '../lib/message-mapper';

const clockOfIso = (iso: string) => clockOf(Date.parse(iso));

/**
 * What a toast says when a message (or a file) wasn't sent, in the thread's words. Not for
 * "restricted": that one names the date sending comes back.
 */
export function useProblemText() {
  const t = useTranslations('Messages.toasts');
  return (problem: MessagesProblem, name: string): string => {
    switch (problem.kind) {
      case 'rateLimited':
        return problem.retryAt
          ? t('rateLimitedUntil', { time: clockOfIso(problem.retryAt) })
          : t('rateLimitedBody');
      case 'requestLimited':
        return problem.retryAt
          ? t('requestLimitedUntil', { time: clockOfIso(problem.retryAt) })
          : t('requestLimitedBody');
      case 'notAllowed':
        return t('notAllowedBody', { name });
      case 'fileNotAllowed':
        return t('fileNotAllowedBody', { name });
      case 'fileTooLarge':
        return t('fileTooLargeBody');
      case 'fileUnsupported':
        return t('fileUnsupportedBody');
      case 'filesUnavailable':
        return t('filesUnavailableBody');
      case 'notFound':
        return t('notFoundBody');
      case 'invalid':
        return t('invalidBody');
      default:
        return t('sendFailedBody');
    }
  };
}
