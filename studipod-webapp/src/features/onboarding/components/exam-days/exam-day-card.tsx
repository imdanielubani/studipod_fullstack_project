'use client';

import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { FieldMessage } from '@/components/ui/field-message';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { cn } from '@/lib/utilities/cn';

import { DAY_SLOTS, type DaySlot, type ExamDay } from '../../api';
import { SLOT_TIMES, SLOT_WINDOWS, isTimeRangeValid, timeOptionsFor } from './exam-days-utils';
import { useExamDayFormat } from './use-exam-days-format';

type ExamDayCardProps = {
  day: ExamDay;
  onChange: (day: ExamDay) => void;
  onRemove: () => void;
};

/**
 * One picked exam day (design 2.5): the date and a remove ✕, then the time of day, then
 * "From [time] to [time]" in 30-minute steps. Morning, Afternoon and Evening start at their
 * preset hours and offer only times inside that part of the day (Morning 06:00 – 12:00,
 * Afternoon 12:00 – 18:00, Evening 18:00 – 23:30); Custom offers the whole day. Enters with
 * a fade and an 8px rise when the day is picked; the times crossfade when the part changes.
 */
export function ExamDayCard({ day, onChange, onRemove }: ExamDayCardProps) {
  const t = useTranslations('Onboarding.ExamDays');
  const { cardDate } = useExamDayFormat();
  const label = cardDate(day.date);

  const options = DAY_SLOTS.map((slot) => ({ value: slot, label: t(`slots.${slot}`) }));

  const changeSlot = (slot: DaySlot) => {
    // Custom starts from the hours already chosen, so switching to it changes nothing yet.
    onChange(slot === 'custom' ? { ...day, slot } : { ...day, slot, ...SLOT_TIMES[slot] });
  };

  return (
    <li className="flex animate-enter flex-col gap-2.5 rounded-lg border border-line bg-surface p-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-body-sm font-medium text-fg">{label}</span>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t('removeDay', { date: label })}
          className="-my-3 -mr-3 grid size-10 shrink-0 cursor-pointer place-items-center rounded-md transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
        >
          <Image
            src="/icons/onboarding/x-20-tertiary.svg"
            alt=""
            width={14}
            height={14}
            unoptimized
          />
        </button>
      </div>
      <SegmentedControl
        label={t('timeOfDay', { date: label })}
        options={options}
        value={day.slot}
        onChange={changeSlot}
      />
      <DayTimes key={day.slot} day={day} label={label} onChange={onChange} />
    </li>
  );
}

function DayTimes({
  day,
  label,
  onChange,
}: Omit<ExamDayCardProps, 'onRemove'> & { label: string }) {
  const t = useTranslations('Onboarding.ExamDays');
  const id = useId();
  const isValid = isTimeRangeValid(day);
  const errorId = `${id}-error`;

  return (
    <div className="flex animate-fade-in flex-col gap-1.5">
      <div className="flex h-9 items-center gap-2">
        <label htmlFor={`${id}-start`} className="text-body-sm text-fg-secondary">
          {t('from')}
        </label>
        <TimeSelect
          id={`${id}-start`}
          ariaLabel={t('startTime', { date: label })}
          value={day.start}
          options={timeOptionsFor(day.slot, day.start)}
          onChange={(start) => onChange({ ...day, start })}
        />
        <label htmlFor={`${id}-end`} className="text-body-sm text-fg-secondary">
          {t('to')}
        </label>
        <TimeSelect
          id={`${id}-end`}
          ariaLabel={t('endTime', { date: label })}
          value={day.end}
          options={timeOptionsFor(day.slot, day.end)}
          onChange={(end) => onChange({ ...day, end })}
          isInvalid={!isValid}
          describedBy={isValid ? undefined : errorId}
          dataEnd
        />
      </div>
      {isValid ? null : <FieldMessage id={errorId}>{t('endBeforeStart')}</FieldMessage>}
      {isValid && day.slot !== 'custom' ? (
        <p className="text-caption text-fg-tertiary">{t('windowHint', SLOT_WINDOWS[day.slot])}</p>
      ) : null}
    </div>
  );
}

type TimeSelectProps = {
  id: string;
  ariaLabel: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
  isInvalid?: boolean;
  describedBy?: string;
  /** Marks the end-time select so the step can focus it when the range is invalid. */
  dataEnd?: boolean;
};

function TimeSelect({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  isInvalid = false,
  describedBy,
  dataEnd = false,
}: TimeSelectProps) {
  return (
    <span className="relative flex h-9 min-w-0 flex-1">
      <select
        id={id}
        aria-label={ariaLabel}
        aria-invalid={isInvalid || undefined}
        aria-describedby={describedBy}
        data-invalid-end={dataEnd && isInvalid ? '' : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cn(
          'h-full w-full min-w-0 cursor-pointer appearance-none rounded-md border bg-surface py-2 pr-7 pl-2.5 text-body-sm text-fg',
          'transition-[border-color,box-shadow] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
          isInvalid ? 'border-danger' : 'border-line hover:border-line-strong',
        )}
      >
        {options.map((time) => (
          <option key={time} value={time}>
            {time}
          </option>
        ))}
      </select>
      <Image
        src="/icons/onboarding/chevron-down-24-default.svg"
        alt=""
        width={14}
        height={14}
        unoptimized
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2"
      />
    </span>
  );
}
