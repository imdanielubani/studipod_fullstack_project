'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { inWeekOrder, weekStartIndex } from '@/lib/utilities/date-preferences';

import {
  WEEKDAY_KEYS,
  addDays,
  addMonths,
  compareYearMonth,
  monthWeeks,
  parseIsoDate,
  shiftMonth,
  toIsoDate,
  yearMonthOf,
  type YearMonth,
} from './exam-days-utils';
import { MonthYearPicker } from './month-year-picker';
import { useExamDayFormat } from './use-exam-days-format';

type ExamCalendarProps = {
  /** Picked days, ISO dates. */
  selected: ReadonlySet<string>;
  onToggle: (date: string) => void;
  initialMonth: YearMonth;
  /** ISO date of today; earlier days cannot be picked. */
  today: string;
};

type Direction = 'next' | 'previous' | 'none';

const DAY_KEY_MOVES: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};

/**
 * Exam day calendar (design 2.3): month header with arrows and a month & year button, a
 * Monday-first weekday row and a grid of 40px day toggles. Keyboard follows the date grid
 * pattern: arrows move by day and week, Home/End to the week's ends, PageUp/PageDown by
 * month (with Shift, by year), Enter or Space adds or removes the day.
 *
 * Days the design doesn't draw: past days are dimmed and can't be picked; today has a thin
 * brand ring; hover tints the day with the subtle background.
 *
 * Motion: a picked day eases its blue fill in over 150ms; a new month slides 8px in from
 * the side it came from while fading in (no movement with reduced motion).
 */
