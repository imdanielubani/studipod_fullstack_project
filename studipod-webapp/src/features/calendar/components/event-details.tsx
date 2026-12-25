'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';

import { BodyPortal } from '@/components/ui/body-portal';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import type { SessionAction } from '@/features/sessions/components/session-card';
import { joinSessionRoom } from '@/features/sessions/api/room-api';
import { messageHrefOf } from '@/features/sessions/components/session-details';
import { personOf, type UpcomingSession } from '@/features/sessions/lib/sample-sessions';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import { nowMinutes, today } from '../lib/calendar-clock';
import { shortDate, toMinutes } from '../lib/calendar-dates';
import { isUpcoming, type CalendarEvent } from '../lib/calendar-events';
import { CALENDAR_ROUTES } from '../lib/sample-calendar';
import { EventStatusBadge } from './calendar-bits';
import { showDates } from '@/features/sessions/lib/session-dates';

export type OpenEvent = { event: CalendarEvent; anchor: HTMLElement | null };

type EventDetailsLayerProps = {
  open: OpenEvent | null;
  onClose: () => void;
  onAction: (action: SessionAction, session: UpcomingSession) => void;
};

/**
 * A session's details from the calendar: a popover beside the session on tablet and
 * desktop, a bottom sheet on phones (as designed).
 */
export function EventDetailsLayer({ open, onClose, onAction }: EventDetailsLayerProps) {
  const isWide = useMediaQuery(TABLET_UP);
  const titleId = useId();
  // The sheet keeps its last session while it slides away.
  const [shown, setShown] = useState<CalendarEvent | null>(open?.event ?? null);
  if (open && open.event !== shown) setShown(open.event);

  const act = (action: SessionAction, session: UpcomingSession) => {
    onClose();
    onAction(action, session);
  };

  if (isWide) {
    return open ? (
      <EventPopover key={open.event.id} anchor={open.anchor} titleId={titleId} onClose={onClose}>
        <EventDetails event={open.event} titleId={titleId} onClose={onClose} onAction={act} />
      </EventPopover>
    ) : null;
  }

  return (
    <Dialog open={Boolean(open)} labelledBy={titleId} onDismiss={onClose} isSheetOnPhone>
      {shown ? (
        <EventDetails event={shown} titleId={titleId} onClose={onClose} onAction={act} isSheet />
      ) : null}
    </Dialog>
  );
}

const POPOVER_WIDTH = 320;
const GAP = 8;
const EDGE = 16;
/** The popover starts a little above the session, as designed. */
const LIFT = 30;

function placeBeside(anchor: DOMRect, height: number): CSSProperties {
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  let left = anchor.right + GAP;
  if (left + POPOVER_WIDTH > viewportWidth - EDGE) left = anchor.left - GAP - POPOVER_WIDTH;
  if (left < EDGE)
    left = Math.min(Math.max(EDGE, anchor.left), viewportWidth - EDGE - POPOVER_WIDTH);
  const top = Math.min(Math.max(EDGE, anchor.top - LIFT), viewportHeight - EDGE - height);
  return { left, top: Math.max(EDGE, top), width: POPOVER_WIDTH };
}

/**
 * Non-modal popover held beside its session with fixed positioning: it follows the page as
 * it scrolls, closes on Escape or a click elsewhere, and hands focus back to the session.
 */
function EventPopover({
  anchor,
  titleId,
  onClose,
  children,
}: {
  anchor: HTMLElement | null;
  titleId: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' });

  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel || !anchor) return undefined;
    const place = () => setStyle(placeBeside(anchor.getBoundingClientRect(), panel.offsetHeight));
    place();
    panel.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [anchor]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onClose();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panelRef.current?.contains(target) || anchor?.contains(target)) return;
      onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      if (anchor?.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor, onClose]);

  return (
    <BodyPortal>
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        style={style}
        className="fixed z-50 flex animate-pop flex-col gap-4 rounded-2xl border border-line bg-surface p-5 shadow-elevation-xl [animation-duration:160ms]"
      >
        {children}
      </div>
    </BodyPortal>
  );
}

type EventDetailsProps = {
  event: CalendarEvent;
  titleId: string;
  onClose: () => void;
  onAction: (action: SessionAction, session: UpcomingSession) => void;
  isSheet?: boolean;
};

/**
 * Status, title, when, the partner's own time, the exam, the partner with Message, then for
 * booked sessions Join (greyed until it opens), Reschedule and Cancel, and Open in Sessions.
 */
