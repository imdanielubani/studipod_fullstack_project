'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { StarIcon } from '@/features/feedback/components/rating-stars';
import { SAMPLE_HISTORY } from '@/features/sessions/lib/sample-history';
import {
  personOf,
  SESSIONS_ROUTES,
  type PastSession,
} from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { cn } from '@/lib/utilities/cn';

import {
  dismissRate,
  isRateDismissed,
  sessionToRate,
  subscribeRateDismissals,
} from '../lib/rate-prompt';
import { showDates } from '@/features/sessions/lib/session-dates';

type RatePromptProps = {
  /**
   * `live`: the candidate's own sessions (API, mock or sample), hidden once put away here.
   * `preview` (`?preview=rate`): the sample's session, always shown and nothing saved.
   */
  mode: 'live' | 'preview';
};

/**
 * "How was your session with Rahul Patel?" on Home: the most recent completed session whose
 * feedback is still open, with Rate session (its feedback page) and X, which hides that
 * session's prompt on this device. Once put away, the next most recent session with feedback
 * still open (and not put away) takes its place. It goes once the rating is given or feedback
 * closes.
 */
export function HomeRatePrompt({ mode }: RatePromptProps) {
  const history = useSessionsStore((state) => state.history);
  const sessions = mode === 'preview' ? SAMPLE_HISTORY : history;
  // Put away on this page: also covers blocked storage, and the preview (which saves nothing).
  const [hiddenIds, setHiddenIds] = useState<readonly string[]>([]);
  const isDismissed = (id: string) =>
    hiddenIds.includes(id) || (mode === 'live' && isRateDismissed(id));
  const sessionId = useSyncExternalStore(
    subscribeRateDismissals,
    () => sessionToRate(sessions, isDismissed)?.id ?? null,
    // Hidden until the device's choices are known, so a put-away prompt never flashes.
    () => null,
  );
  const session = sessions.find((entry) => entry.id === sessionId) ?? null;

  if (!session) return null;

  const dismiss = () => {
    setHiddenIds((ids) => [...ids, session.id]);
    if (mode === 'live') dismissRate(session.id);
  };
  // Keyed by session, so the next prompt enters afresh rather than reusing the last card.
  return <RateSessionCard key={session.id} session={session} onDismiss={dismiss} />;
}

type RateSessionCardProps = {
  session: PastSession;
  onDismiss: () => void;
};

export function RateSessionCard({ session, onDismiss }: RateSessionCardProps) {
  const t = useTranslations('Home.rate');
  const partner = personOf(session.partnerId);
  return (
    <section
      aria-labelledby="rate-session"
      className="relative flex animate-enter flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:flex-row md:items-center md:gap-4 md:py-4 md:pr-3 md:pl-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 pr-10 md:items-center md:pr-0">
        <span
          aria-hidden
          className="grid size-10 shrink-0 animate-pop place-items-center rounded-full bg-brand-soft text-icon-warning"
        >
          <StarIcon isFilled size={20} />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id="rate-session" className="text-body-md font-semibold break-words text-fg">
            {t('title', { name: partner.name })}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            {t('body', {
              subject: session.subject,
              date: showDates(session.date),
              closesAt: showDates(session.feedback?.closesAt ?? ''),
            })}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={SESSIONS_ROUTES.feedback(session.id)}
          className={cn(buttonVariants({ size: 'sm' }), 'h-12 w-full md:h-9 md:w-auto')}
        >
          {t('action')}
        </Link>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t('dismissLabel', { name: partner.name })}
          className="absolute top-2 right-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:static md:size-9"
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
    </section>
  );
}
