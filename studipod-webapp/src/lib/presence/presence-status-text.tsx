'use client';

import { cn } from '@/lib/utilities/cn';

import { presenceLabel, presenceText, type PresenceStatus } from './presence-status';
import { useMinuteNow, usePresenceWords } from './use-presence';

type PresenceStatusTextProps = {
  status: PresenceStatus;
  /** The person's full name, for the screen reader text. */
  name: string;
  /** Show the small dot before the words (rows without an avatar dot). */
  withDot?: boolean;
  className?: string;
};

/**
 * "Online", "Last seen 12 min ago" or "Offline" under a name, with the full sentence for
 * screen readers ("Sarah Okafor is offline, last seen 12 min ago"). Nothing when their status
 * is hidden. The time refreshes every minute on its own, without re-rendering the list.
 */
export function PresenceStatusText({
  status,
  name,
  withDot = false,
  className,
}: PresenceStatusTextProps) {
  const words = usePresenceWords();
  const now = useMinuteNow();
  const text = presenceText(status, words, now);
  if (!status || !text) return null;
  const isOnline = status.state === 'online';
  return (
    <span
      data-presence-text={status.state}
      className={cn(
        'inline-flex animate-fade-in items-center gap-1.5 text-caption',
        isOnline ? 'font-medium text-success-fg' : 'text-fg-tertiary',
        className,
      )}
    >
      {withDot ? <PresenceDot isOnline={isOnline} /> : null}
      <span aria-hidden>{text}</span>
      <span className="sr-only">{presenceLabel(status, name, words, now)}</span>
    </span>
  );
}

/**
 * The status dot: filled green online, a hollow grey ring offline (so it never relies on
 * colour alone). Decorative: the words next to it, or the row's label, say the status.
 */
export function PresenceDot({ isOnline, className }: { isOnline: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      data-presence-dot={isOnline ? 'online' : 'offline'}
      className={cn(
        'inline-block size-2 shrink-0 rounded-full',
        'transition-colors duration-300 ease-out motion-reduce:transition-none',
        isOnline ? 'bg-icon-success' : 'border-[1.5px] border-line-strong bg-surface',
        className,
      )}
    />
  );
}
