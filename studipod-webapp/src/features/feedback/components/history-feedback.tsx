'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { SESSIONS_ROUTES, type PastSession } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';

import { RatingStars, StarIcon } from './rating-stars';
import { showDates } from '@/features/sessions/lib/session-dates';

/**
 * Under a completed session in History: Rate (with when feedback closes) while it's open,
 * then small stars with "You rated 4 of 5". Nothing once it has closed unrated.
 */
export function HistoryFeedback({ session }: { session: PastSession }) {
  const t = useTranslations('Feedback.history');
  const feedback = session.feedback;
  if (!feedback) return null;

  if (feedback.status === 'given' && feedback.rating !== null) {
    return (
      <span className="flex animate-fade-in items-center gap-1.5 text-caption text-fg-secondary">
        <RatingStars rating={feedback.rating} size={12} />
        {t('rated', { rating: feedback.rating })}
      </span>
    );
  }
  if (feedback.status !== 'open') return null;
  return (
    <span className="flex animate-fade-in flex-col items-end gap-0.5 md:items-start">
      <Link
        href={SESSIONS_ROUTES.feedback(session.id)}
        aria-label={t('rateLabel', { subject: session.subject, date: showDates(session.date) })}
        className={cn(
          buttonVariants({ variant: 'secondary', size: 'sm' }),
          'gap-1.5 text-body-sm max-md:h-9',
        )}
      >
        <StarIcon isFilled={false} size={14} className="text-icon-warning" />
        {t('rate')}
      </Link>
      {feedback.closesAt ? (
        <span className="text-caption text-fg-tertiary">
          {t('closes', { date: showDates(feedback.closesAt) })}
        </span>
      ) : null}
    </span>
  );
}