export function ExamCalendar({ selected, onToggle, initialMonth, today }: ExamCalendarProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const format = useExamDayFormat();
  const isWide = useMediaQuery(TABLET_UP);
  const monthLabelId = useId();
  const monthButtonRef = useRef<HTMLButtonElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const shouldFocusRef = useRef(false);

  const [view, setView] = useState(initialMonth);
  const [direction, setDirection] = useState<Direction>('none');
  const [focusedDate, setFocusedDate] = useState(() => initialFocus(initialMonth, selected, today));
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const monthTitle = format.monthTitle(view.month, view.year);

  const goToMonth = useCallback(
    (next: YearMonth) => {
      const order = compareYearMonth(next, view);
      if (order === 0) return;
      setDirection(order > 0 ? 'next' : 'previous');
      setView(next);
      setFocusedDate(initialFocus(next, selected, today));
    },
    [selected, today, view],
  );

  const moveFocus = (date: string) => {
    const month = yearMonthOf(date);
    if (compareYearMonth(month, view) !== 0) {
      setDirection(compareYearMonth(month, view) > 0 ? 'next' : 'previous');
      setView(month);
    }
    setFocusedDate(date);
    shouldFocusRef.current = true;
  };

  useEffect(() => {
    if (!shouldFocusRef.current) return;
    shouldFocusRef.current = false;
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusedDate}"]`)?.focus();
  }, [focusedDate, view]);

  const onGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The day's place in the week as shown (it may start on Sunday or Saturday).
    const weekday = (((parseIsoDate(focusedDate).getUTCDay() + 6) % 7) - weekStartIndex() + 7) % 7;
    let next: string | null = null;
    if (event.key in DAY_KEY_MOVES) next = addDays(focusedDate, DAY_KEY_MOVES[event.key] ?? 0);
    else if (event.key === 'Home') next = addDays(focusedDate, -weekday);
    else if (event.key === 'End') next = addDays(focusedDate, 6 - weekday);
    else if (event.key === 'PageUp') next = addMonths(focusedDate, event.shiftKey ? -12 : -1);
    else if (event.key === 'PageDown') next = addMonths(focusedDate, event.shiftKey ? 12 : 1);
    if (!next) return;
    event.preventDefault();
    moveFocus(next);
  };

  const weeks = monthWeeks(view);
  const navButton =
    'grid size-[30px] cursor-pointer place-items-center rounded-md border border-line transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none';

  return (
    <div className="relative flex w-full flex-col gap-3 rounded-xl border border-line bg-surface p-3 md:p-4 lg:w-auto lg:shrink-0">
      <div className="flex h-8 items-center justify-between">
        <button
          type="button"
          className={navButton}
          aria-label={t('previousMonth')}
          onClick={() => goToMonth(shiftMonth(view, -1))}
        >
          <Image
            src="/icons/onboarding/chevron-left-24-default.svg"
            alt=""
            width={16}
            height={16}
            unoptimized
          />
        </button>
        <button
          ref={monthButtonRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={isPickerOpen}
          aria-label={t('chooseMonth', { month: monthTitle })}
          onClick={() => setIsPickerOpen((open) => !open)}
          className={cn(
            'flex w-[152px] cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-body-md font-medium text-fg',
            'transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
            isPickerOpen ? 'bg-brand-soft' : 'hover:bg-subtle',
          )}
        >
          <span id={monthLabelId} aria-live="polite">
            {monthTitle}
          </span>
          <Image
            src="/icons/onboarding/chevron-down-24-default.svg"
            alt=""
            width={14}
            height={14}
            unoptimized
          />
        </button>
        <button
          type="button"
          className={navButton}
          aria-label={t('nextMonth')}
          onClick={() => goToMonth(shiftMonth(view, 1))}
        >
          <Image
            src="/icons/onboarding/chevron-right-24-default.svg"
            alt=""
            width={16}
            height={16}
            unoptimized
          />
        </button>
      </div>

      <MonthYearPicker
        open={isPickerOpen}
        isWide={isWide}
        value={view}
        onChoose={goToMonth}
        onClose={() => setIsPickerOpen(false)}
        anchorRef={monthButtonRef}
      />

      {/* Phones: left-aligned at the card padding (as drawn). Tablet: centred. */}
      <div className="flex flex-col items-start gap-3 md:items-center">
        <div
          ref={gridRef}
          role="grid"
          aria-labelledby={monthLabelId}
          onKeyDown={onGridKeyDown}
          className="flex w-[304px] flex-col gap-3"
        >
          <div role="row" className="flex gap-1">
            {inWeekOrder(WEEKDAY_KEYS).map((key) => (
              <span
                key={key}
                role="columnheader"
                className="h-4 w-10 text-center text-caption text-fg-tertiary"
              >
                {t(`weekdays.${key}`)}
              </span>
            ))}
          </div>
          <div
            key={`${view.year}-${view.month}`}
            className={cn(
              'flex flex-col gap-1',
              direction !== 'none' &&
                'motion-safe:animate-in motion-safe:ease-out motion-safe:animation-duration-200',
              direction === 'next' && 'motion-safe:slide-in-from-right-2',
              direction === 'previous' && 'motion-safe:slide-in-from-left-2',
            )}
          >
            {weeks.map((week) => (
              <div key={week.find(Boolean) ?? ''} role="row" className="flex gap-1">
                {week.map((date, index) =>
                  date ? (
                    <div key={date} role="gridcell">
                      <DayButton
                        date={date}
                        label={format.fullDate(date)}
                        isSelected={selected.has(date)}
                        isToday={date === today}
                        isPast={date < today}
                        isFocusTarget={date === focusedDate}
                        onToggle={() => {
                          setFocusedDate(date);
                          onToggle(date);
                        }}
                      />
                    </div>
                  ) : (
                    <div key={`blank-${index}`} role="gridcell" className="size-10" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
        <p className="flex h-4 w-[304px] items-center gap-2 text-caption text-fg-secondary md:w-auto">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-action-primary" />
          {t('legend')}
        </p>
      </div>
    </div>
  );
}

type DayButtonProps = {
  date: string;
  label: string;
  isSelected: boolean;
  isToday: boolean;
  isPast: boolean;
  isFocusTarget: boolean;
  onToggle: () => void;
};

function DayButton({
  date,
  label,
  isSelected,
  isToday,
  isPast,
  isFocusTarget,
  onToggle,
}: DayButtonProps) {
  const t = useTranslations('Onboarding.ExamDays');
  return (
    <button
      type="button"
      data-date={date}
      tabIndex={isFocusTarget ? 0 : -1}
      aria-pressed={isSelected}
      // aria-disabled (not disabled) keeps past days reachable by the arrow keys.
      aria-disabled={isPast || undefined}
      aria-label={t('dayLabel', { date: label, isToday: String(isToday) })}
      onClick={() => {
        if (!isPast) onToggle();
      }}
      className={cn(
        'grid size-10 place-items-center rounded-full text-body-sm',
        'transition-[background-color,color,box-shadow] duration-150 ease-out',
        'focus-visible:shadow-focus focus-visible:outline-none',
        isPast
          ? 'cursor-not-allowed text-fg-disabled'
          : isSelected
            ? 'cursor-pointer bg-action-primary font-medium text-on-brand'
            : 'cursor-pointer text-fg hover:bg-subtle',
        isToday && !isSelected && 'shadow-[inset_0_0_0_1px_var(--color-border-focus)]',
      )}
    >
      {parseIsoDate(date).getUTCDate()}
    </button>
  );
}

/** First picked day in the month, else today if it's in the month, else the first day. */
function initialFocus(view: YearMonth, selected: ReadonlySet<string>, today: string): string {
  const prefix = `${view.year}-${String(view.month + 1).padStart(2, '0')}-`;
  const picked = [...selected].filter((date) => date.startsWith(prefix)).sort()[0];
  if (picked) return picked;
  if (today.startsWith(prefix)) return today;
  return toIsoDate(new Date(Date.UTC(view.year, view.month, 1)));
}
