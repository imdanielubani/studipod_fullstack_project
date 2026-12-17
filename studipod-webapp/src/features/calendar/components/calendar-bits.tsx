'use client';

import { useTranslations } from 'next-intl';

import { StatusBadge, type BadgeTone } from '@/features/sessions/components/session-bits';
import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import type { CalendarEvent, EventStatus } from '../lib/calendar-events';

/** Cards and panels: white, 1px line, radius 16 (as in Sessions). */
export const CALENDAR_CARD = 'rounded-2xl border border-line bg-surface';

/** Card titles in the side column: "Your exam days", "Coming up & recent". */
export const CARD_TITLE = 'text-body-lg font-semibold text-fg';

/** Section labels on phones: "YOUR EXAM DAYS". */
export const OVERLINE =
  'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

const STATUS_TONES: Readonly<Record<EventStatus, BadgeTone>> = {
  confirmed: 'success',
  rescheduled: 'warning',
  completed: 'neutral',
  cancelled: 'neutral',
  missed: 'danger',
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  const t = useTranslations('Calendar.status');
  return <StatusBadge tone={STATUS_TONES[status]}>{t(status)}</StatusBadge>;
}

export function ExamBadge() {
  const t = useTranslations('Calendar.status');
  return <StatusBadge tone="danger">{t('exam')}</StatusBadge>;
}

/**
 * Event colours (no legend): blue for booked sessions, grey for past ones, struck through
 * when cancelled, red when the partner didn't join.
 */
export function eventBlockClass(status: EventStatus): string {
  if (status === 'confirmed' || status === 'rescheduled') {
    return 'bg-action-primary text-on-brand hover:bg-action-hover';
  }
  if (status === 'missed') {
    return 'border border-danger-subtle bg-danger-bg text-danger-fg hover:border-danger';
  }
  return 'border border-line bg-subtle text-fg-secondary hover:border-line-strong';
}

/** Phone cards start with a coloured bar in the same colours. */
export function eventBarClass(status: EventStatus): string {
  if (status === 'confirmed') return 'bg-action-primary';
  if (status === 'rescheduled') return 'bg-warning';
  if (status === 'missed') return 'bg-danger';
  return 'bg-line-strong';
}

/** The event's accessible name: "Pharmacology practice with Sarah Kelly, Thu 26 Nov, …". */
export function useEventLabel(): (event: CalendarEvent, date: string) => string {
  const t = useTranslations('Calendar.event');
  const tStatus = useTranslations('Calendar.status');
  return (event, date) =>
    t('label', {
      title: event.title,
      name: personOf(event.partnerId).name,
      date,
      start: formatClock(event.start),
      end: formatClock(event.end),
      status: tStatus(event.status),
    });
}

export function EventTitle({ event, className }: { event: CalendarEvent; className?: string }) {
  return (
    <span className={cn('truncate', event.status === 'cancelled' && 'line-through', className)}>
      {event.title}
    </span>
  );
}
