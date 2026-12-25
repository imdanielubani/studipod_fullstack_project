'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import {
  personOf,
  SESSIONS_ROUTES,
  type PastSession,
} from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { StarIcon } from './rating-stars';
import { showDates } from '@/features/sessions/lib/session-dates';

/**
 * A completed session's page while feedback is open: the session, and "How did it go?"
 * with Rate session. Shown by the session detail screen in place of "not found", since
 * completed sessions leave Upcoming.
 */
export function SessionFeedbackPrompt({ session }: { session: PastSession }) {
  const t = useTranslations('Feedback.prompt');
  const tHistory = useTranslations('Sessions.history');
  const partner = personOf(session.partnerId);
  return (
    <section className="flex animate-enter flex-col gap-4 rounded-2xl border border-line bg-surface p-4 md:p-6">
      <div className="flex flex-col gap-1">
        <p className="text-caption font-medium tracking-wide text-fg-tertiary uppercase">
          {t('ended')}
        </p>
        <h1 className="text-h3 font-semibold break-words text-fg">{session.subject}</h1>
        <p className="text-body-sm text-fg-secondary">
          {tHistory('dateTime', {
            date: showDates(session.date),
            start: formatClock(session.start),
          })}{' '}
          · {partner.name}
        </p>
      </div>
      <div className="flex flex-col gap-3 rounded-xl bg-brand-soft p-4 md:flex-row md:items-center">
        <span
          aria-hidden
          className="grid size-10 shrink-0 animate-pop place-items-center rounded-full bg-surface text-icon-warning"
        >
          <StarIcon isFilled size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 className="text-body-md font-semibold text-fg">{t('title')}</h2>
          <p className="text-body-sm text-fg-secondary">
            {t('body', { names: partner.name, date: showDates(session.feedback?.closesAt ?? '') })}
          </p>
        </div>
        <Link
          href={SESSIONS_ROUTES.feedback(session.id)}
          className={cn(buttonVariants({ size: 'md' }), 'h-12 w-full md:h-10 md:w-auto')}
        >
          {t('action')}
        </Link>
      </div>
    </section>
  );
}
