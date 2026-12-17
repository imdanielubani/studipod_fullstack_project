'use client';

import { useLocale, useTimeZone, useTranslations } from 'next-intl';
import { useId } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { formatClock } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import type { CandidateProfile } from '../../api/contract';
import { gmtLabel } from '../../lib/discover-filters';
import { showTime, weekPattern, zoneCity, type ShownTime } from '../../lib/study-times';
import { AvailabilityCalendar } from './availability-calendar';

/** The next times listed under the week strip; the calendar shows the rest. */
const NEXT_SHOWN = 3;

type AvailabilitySectionProps = {
  profile: Pick<CandidateProfile, 'availability' | 'firstName' | 'gmtOffset'>;
};

/**
 * "I'm available to study": when someone can study, from their Availability, in your own
 * time zone with theirs noted. A week strip (the days they usually study lit, with each day's
 * times under it), their next few times, and the month with their days marked. When they
 * keep it private (Settings › Privacy) it says so and shows nothing else.
 */
export function AvailabilityBody({ profile }: AvailabilitySectionProps) {
  const t = useTranslations('Partners.profile');
  const locale = useLocale();
  const timeZone = useTimeZone();
  const weekId = useId();
  const { availability, firstName } = profile;

  if (!availability.visible) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-canvas px-3 py-2.5 text-body-sm text-fg-secondary">
        <ShellIcon name="info" size={16} className="mt-px shrink-0 text-icon" />
        {t('availableHidden', { firstName })}
      </p>
    );
  }
  if (availability.windows.length === 0) {
    return (
      <p className="flex items-start gap-2 rounded-lg bg-canvas px-3 py-2.5 text-body-sm text-fg-secondary">
        <ShellIcon name="calendar" size={16} className="mt-px shrink-0 text-icon" />
        {t('availableNone', { firstName })}
      </p>
    );
  }

  const times = availability.windows.map((window) => showTime(window, locale, timeZone));
  const hasTimes = times.some((time) => time.start);
  const rangeOf = (time: ShownTime) =>
    t('availableRange', {
      start: formatClock(time.start),
      end: formatClock(time.end),
    });
  const week = weekPattern(times, rangeOf);
  const next = times.filter((time) => time.start).slice(0, NEXT_SHOWN);
  const isTheirClock = times.every((time) => time.isTheirClock);
  const zoneNote = isTheirClock
    ? t('availableTheirClock', { firstName })
    : availability.timezone
      ? profile.gmtOffset === null
        ? t('availableZoneShort', { firstName, zone: zoneCity(availability.timezone) })
        : t('availableZone', {
            firstName,
            zone: zoneCity(availability.timezone),
            gmt: gmtLabel(profile.gmtOffset),
          })
      : null;

  return (
    <div className="flex flex-col gap-4">
      {hasTimes ? (
        <div className="flex flex-col gap-2">
          <p
            id={weekId}
            className="text-caption font-semibold tracking-wide text-fg-secondary uppercase"
          >
            {t('availableWeek')}
          </p>
          <ul
            aria-labelledby={weekId}
            aria-describedby={`${weekId}-label`}
            className="grid enter-stagger grid-cols-7 gap-1"
          >
            {week.map(({ weekday, ranges }) => {
              const isFree = ranges.length > 0;
              return (
                <li
                  key={weekday}
                  className={cn(
                    'flex flex-col items-center gap-1 rounded-lg px-0.5 py-2 text-center',
                    isFree ? 'bg-brand-soft' : 'bg-canvas',
                  )}
                >
                  <span
                    className={cn(
                      'text-caption font-semibold',
                      isFree ? 'text-link' : 'text-fg-tertiary',
                    )}
                  >
                    {t(`weekdays.${weekday}`)}
                  </span>
                  <span
                    aria-hidden
                    className={cn(
                      'size-1.5 rounded-full',
                      isFree ? 'bg-action-primary' : 'bg-line-strong',
                    )}
                  />
                  <span className="sr-only">
                    {isFree ? ranges.join(', ') : t('availableNotFree')}
                  </span>
                </li>
              );
            })}
          </ul>
          <span id={`${weekId}-label`} className="sr-only">
            {t('availableWeekLabel', { firstName })}
          </span>
          <ul className="flex flex-col gap-1">
            {week
              .filter(({ ranges }) => ranges.length > 0)
              .map(({ weekday, ranges }) => (
                <li key={weekday} aria-hidden className="flex items-baseline gap-2 text-body-sm">
                  <span className="w-10 shrink-0 font-semibold text-fg">
                    {t(`weekdays.${weekday}`)}
                  </span>
                  <span className="text-fg-secondary">
                    {ranges.map((range, index) => (
                      <span key={range} className="whitespace-nowrap">
                        {range}
                        {index < ranges.length - 1 ? ', ' : null}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ) : null}

      {next.length > 0 ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption font-semibold tracking-wide text-fg-secondary uppercase">
            {t('availableNext')}
          </p>
          <ul className="flex enter-stagger flex-wrap gap-1.5">
            {next.map((time) => (
              <li
                key={time.key}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-caption"
              >
                <ShellIcon name="clock" size={12} className="text-icon-brand" />
                <span className="font-medium text-fg">{time.dayLabel}</span>
                <span className="whitespace-nowrap text-fg-secondary">{rangeOf(time)}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <AvailabilityCalendar
        days={[...new Set(times.map((time) => time.isoDate))]}
        firstName={firstName}
      />

      {zoneNote ? <p className="text-caption text-fg-tertiary">{zoneNote}</p> : null}
    </div>
  );
}
