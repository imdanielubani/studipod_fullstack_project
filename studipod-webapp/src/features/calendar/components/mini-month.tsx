'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';
import { inWeekOrder } from '@/lib/utilities/date-preferences';

import { today } from '../lib/calendar-clock';
import {
  addMonths,
  dayOfMonth,
  isSameMonth,
  longDate,
  monthGrid,
  monthLabel,
  startOfMonth,
  startOfWeek,
  type IsoDate,
} from '../lib/calendar-dates';
import { dotFor, type CalendarEvent } from '../lib/calendar-events';
import { examDayOn, type CalendarExams } from '../lib/calendar-exams';
import { useCalendarExams } from '../lib/use-calendar-exams';

/** Monday first; shown from the first day of the week chosen in Settings. */
const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;

type MiniMonthProps = {
  date: IsoDate;
  events: readonly CalendarEvent[];
  /** Week view bands the week being shown. */
  isWeekBanded: boolean;
  onSelectDate: (date: IsoDate) => void;
  /**
   * Phones: the month is the page's main calendar, its arrows move the page itself and its
   * days are bigger touch targets.
   */
  size?: 'compact' | 'large';
  onMonthChange?: (firstOfMonth: IsoDate) => void;
};

/**
 * The small month (design "mini calendar"): month and arrows, weekday letters, six weeks.
 * The chosen day is a blue square, the week on show is banded in light blue, exam days are
 * red, and a dot marks days with sessions (blue booked, grey past).
 */
export function MiniMonth({
  date,
  events,
  isWeekBanded,
  onSelectDate,
  size = 'compact',
  onMonthChange,
}: MiniMonthProps) {
  const t = useTranslations('Calendar.miniMonth');
  const exams = useCalendarExams();
  const [shown, setShown] = useState(startOfMonth(date));
  // Follow the page when its date moves to another month.
  const [lastDate, setLastDate] = useState(date);
  if (lastDate !== date) {
    setLastDate(date);
    setShown(startOfMonth(date));
  }
  const isLarge = size === 'large';
  const weekStart = startOfWeek(date);

  const move = (months: number) => {
    const next = addMonths(shown, months);
    if (onMonthChange) onMonthChange(next);
    else setShown(next);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        {isLarge ? <MonthArrow direction="previous" onClick={() => move(-1)} isLarge /> : null}
        <h2
          aria-live="polite"
          className={cn(
            'font-medium text-fg',
            isLarge ? 'text-body-lg font-semibold' : 'text-body-md',
          )}
        >
          {monthLabel(shown)}
        </h2>
        {isLarge ? (
          <MonthArrow direction="next" onClick={() => move(1)} isLarge />
        ) : (
          <div className="flex gap-1">
            <MonthArrow direction="previous" onClick={() => move(-1)} />
            <MonthArrow direction="next" onClick={() => move(1)} />
          </div>
        )}
      </div>

      <div role="grid" aria-label={monthLabel(shown)} className="flex flex-col gap-1">
        <div role="row" className="grid grid-cols-7">
          {inWeekOrder(LETTERS).map((letter, index) => (
            <span
              key={`${letter}-${index}`}
              role="columnheader"
              className="text-center text-caption text-fg-secondary"
            >
              {letter}
            </span>
          ))}
        </div>
        {[0, 1, 2, 3, 4, 5].map((week) => {
          const days = monthGrid(shown).slice(week * 7, week * 7 + 7);
          const isBanded = isWeekBanded && days[0] === weekStart;
          return (
            <div
              key={week}
              role="row"
              className={cn('grid grid-cols-7 rounded-md', isBanded && 'bg-brand-soft')}
            >
              {days.map((day) => (
                <DayButton
                  key={day}
                  day={day}
                  isInMonth={isSameMonth(day, shown)}
                  isSelected={day === date}
                  dot={dotFor(events, day)}
                  isExam={examDayOn(exams, day) !== undefined}
                  isLarge={isLarge}
                  onSelect={onSelectDate}
                  label={t('day', {
                    date: longDate(day),
                    marks: marksOf(day, dotFor(events, day), exams, t),
                  })}
                />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

type Translate = ReturnType<typeof useTranslations<'Calendar.miniMonth'>>;

function marksOf(
  day: IsoDate,
  dot: 'upcoming' | 'past' | null,
  exams: CalendarExams | null,
  t: Translate,
): string {
  const marks = [
    day === today() ? t('today') : null,
    examDayOn(exams, day) ? t('examDay') : null,
    dot === 'upcoming' ? t('booked') : null,
    dot === 'past' ? t('past') : null,
  ].filter(Boolean);
  return marks.length > 0 ? `, ${marks.join(', ')}` : '';
}

function DayButton({
  day,
  isInMonth,
  isSelected,
  dot,
  isExam,
  isLarge,
  onSelect,
  label,
}: {
  day: IsoDate;
  isInMonth: boolean;
  isSelected: boolean;
  dot: 'upcoming' | 'past' | null;
  isExam: boolean;
  isLarge: boolean;
  onSelect: (date: IsoDate) => void;
  label: string;
}) {
  return (
    <span role="gridcell" className="grid place-items-center">
      <button
        type="button"
        onClick={() => onSelect(day)}
        aria-label={label}
        aria-pressed={isSelected}
        aria-current={day === today() ? 'date' : undefined}
        className={cn(
          'relative flex cursor-pointer flex-col items-center justify-center rounded-md transition-[background-color,color,transform] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-95',
          isLarge ? 'h-11 w-full max-w-12 text-body-lg' : 'size-8 text-body-sm',
          isInMonth ? 'text-fg' : 'text-fg-tertiary',
          !isSelected && !isExam && 'hover:bg-subtle',
          isExam && 'bg-danger-fg font-medium text-on-brand',
          isSelected && !isExam && 'bg-action-primary font-medium text-on-brand',
          isSelected && isExam && 'ring-2 ring-action-primary ring-offset-1',
        )}
      >
        {dayOfMonth(day)}
        {dot ? (
          <span
            aria-hidden
            className={cn(
              'absolute size-1 rounded-full',
              isLarge ? 'bottom-1' : 'bottom-0.5',
              isSelected || isExam
                ? 'bg-on-brand'
                : dot === 'upcoming'
                  ? 'bg-action-primary'
                  : 'bg-fg-tertiary',
            )}
          />
        ) : null}
      </button>
    </span>
  );
}

function MonthArrow({
  direction,
  onClick,
  isLarge = false,
}: {
  direction: 'previous' | 'next';
  onClick: () => void;
  isLarge?: boolean;
}) {
  const t = useTranslations('Calendar.miniMonth');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={t(direction)}
      className={cn(
        'grid cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none',
        isLarge ? 'size-11' : 'size-7',
      )}
    >
      <ShellIcon name={direction === 'previous' ? 'chev-left' : 'chev-right'} size={16} />
    </button>
  );
}