function EventDetails({ event, titleId, onClose, onAction, isSheet = false }: EventDetailsProps) {
  const t = useTranslations('Calendar.details');
  const tToast = useTranslations('Calendar.toasts');
  const partner = personOf(event.partnerId);
  const session = event.session;
  const date = shortDate(event.date);
  const when = t('when', {
    date: event.date === today() ? t('today', { date }) : date,
    start: formatClock(event.start),
    end: formatClock(event.end),
  });
  const joinOpens = session?.joinOpensAt ?? event.start;
  const hasEnded =
    event.date < today() || (event.date === today() && nowMinutes() >= event.endMinutes);
  const canJoin = !hasEnded && event.date === today() && nowMinutes() >= toMinutes(joinOpens);
  let joinLabel = t('join');
  if (hasEnded) {
    joinLabel = t('joinEnded');
  } else if (!canJoin) {
    joinLabel =
      event.date === today()
        ? t('joinOpens', { time: formatClock(joinOpens) })
        : t('joinOpensOn', { date, time: formatClock(joinOpens) });
  }

  const join = () => {
    // Recorded now, so a partner who hasn't joined 2 minutes after the start is told.
    if (session) void joinSessionRoom(session.id);
    notify.info({
      id: `room-${event.id}`,
      title: tToast('roomSoonTitle'),
      description: tToast('roomSoonBody'),
      dismissLabel: tToast('dismiss'),
    });
  };

  return (
    <>
      <div className="flex items-start justify-between gap-3">
        <EventStatusBadge status={event.status} />
        {isSheet ? null : (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('close')}
            data-autofocus
            className="-m-1.5 grid size-8 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
          >
            <ShellIcon name="x" size={16} />
          </button>
        )}
      </div>
      <h2
        id={titleId}
        className={cn(
          'text-h4 font-semibold text-fg',
          isSheet && 'text-h3',
          event.status === 'cancelled' && 'line-through decoration-fg-tertiary',
        )}
      >
        {event.title}
      </h2>
      <ul className="flex flex-col gap-2.5 text-body-sm text-fg">
        <DetailLine icon="calendar">{when}</DetailLine>
        {session?.proposedTime ? (
          <DetailLine icon="refresh">
            {t('newTime', {
              date: showDates(session.proposedTime.date),
              start: formatClock(session.proposedTime.start),
              firstName: partner.firstName,
            })}
          </DetailLine>
        ) : null}
        {isUpcoming(event) ? (
          <DetailLine icon="clock">
            {t('partnerTime', { firstName: partner.firstName, time: formatClock(event.start) })}
          </DetailLine>
        ) : null}
        <DetailLine icon="book">
          {t('exam', { exam: session?.exam ?? 'Final FRCA', subject: event.subject })}
        </DetailLine>
      </ul>
      <div className="flex items-center gap-3">
        <Avatar
          initials={partner.initials}
          tone={partner.tone}
          photoUrl={partner.photoUrl}
          size={28}
        />
        <span className="min-w-0 flex-1 truncate text-body-md font-medium text-fg">
          {partner.name}
        </span>
        <Link
          href={messageHrefOf(partner.id)}
          aria-label={t('messageLabel', { name: partner.name })}
          className="-m-1 rounded-sm p-1 text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('message')}
        </Link>
      </div>
      {session ? (
        <>
          <Button
            variant="secondary"
            size="md"
            fullWidth
            disabled={!canJoin}
            onClick={join}
            className={cn('max-md:h-12', !canJoin && 'border-transparent')}
          >
            <ShellIcon name="video" size={18} />
            {joinLabel}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant="secondary"
              size="md"
              onClick={() => onAction('reschedule', session)}
              className="max-md:h-12"
            >
              {t('reschedule')}
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => onAction('cancel', session)}
              className="max-md:h-12"
            >
              {t('cancel')}
            </Button>
          </div>
        </>
      ) : null}
      <Link
        href={session ? CALENDAR_ROUTES.session(session.id) : CALENDAR_ROUTES.sessionsHistory}
        className={cn(
          'self-start rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
          isSheet && buttonVariants({ variant: 'secondary', fullWidth: true }),
          isSheet && 'text-fg hover:no-underline',
        )}
      >
        {t('openInSessions')}
      </Link>
    </>
  );
}

function DetailLine({ icon, children }: { icon: ShellIconName; children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      <ShellIcon name={icon} size={16} className="mt-0.5 shrink-0 text-icon-strong" />
      <span className="min-w-0">{children}</span>
    </li>
  );
}
