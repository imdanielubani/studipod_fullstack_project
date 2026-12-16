'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { SessionFeedbackPrompt } from '@/features/feedback/components/session-feedback-prompt';
import { ActionMenu } from '@/features/messaging/components/action-menu';
import { cn } from '@/lib/utilities/cn';

import { joinSessionRoom } from '../api/room-api';
import { SESSIONS_ROUTES } from '../lib/sample-sessions';
import { useSessionsStore } from '../lib/sessions-store';
import { useSessionMenuItems } from './session-card';
import { SessionDetails } from './session-details';
import { useSessionActions } from './use-session-actions';
import { SessionsSync } from './sessions-sync';
import { SessionsLoading } from './sessions-states';
import { useSessionsToday } from './use-sessions-today';

/**
 * A session on its own page (design "Session detail", phones and tablets): a breadcrumb back
 * to Sessions on tablet, and on phones the "Session" bar with Back and ⋯, with Join kept at
 * the bottom of the screen.
 */
export function SessionDetailScreen({ sessionId }: { sessionId: string }) {
  useSessionsToday();
  const t = useTranslations('Sessions');
  const router = useRouter();
  const session = useSessionsStore((state) =>
    state.upcoming.find((entry) => entry.id === sessionId),
  );
  // A completed session leaves Upcoming: while feedback is open, its page offers Rate.
  const toRate = useSessionsStore((state) =>
    state.history.find((entry) => entry.id === sessionId && entry.feedback?.status === 'open'),
  );
  const isInCalendar = useSessionsStore((state) => state.inCalendar.includes(sessionId));
  // With the API, the session isn't known until the list has loaded.
  const isLoading = useSessionsStore((state) => state.status === 'loading');
  const items = useSessionMenuItems(isInCalendar, session);
  const { onAction, dialogs } = useSessionActions({
    onCancelled: () => router.push(SESSIONS_ROUTES.list),
  });

  const trailing = useMemo(
    () =>
      session ? (
        <ActionMenu
          label={t('detail.moreLabel')}
          title={session.title}
          items={items}
          onSelect={(action) => onAction(action, session)}
          triggerClassName="grid size-11 cursor-pointer place-items-center rounded-md text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
        />
      ) : undefined,
    // The menu only changes with the session and its calendar state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [session, isInCalendar],
  );

  usePhonePageHeader({
    title: t('detail.phoneTitle'),
    backHref: SESSIONS_ROUTES.list,
    hasTabBar: false,
    trailing,
  });

  const backToRoom = () => {
    void joinSessionRoom(sessionId);
    notify.info({
      id: 'video-room',
      title: t('noShow.roomSoonTitle'),
      description: t('noShow.roomSoonBody'),
      dismissLabel: t('toasts.dismiss'),
    });
  };

  return (
    <div className="flex min-h-full min-w-0 flex-col gap-4 md:max-w-[720px] md:gap-5">
      <SessionsSync />
      <nav aria-label={t('detail.back')} className="hidden md:block">
        <ol className="flex items-center gap-2 text-body-md">
          <li>
            <Link
              href={SESSIONS_ROUTES.list}
              className="rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('detail.back')}
            </Link>
          </li>
          <li aria-hidden>
            <ShellIcon name="chev-right" size={16} className="text-icon" />
          </li>
          <li aria-current="page" className="truncate text-fg">
            {session?.title ?? toRate?.subject ?? t('detail.phoneTitle')}
          </li>
        </ol>
      </nav>

      {session ? (
        <div className="flex flex-1 animate-enter flex-col">
          <SessionDetails
            session={session}
            variant="page"
            isInCalendar={isInCalendar}
            onAction={onAction}
            onBackToRoom={backToRoom}
          />
        </div>
      ) : toRate ? (
        <SessionFeedbackPrompt session={toRate} />
      ) : isLoading ? (
        <SessionsLoading />
      ) : (
        <section className="mx-auto flex w-full max-w-[480px] animate-pop flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-8 text-center md:p-10">
          <span
            aria-hidden
            className="grid size-14 place-items-center rounded-full bg-brand-soft text-icon-brand"
          >
            <ShellIcon name="calendar" size={28} />
          </span>
          <h1 className="text-h3 font-semibold text-fg">{t('detail.notFoundTitle')}</h1>
          <p className="text-body-md text-fg-secondary">{t('detail.notFoundBody')}</p>
          <Link
            href={SESSIONS_ROUTES.list}
            className={cn(buttonVariants({ size: 'md' }), 'h-12 w-full md:h-10 md:w-auto')}
          >
            {t('detail.backToSessions')}
          </Link>
        </section>
      )}
      {dialogs}
    </div>
  );
}
