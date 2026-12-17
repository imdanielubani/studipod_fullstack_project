'use client';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import {
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';

import { personOf } from '@/features/sessions/lib/sample-sessions';
import { cn } from '@/lib/utilities/cn';
import { formatClock, formatClockMinutes } from '@/lib/utilities/clock';

import { nowMinutes, today } from '../lib/calendar-clock';
import {
  dayOfMonth,
  shortDate,
  shortWeekday,
  toClock,
  toMinutes,
  type IsoDate,
} from '../lib/calendar-dates';
import { eventsOn, isUpcoming, type CalendarEvent } from '../lib/calendar-events';
import {
  CALENDAR_ROUTES,
  EXAM_DAYS,
  SECOND_TIMEZONE,
  type BusyBlock,
} from '../lib/sample-calendar';
import { eventBlockClass, EventTitle, useEventLabel } from './calendar-bits';

export type TimeGridLayout = {
  startHour: number;
  endHour: number;
  hourHeight: number;
};

/** Week: 07:00 to 23:00, 44px an hour. Day: 08:00 to 23:00, 40px an hour (as designed). */
export const WEEK_LAYOUT: TimeGridLayout = { startHour: 7, endHour: 23, hourHeight: 60 };
export const DAY_LAYOUT: TimeGridLayout = { startHour: 8, endHour: 23, hourHeight: 64 };

type TimeGridProps = {
  days: readonly IsoDate[];
  events: readonly CalendarEvent[];
  busy: readonly BusyBlock[];
  layout: TimeGridLayout;
  variant: 'week' | 'day';
  showSecondTimezone: boolean;
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
  /** Shown over the grid when nothing is booked ("Nothing booked this week"). */
  overlay?: ReactNode;
};

/**
 * Week and Day views: hours down the side, a column per day, sessions placed by their start
 * and end. Today's column is tinted and carries the red "now" line; Google busy times sit
 * behind as dashed blocks. With a second timezone, its hours run down the left in blue.
 */
export function TimeGrid({
  days,
  events,
  busy,
  layout,
  variant,
  showSecondTimezone,
  selectedId,
  onSelect,
  overlay,
}: TimeGridProps) {
  const t = useTranslations('Calendar.grid');
  const hours = Array.from(
    { length: layout.endHour - layout.startHour },
    (_, index) => layout.startHour + index,
  );
  const bodyHeight = hours.length * layout.hourHeight;
  // Wide enough for "10:00 AM" (and the second time zone's hours beside it) on one line.
  const gutter = showSecondTimezone ? 'w-32' : 'w-16';
  const isWeek = variant === 'week';

  return (
    <div className="overflow-x-auto">
      <div className={cn(isWeek && 'min-w-[540px]')}>
        {isWeek ? (
          <div className="flex">
            <GutterHeading isVisible={showSecondTimezone} className={gutter} />
            {days.map((date) => (
              <DayHeading key={date} date={date} />
            ))}
          </div>
        ) : null}

        <div className="relative mt-2 flex" style={{ height: bodyHeight }}>
          <ol aria-label={t('hours')} className={cn('relative shrink-0', gutter)}>
            {hours.map((hour, index) => (
              <li
                key={hour}
                className="absolute inset-x-0 flex -translate-y-1/2 gap-2 pr-2 text-caption whitespace-nowrap text-fg-secondary"
                style={{ top: index * layout.hourHeight }}
              >
                {showSecondTimezone ? (
                  <span className="w-14 text-link">
                    {formatClockMinutes((hour + SECOND_TIMEZONE.offsetHours) * 60)}
                  </span>
                ) : null}
                <span className="ml-auto">{formatClockMinutes(hour * 60)}</span>
              </li>
            ))}
          </ol>

          <div
            className="relative flex flex-1"
            style={{
              backgroundImage: 'linear-gradient(to bottom, var(--color-line) 1px, transparent 1px)',
              backgroundSize: `100% ${layout.hourHeight}px`,
            }}
          >
            {days.map((date) => (
              <DayColumn
                key={date}
                date={date}
                events={eventsOn(events, date)}
                busy={busy.filter((block) => block.date === date)}
                layout={layout}
                variant={variant}
                selectedId={selectedId}
                onSelect={onSelect}
              />
            ))}
            {overlay ? (
              <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center p-4">
                <div className="pointer-events-auto">{overlay}</div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

function GutterHeading({ isVisible, className }: { isVisible: boolean; className: string }) {
  const t = useTranslations('Calendar.grid');
  return (
    <div className={cn('flex shrink-0 items-end gap-2 pr-2 pb-1 text-caption', className)}>
      {isVisible ? (
        <>
          <span className="w-14 text-link">{SECOND_TIMEZONE.short}</span>
          <span className="ml-auto text-fg-secondary">{t('homeShort')}</span>
        </>
      ) : null}
    </div>
  );
}

function DayHeading({ date }: { date: IsoDate }) {
  const t = useTranslations('Calendar.grid');
  const isToday = date === today();
  const examDay = EXAM_DAYS.find((day) => day.date === date);
  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col items-center gap-1 rounded-t-md pt-2 pb-2',
        isToday && 'bg-subtle',
      )}
    >
      <span
        className={cn(
          'text-[11px] leading-4 font-semibold tracking-[0.88px] uppercase',
          isToday ? 'text-link' : 'text-fg-secondary',
        )}
      >
        {shortWeekday(date)}
      </span>
      <span
        aria-current={isToday ? 'date' : undefined}
        className={cn(
          'grid size-7 place-items-center rounded-full text-body-md font-medium',
          isToday ? 'bg-action-primary text-on-brand' : 'text-fg',
          examDay && !isToday && 'bg-danger-fg text-on-brand',
        )}
      >
        {dayOfMonth(date)}
      </span>
      {examDay ? (
        <span className="max-w-full truncate rounded-sm bg-danger-bg px-1.5 text-caption text-danger-fg">
          {t('examDay', { number: examDay.number })}
        </span>
      ) : null}
    </div>
  );
}

type DayColumnProps = {
  date: IsoDate;
  events: readonly CalendarEvent[];
  busy: readonly BusyBlock[];
  layout: TimeGridLayout;
  variant: 'week' | 'day';
  selectedId: string | null;
  onSelect: (event: CalendarEvent, anchor: HTMLElement) => void;
};

function positionOf(
  start: number,
  end: number,
  layout: TimeGridLayout,
): CSSProperties & { top: number; height: number } {
  const first = layout.startHour * 60;
  const last = layout.endHour * 60;
  const top = ((Math.max(start, first) - first) / 60) * layout.hourHeight;
  const bottom = ((Math.min(end, last) - first) / 60) * layout.hourHeight;
  return { top, height: Math.max(bottom - top, 22) };
}

/** Side by side when two sessions overlap: each gets a lane. */
function lanesOf(events: readonly CalendarEvent[]): Map<string, { lane: number; lanes: number }> {
  const result = new Map<string, { lane: number; lanes: number }>();
  const ends: number[] = [];
  for (const event of events) {
    const free = ends.findIndex((end) => end <= event.startMinutes);
    const lane = free === -1 ? ends.length : free;
    ends[lane] = event.endMinutes;
    result.set(event.id, { lane, lanes: 1 });
  }
  const lanes = Math.max(1, ends.length);
  for (const [id, value] of result) result.set(id, { ...value, lanes });
  return result;
}

function DayColumn({ date, events, busy, layout, variant, selectedId, onSelect }: DayColumnProps) {
  const t = useTranslations('Calendar');
  const isToday = date === today();
  const isDay = variant === 'day';
  const lanes = lanesOf(events);
  const showsNow =
    isToday && nowMinutes() >= layout.startHour * 60 && nowMinutes() <= layout.endHour * 60;
  const slots = useSlotPicker(date, layout);

  return (
    <div
      {...slots.handlers}
      data-testid={`day-${date}`}
      className={cn(
        'relative min-w-0 flex-1',
        !isDay && 'border-l border-line',
        !isDay && isToday && 'bg-subtle/70',
        slots.isEnabled && 'cursor-pointer',
      )}
    >
      {slots.ghost}
      {busy.map((block) => (
        <div
          key={block.id}
          role="img"
          aria-label={t('grid.busyLabel', {
            start: formatClock(block.start),
            end: formatClock(block.end),
          })}
          className="absolute inset-x-1 z-0 overflow-hidden rounded-md border border-dashed border-line-strong bg-subtle px-2 py-1 text-caption text-fg-secondary"
          style={positionOf(toMinutes(block.start), toMinutes(block.end), layout)}
        >
          <span className="block truncate font-medium">{t('grid.busy')}</span>
          <span className="block truncate text-fg-tertiary">{t('grid.fromGoogle')}</span>
        </div>
      ))}

      {events.map((event) => {
        const place = lanes.get(event.id) ?? { lane: 0, lanes: 1 };
        const width = 100 / place.lanes;
        const position = positionOf(event.startMinutes, event.endMinutes, layout);
        return (
          <EventBlock
            key={event.id}
            event={event}
            date={date}
            height={position.height}
            isDay={isDay}
            isSelected={selectedId === event.id}
            onSelect={onSelect}
            style={{
              ...position,
              left: isDay
                ? `calc(15% + ${place.lane * width * 0.82}%)`
                : `calc(${place.lane * width}% + 2px)`,
              width: isDay ? `${width * 0.82}%` : `calc(${width}% - 4px)`,
            }}
          />
        );
      })}

      {showsNow ? <NowLine layout={layout} hasLabel={isDay} /> : null}
    </div>
  );
}

const SOFT_HYPHEN = '\u00AD';
const LONG_WORD = 9;

/**
 * Week columns can be narrower than a long word ("Pharmacology"). Soft hyphens let such a
 * word break with a hyphen ("Pharmacol-ogy") instead of a bare split; they stay invisible
 * unless the word has to break.
 */
function breakableTitle(title: string): string {
  return title
    .split(' ')
    .map((word) =>
      word.length < LONG_WORD
        ? word
        : [...word]
            .map((letter, index) =>
              index >= 3 && index <= word.length - 3 ? `${SOFT_HYPHEN}${letter}` : letter,
            )
            .join(''),
    )
    .join(' ');
}

/** Caption lines are 16px; a block keeps 8px of padding (12px in Day view, under a 20px title). */
const LINE = 16;

/**
 * A session on the grid. It shows only the lines its height can hold, so nothing is cut
 * in half: Week shows the title (two lines at most), then the time, then the partner;
 * Day shows the title, the time with the partner, then when Join opens (or the status).
 */
function EventBlock({
  event,
  date,
  height,
  isDay,
  isSelected,
  onSelect,
  style,
}: {
  event: CalendarEvent;
  date: IsoDate;
  height: number;
  isDay: boolean;
  isSelected: boolean;
  onSelect: TimeGridProps['onSelect'];
  style: CSSProperties;
}) {
  const t = useTranslations('Calendar');
  const label = useEventLabel();
  const name = personOf(event.partnerId).name;
  const status = t(`status.${event.status}`);
  const start = formatClock(event.start);
  const times = t('event.times', { start, end: formatClock(event.end) });

  const dayLines = Math.floor((height - 12 - 20) / LINE);
  const weekLines = Math.floor((height - 8) / LINE);
  const titleLines = weekLines >= 4 ? 2 : Math.max(1, weekLines - 1);

  return (
    <button
      type="button"
      aria-label={label(event, shortDate(date))}
      aria-haspopup="dialog"
      aria-expanded={isSelected}
      onClick={(clickEvent) => onSelect(event, clickEvent.currentTarget)}
      className={cn(
        'absolute z-10 flex animate-fade-in cursor-pointer flex-col overflow-hidden rounded-md text-left text-caption transition-[background-color,border-color,box-shadow] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
        isDay ? 'px-3 py-1.5' : '@container px-1 py-1',
        eventBlockClass(event.status),
        isSelected && 'shadow-focus',
      )}
      style={style}
    >
      {isDay ? (
        <>
          <EventTitle event={event} className="block text-body-md font-medium" />
          {dayLines >= 1 ? (
            <span className="block truncate">
              {t('event.timesName', { start, end: formatClock(event.end), name })}
            </span>
          ) : null}
          {dayLines >= 2 ? (
            <span className="block truncate opacity-90">
              {isUpcoming(event) && event.session
                ? t('event.joinOpens', { time: formatClock(event.session.joinOpensAt) })
                : status}
            </span>
          ) : null}
        </>
      ) : (
        <span className="flex min-w-0 flex-col @max-[88px]:text-[11px]">
          <span
            className={cn(
              'font-medium break-words hyphens-manual',
              titleLines === 2 ? 'line-clamp-2' : 'line-clamp-1',
              event.status === 'cancelled' && 'line-through',
            )}
          >
            {breakableTitle(event.title)}
          </span>
          {weekLines >= 2 ? (
            <span className="block truncate tabular-nums">
              {/* A narrow column shows the start time alone rather than a cut-off range. */}
              <span className="@max-[124px]:hidden">{times}</span>
              <span aria-hidden className="hidden @max-[124px]:inline">
                {start}
              </span>
            </span>
          ) : null}
          {weekLines >= 4 ? (
            <span className="block truncate opacity-90">
              {isUpcoming(event) ? name : t('event.nameStatus', { name, status })}
            </span>
          ) : null}
        </span>
      )}
    </button>
  );
}

/** New session offers half-hour starts from 07:00 to 22:00. */
const FIRST_START = 7 * 60;
const LAST_START = 22 * 60;
const SLOT_MINUTES = 30;

/**
 * Empty space on a day from tomorrow on is a free slot: hovering shows "+ 7:00 PM" at the half
 * hour under the pointer and a click opens New session on that day and time. Sessions and
 * busy blocks keep their own clicks. (Keyboard users have New session in Sessions.)
 */
function useSlotPicker(date: IsoDate, layout: TimeGridLayout) {
  const t = useTranslations('Calendar.grid');
  const router = useRouter();
  const [hovered, setHovered] = useState<number | null>(null);
  const isEnabled = date > today();

  const slotAt = (event: ReactMouseEvent<HTMLDivElement>): number | null => {
    if (event.target !== event.currentTarget) return null;
    const offset = event.clientY - event.currentTarget.getBoundingClientRect().top;
    const minutes = layout.startHour * 60 + (offset / layout.hourHeight) * 60;
    const start = Math.floor(minutes / SLOT_MINUTES) * SLOT_MINUTES;
    return start >= FIRST_START && start <= LAST_START ? start : null;
  };

  if (!isEnabled) return { isEnabled, handlers: {}, ghost: null };

  const handlers = {
    onMouseMove: (event: ReactMouseEvent<HTMLDivElement>) => setHovered(slotAt(event)),
    onMouseLeave: () => setHovered(null),
    onClick: (event: ReactMouseEvent<HTMLDivElement>) => {
      const start = slotAt(event);
      if (start === null) return;
      const query = new URLSearchParams({ date, start: toClock(start) });
      router.push(`${CALENDAR_ROUTES.newSession}?${query.toString()}` as Route);
    },
  };
  const ghost =
    hovered === null ? null : (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-1 z-0 flex animate-fade-in items-start gap-1 rounded-md border border-dashed border-action-primary bg-brand-soft px-1.5 py-0.5 text-caption font-medium text-link"
        style={positionOf(hovered, hovered + SLOT_MINUTES, layout)}
      >
        {t('newAt', { time: formatClockMinutes(hovered) })}
      </div>
    );
  return { isEnabled, handlers, ghost };
}

function NowLine({ layout, hasLabel }: { layout: TimeGridLayout; hasLabel: boolean }) {
  const t = useTranslations('Calendar.grid');
  const top = ((nowMinutes() - layout.startHour * 60) / 60) * layout.hourHeight;
  return (
    <div
      role="img"
      aria-label={t('now', { time: formatClockMinutes(nowMinutes()) })}
      className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
      style={{ top: top - 1 }}
    >
      <span className="-ml-1 size-2 shrink-0 rounded-full bg-danger" />
      <span className="h-0.5 flex-1 bg-danger" />
      {hasLabel ? (
        <span className="rounded-full bg-danger px-1.5 text-caption font-medium whitespace-nowrap text-on-brand">
          {formatClockMinutes(nowMinutes())}
        </span>
      ) : null}
    </div>
  );
}
