'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Avatar } from '@/features/app-shell/components/avatar';
import { ActionMenu, type ActionMenuItem } from '@/features/messaging/components/action-menu';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { personOf, SESSIONS_ROUTES, type UpcomingSession } from '../lib/sample-sessions';
import { hasEnded, showDates } from '../lib/session-dates';
import { DateTile, MORE_BUTTON } from './session-bits';
import { SessionStatusBadge } from './session-status';

export type SessionAction = 'reschedule' | 'addToCalendar' | 'markNoShow' | 'cancel';

type SessionCardProps = {
  session: UpcomingSession;
  isSelected: boolean;
  /** Desktop shows details beside the list; smaller screens open them as their own page. */
  opensInPanel: boolean;
  isInCalendar: boolean;
  /** The no-show preview: the session has started and the partner hasn't joined. */
  isWaiting?: boolean;
  onSelect: (id: string) => void;
  onAction: (action: SessionAction, session: UpcomingSession) => void;
};

/**
 * One session in Upcoming (design "session card"): the date tile, the title with its status,
 * the time, the partner and a caption ("Join opens at 6:50 PM"), with a ⋯ menu. The whole card
 * opens the details; the selected one has a blue border. Phones show a shorter version with
 * the caption on the right.
 */
export function SessionCard({
  session,
  isSelected,
  opensInPanel,
  isInCalendar,
  isWaiting = false,
  onSelect,
  onAction,
}: SessionCardProps) {
  const t = useTranslations('Sessions');
  const partner = personOf(session.partnerId);
  const items = useSessionMenuItems(isInCalendar, session);
  const times = {
    date: showDates(session.date),
    start: formatClock(session.start),
    end: formatClock(session.end),
  };
  const when = session.isToday
    ? t('card.whenToday', { ...times, minutes: session.minutes })
    : t('card.when', { ...times, minutes: session.minutes });
  const whenShort = session.isToday ? t('card.whenTodayShort', times) : t('card.whenShort', times);
  const caption = captionOf(session, isWaiting, t);
  const captionShort = isWaiting
    ? t('noShow.inRoom')
    : session.status === 'proposed' && session.expires
      ? t('card.expires', { date: showDates(session.expires) })
      : session.status === 'rescheduled'
        ? t('status.rescheduledShort')
        : hasEnded(session)
          ? t('card.ended')
          : t('card.joinOpens', { time: formatClock(session.joinOpensAt) });

  // Phones and tablets have no selection: today's session is the one picked out.
  const isPickedOut = opensInPanel ? isSelected : session.isToday;
  const withPartner = (
    <span className="flex min-w-0 items-center gap-2 text-body-sm text-fg-secondary">
      <Avatar
        initials={partner.initials}
        tone={partner.tone}
        photoUrl={partner.photoUrl}
        size={24}
      />
      <span className="truncate md:hidden">{t('card.withShort', { name: partner.name })}</span>
      <span className="hidden truncate md:inline">
        {t('card.with', { name: partner.name, exam: session.exam })}
      </span>
    </span>
  );

  const body = (
    <>
      <span className="flex min-w-0 items-start gap-3 md:gap-4">
        <DateTile weekday={session.weekday} day={session.dayOfMonth} isHighlighted={isPickedOut} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="flex min-w-0 flex-col items-start gap-1 md:flex-row md:flex-wrap md:items-center md:gap-x-2">
            <span className="max-w-full truncate text-body-lg font-semibold text-fg">
              {session.title}
            </span>
            <SessionStatusBadge session={session} isWaiting={isWaiting} />
          </span>
          <span className="text-body-sm text-fg-secondary">
            <span className="md:hidden">{whenShort}</span>
            <span className="hidden md:inline">{when}</span>
          </span>
          <span className="hidden md:block">{withPartner}</span>
          <span className="hidden text-caption text-fg-tertiary md:block">{caption}</span>
        </span>
      </span>
      <span className="flex min-w-0 items-center justify-between gap-3 md:hidden">
        {withPartner}
        <span className="shrink-0 text-caption text-fg-tertiary">{captionShort}</span>
      </span>
    </>
  );

  const surface = cn(
    'flex min-w-0 flex-1 flex-col gap-3 rounded-2xl p-4 text-left md:p-5',
    'cursor-pointer focus-visible:shadow-focus focus-visible:outline-none',
  );

  return (
    <li
      className={cn(
        'relative flex items-start rounded-2xl border bg-surface transition-[border-color,box-shadow] duration-200 ease-out',
        isPickedOut
          ? cn('border-focus', opensInPanel && 'shadow-elevation-sm ring-1 ring-focus')
          : 'border-line hover:border-line-strong hover:shadow-elevation-xs',
      )}
    >
      {opensInPanel ? (
        <button
          type="button"
          aria-pressed={isSelected}
          onClick={() => onSelect(session.id)}
          className={surface}
        >
          {body}
        </button>
      ) : (
        <Link href={SESSIONS_ROUTES.detail(session.id)} className={surface}>
          {body}
        </Link>
      )}
      {/* Phones keep the actions on the session's own page, as in the design. */}
      <div className="hidden py-5 pr-5 md:block">
        <ActionMenu
          label={t('card.moreLabel', { title: session.title })}
          title={session.title}
          items={items}
          onSelect={(action) => onAction(action, session)}
          triggerClassName={MORE_BUTTON}
        />
      </div>
    </li>
  );
}

function captionOf(
  session: UpcomingSession,
  isWaiting: boolean,
  t: ReturnType<typeof useTranslations<'Sessions'>>,
): string {
  if (isWaiting) return t('noShow.inRoom');
  if (session.status === 'rescheduled' && session.proposedTime) {
    return t('card.newTime', {
      date: showDates(session.proposedTime.date),
      start: formatClock(session.proposedTime.start),
    });
  }
  if (session.status === 'proposed' && session.expires) {
    return t('card.youProposed', { date: showDates(session.expires) });
  }
  if (hasEnded(session)) return t('card.ended');
  return t('card.joinOpens', { time: formatClock(session.joinOpensAt) });
}

/** Reschedule, Add to calendar and Cancel session (red, after a divider). */
/**
 * With the API, a confirmed session that should have started can have its partner marked as a
 * no-show (the sample shows this from the video room instead).
 */
export function canMarkNoShow(session: UpcomingSession | undefined, now = Date.now()): boolean {
  const live = session?.live;
  if (!live || session.status !== 'confirmed') return false;
  return now >= Date.parse(live.canMarkNoShowAt) && now < Date.parse(live.endsAt);
}

export function useSessionMenuItems(
  isInCalendar: boolean,
  session?: UpcomingSession,
): ActionMenuItem<SessionAction>[] {
  const t = useTranslations('Sessions.actions');
  return [
    { id: 'reschedule', label: t('reschedule'), icon: 'clock' },
    {
      id: 'addToCalendar',
      label: isInCalendar ? t('inCalendar') : t('addToCalendar'),
      icon: isInCalendar ? 'check' : 'calendar',
    },
    ...(canMarkNoShow(session)
      ? [{ id: 'markNoShow' as const, label: t('markNoShow'), icon: 'user' as const }]
      : []),
    { id: 'cancel', label: t('cancel'), icon: 'x', isDanger: true, dividerBefore: true },
  ];
}
