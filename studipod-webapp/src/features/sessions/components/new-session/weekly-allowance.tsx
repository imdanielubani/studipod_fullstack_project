'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { shortDate } from '@/features/calendar/lib/calendar-dates';
import { cn } from '@/lib/utilities/cn';

import { zoned } from '../../lib/session-mapper';
import { useSessionsStore } from '../../lib/sessions-store';

/**
 * "3 of 10 sessions proposed this week": the weekly allowance from the booking rules, shown
 * where a session is started. Warns once it's used up, with the day it resets. Hidden with
 * the built-in sample, which has no allowance.
 */
export function WeeklyAllowance({ className }: { className?: string }) {
  const t = useTranslations('Sessions.live');
  const weekly = useSessionsStore((state) => state.weekly);
  // Nothing to count on a plan without a weekly limit.
  if (!weekly || weekly.limit === null) return null;
  const isFull = weekly.used >= weekly.limit;
  return (
    <p
      role="status"
      className={cn(
        'inline-flex animate-fade-in items-center gap-2 rounded-full px-3 py-1 text-body-sm',
        isFull ? 'bg-warning-bg text-warning-fg' : 'bg-subtle text-fg-secondary',
        className,
      )}
    >
      <ShellIcon name={isFull ? 'alert' : 'calendar'} size={14} />
      {isFull
        ? t('weeklyFull', { limit: weekly.limit, date: shortDate(zoned(weekly.resetsAt).date) })
        : t('weekly', { used: weekly.used, limit: weekly.limit })}
    </p>
  );
}
