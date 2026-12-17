'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, SESSIONS_ROUTES, type UpcomingSession } from '../lib/sample-sessions';
import { messageHrefOf } from './session-details';

const REBOOK_PARTNER_ID = 'tom';

const ACTION = 'h-12 w-full sm:h-9 sm:w-auto';

/**
 * Design "Partner hasn't joined": ten minutes after the start, a yellow banner above the list
 * with Message, Keep waiting and Mark as no-show. Buttons stack on phones.
 */
export function NoShowBanner({
  session,
  onKeepWaiting,
  onMark,
}: {
  session: UpcomingSession;
  onKeepWaiting: () => void;
  onMark: () => void;
}) {
  const t = useTranslations('Sessions.noShow');
  const partner = personOf(session.partnerId);
  return (
    <section
      aria-label={t('bannerLabel')}
      className="flex animate-enter flex-col gap-3 rounded-2xl border border-warning/25 bg-warning-bg p-4"
    >
      <div className="flex gap-3">
        <ShellIcon name="clock" size={20} className="mt-0.5 shrink-0 text-icon-warning" />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body-md font-semibold text-warning-fg">
            {t('title', { name: partner.name })}
          </p>
          <p className="text-body-sm text-fg">
            {t('body', { title: session.title, minutes: 11, now: formatClock('19:11') })}
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button size="sm" onClick={onMark} className={cn(ACTION, 'sm:order-3')}>
          {t('mark')}
        </Button>
        <Link
          href={messageHrefOf(partner.id)}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), ACTION, 'sm:order-1')}
        >
          <ShellIcon name="message" size={16} />
          {t('message', { firstName: partner.firstName })}
        </Link>
        <Button
          variant="secondary"
          size="sm"
          onClick={onKeepWaiting}
          className={cn(ACTION, 'sm:order-2')}
        >
          {t('keepWaiting')}
        </Button>
      </div>
    </section>
  );
}

/** After a no-show: offer to rebook, with the partner who's online or another one. */
export function RebookCard({
  session,
  onDismiss,
}: {
  session: UpcomingSession;
  onDismiss: () => void;
}) {
  const t = useTranslations('Sessions.noShow');
  // Someone online now who also has the subject: the sample suggests Tom Walker.
  const suggested = personOf(REBOOK_PARTNER_ID);
  return (
    <section
      aria-label={t('rebookTitle', { title: session.title })}
      className="relative flex animate-enter flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:p-5"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t('dismissRebook')}
        className="absolute top-2 right-2 grid size-11 cursor-pointer place-items-center rounded-md text-icon hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:size-8"
      >
        <ShellIcon name="x" size={16} />
      </button>
      <div className="flex flex-col gap-1 pr-10">
        <p className="text-body-lg font-semibold text-fg">
          {t('rebookTitle', { title: session.title.toLowerCase() })}
        </p>
        <p className="text-body-sm text-fg-secondary">
          {t('rebookBody', { name: suggested.name, subject: session.subject })}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Link
          href={SHELL_ROUTES.partners}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-12 sm:h-9')}
        >
          {t('findPartner')}
        </Link>
        <Link
          href={SESSIONS_ROUTES.newSession}
          className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'h-12 sm:h-9')}
        >
          {t('rebookWith', { firstName: suggested.firstName })}
        </Link>
      </div>
    </section>
  );
}
