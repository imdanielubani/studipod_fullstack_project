'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, type Ref } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { SAMPLE_ERROR_REFERENCE, SESSIONS_ROUTES } from '../lib/sample-sessions';

/** Design "Sessions, loading": bones in the shape of the grouped cards and the details panel. */
export function SessionsLoading() {
  const t = useTranslations('Sessions.states');
  return (
    <div role="status" aria-label={t('loading')} className="flex gap-5">
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <Bone className="h-3 w-16" />
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="flex gap-4 rounded-2xl border border-line bg-surface p-4 md:p-5"
          >
            <Bone className="h-14 w-[52px] shrink-0 rounded-md" />
            <div className="flex flex-1 flex-col gap-2">
              <Bone className="h-4 w-1/2" />
              <Bone className="h-3 w-2/3" />
              <Bone className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
      <div className="hidden w-[380px] shrink-0 flex-col gap-4 rounded-2xl border border-line bg-surface p-5 lg:flex">
        <Bone className="h-3 w-24" />
        <Bone className="h-6 w-2/3" />
        {[0, 1, 2, 3].map((index) => (
          <Bone key={index} className="h-8 w-full" />
        ))}
        <Bone className="h-16 w-full rounded-xl" />
        <Bone className="h-10 w-full" />
      </div>
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

/**
 * The message card behind every Sessions empty, no results and error state (design "Sessions,
 * no sessions yet"): it fills the rest of the tab, with the icon, title, body and actions
 * centred inside.
 */
export function SessionsStateCard({
  icon,
  tone = 'brand',
  title,
  body,
  footnote,
  headingRef,
  children,
}: {
  icon: 'video' | 'alert' | 'calendar' | 'search';
  tone?: 'brand' | 'danger';
  title: string;
  body: string;
  footnote?: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children?: React.ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      // The page, tab panel and view are flex columns down to here, so flex-1 fills the tab.
      className="flex min-h-[320px] w-full flex-1 animate-pop flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center md:gap-4 md:px-10 md:py-12"
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 place-items-center rounded-full md:size-16',
          tone === 'danger' ? 'bg-danger-bg text-icon-danger' : 'bg-brand-soft text-icon-brand',
        )}
      >
        <ShellIcon name={icon} size={30} />
      </span>
      <h2
        id={titleId}
        ref={headingRef}
        tabIndex={headingRef ? -1 : undefined}
        className="text-h3 font-semibold text-fg focus-visible:outline-none md:text-h2"
      >
        {title}
      </h2>
      <p className="max-w-[480px] text-body-md text-fg-secondary">{body}</p>
      {children ? (
        <div className="flex w-full max-w-[440px] flex-col gap-3 md:w-auto md:max-w-none md:flex-row md:justify-center">
          {children}
        </div>
      ) : null}
      {footnote ? <p className="text-caption text-fg-tertiary">{footnote}</p> : null}
    </section>
  );
}

/** Design "Sessions, no sessions yet": nothing booked, with Practise now and New session. */
export function SessionsEmpty({ onPractiseNow }: { onPractiseNow: () => void }) {
  const t = useTranslations('Sessions');
  return (
    <SessionsStateCard icon="calendar" title={t('states.emptyTitle')} body={t('states.emptyBody')}>
      <Button variant="secondary" size="md" onClick={onPractiseNow} className="h-12 md:h-10">
        <ShellIcon name="video" size={18} />
        {t('practiseNowButton')}
      </Button>
      <Link
        href={SESSIONS_ROUTES.newSession}
        className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'h-12 md:h-10')}
      >
        <ShellIcon name="plus" size={18} />
        {t('newSessionButton')}
      </Link>
    </SessionsStateCard>
  );
}

/** Upcoming after the last session there was cancelled or moved. */
export function NothingUpcoming() {
  const t = useTranslations('Sessions.states');
  return (
    <SessionsStateCard
      icon="calendar"
      tone="brand"
      title={t('noUpcomingTitle')}
      body={t('noUpcomingBody')}
    />
  );
}

/** Design "Sessions, error": your bookings are safe, Try again, and a reference. */
export function SessionsError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Sessions.states');
  return (
    <SessionsStateCard
      icon="alert"
      tone="danger"
      title={t('errorTitle')}
      body={t('errorBody')}
      footnote={t('errorReference', { reference: SAMPLE_ERROR_REFERENCE })}
    >
      <Button size="md" onClick={onRetry} className="h-12 md:h-10">
        <ShellIcon name="refresh" size={18} />
        {t('tryAgain')}
      </Button>
    </SessionsStateCard>
  );
}
