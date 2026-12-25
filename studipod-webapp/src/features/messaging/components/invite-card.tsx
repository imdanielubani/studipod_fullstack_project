'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import type { Invite } from '../lib/sample-messages';
import { OVERLINE } from './thread-items';
import { formatDatesInText } from '@/lib/utilities/date-text';

const BADGE =
  'inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-caption font-medium';

const BADGE_TONES = {
  confirmed: 'bg-success-bg text-success-fg',
  pending: 'bg-warning-bg text-warning-fg',
  waiting: 'bg-subtle text-fg-secondary',
  declined: 'bg-subtle text-fg-secondary',
} as const;

type InviteCardProps = {
  invite: Invite;
  /** The partner's first name ("Waiting for Rahul"). */
  partnerFirstName: string;
  onAccept: () => void;
  onDecline: () => void;
  onAddToCalendar: () => void;
};

/**
 * Session invitation in the thread (design "Card / session invitation", 340px): a brand
 * strip, the session, its status, then what can be done. Waiting for the candidate: Decline,
 * Accept and Suggest another time, with a blue outline. Confirmed: View session, plus Add to
 * calendar until it is there.
 */
export function InviteCard({
  invite,
  partnerFirstName,
  onAccept,
  onDecline,
  onAddToCalendar,
}: InviteCardProps) {
  const t = useTranslations('Messages.invite');
  const isPending = invite.status === 'pending';
  const statusLabel =
    invite.status === 'waiting' ? t('waiting', { firstName: partnerFirstName }) : t(invite.status);

  return (
    <article
      aria-label={`${t('label')}: ${invite.title}`}
      className={cn(
        'w-[340px] max-w-full overflow-hidden rounded-2xl border bg-surface text-left shadow-elevation-xs',
        isPending ? 'border-focus ring-1 ring-focus' : 'border-line',
      )}
    >
      <p className="flex items-center gap-2 bg-brand-soft px-4 py-2 text-link">
        <ShellIcon name="calendar" size={16} />
        <span className={OVERLINE}>{t('label')}</span>
      </p>
      <div className="flex flex-col gap-2 p-4">
        <h3 className="text-body-md font-medium text-fg">{invite.title}</h3>
        <p className="text-body-sm text-fg-secondary">{formatDatesInText(invite.when)}</p>
        <p className="text-caption text-fg-tertiary">{invite.meta}</p>
        <span key={invite.status} className={cn(BADGE, BADGE_TONES[invite.status], 'animate-pop')}>
          {invite.status === 'confirmed' ? <ShellIcon name="check" size={12} /> : null}
          {statusLabel}
        </span>
      </div>
      {isPending ? (
        <div className="flex flex-col gap-3 px-4 pb-4">
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" className="flex-1" onClick={onDecline}>
              {t('decline')}
            </Button>
            <Button size="sm" className="flex-1" onClick={onAccept}>
              <ShellIcon name="check" size={16} />
              {t('accept')}
            </Button>
          </div>
          <Link
            href={SHELL_ROUTES.sessions}
            className="w-fit self-center rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('suggest')}
          </Link>
        </div>
      ) : invite.status === 'confirmed' ? (
        // The buttons share a row when the card has room and stack when it doesn't.
        <div className="flex animate-fade-in flex-wrap gap-2 px-4 pb-4">
          <Link
            href={SHELL_ROUTES.sessions}
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'min-w-[136px] flex-1',
            )}
          >
            {t('view')}
          </Link>
          {invite.isInCalendar ? null : (
            <Button
              variant="secondary"
              size="sm"
              className="min-w-[136px] flex-1"
              onClick={onAddToCalendar}
            >
              <ShellIcon name="calendar" size={16} />
              {t('addToCalendar')}
            </Button>
          )}
        </div>
      ) : null}
    </article>
  );
}
