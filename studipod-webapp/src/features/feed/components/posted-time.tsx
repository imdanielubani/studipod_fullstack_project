'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { agoText } from '../api/adapt';
import { timeLeft, type Posted } from '../lib/expiry';
import { useFeedNow } from '../lib/feed-clock';
import { formatDatesInText } from '@/lib/utilities/date-text';

/**
 * "Just now", "5 mins ago", kept up to date while it is on screen. Uses the exact time it was
 * posted when known; sample posts keep their written label.
 */
export function useAgoLabel(item: Posted): string {
  const now = useFeedNow();
  if (now === null || !item.postedAt) return formatDatesInText(item.ago);
  return agoText(item.postedAt, now);
}

/**
 * "22h left" (then "45m left") before a post or reel leaves the Feed, counting down. Nothing
 * once it has gone, or when the exact time it was posted isn't known.
 */
export function TimeLeftLabel({ item, className }: { item: Posted; className?: string }) {
  const t = useTranslations('Feed.PostCard');
  const now = useFeedNow();
  const left = now === null ? null : timeLeft(item, now);
  if (!left) return null;
  const isHours = left.unit === 'hours';
  const count = left.count;
  return (
    <span className={cn('tabular-nums', className)}>
      <span className="sr-only">
        {isHours ? t('leftHoursLabel', { count }) : t('leftMinutesLabel', { count })}
      </span>
      <span aria-hidden>{isHours ? t('leftHours', { count }) : t('leftMinutes', { count })}</span>
    </span>
  );
}
