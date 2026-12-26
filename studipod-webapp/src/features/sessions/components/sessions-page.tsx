'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { SESSIONS_ROUTES, type SessionsTab } from '../lib/session-model';
import { useSessionsStore, type SessionsStatus } from '../lib/sessions-store';
import { HistoryView } from './history/history-view';
import { RequestsView } from './requests/requests-view';
import { SessionsSync } from './sessions-sync';
import { SessionsTabs } from './sessions-tabs';
import { SessionsEmpty, SessionsError, SessionsLoading } from './sessions-states';
import { UpcomingView } from './upcoming-view';
import { useSessionsToday } from './use-sessions-today';

type SessionsPageProps = { initialTab: SessionsTab };

type PageState = 'default' | 'loading' | 'error' | 'empty';

/** What the page shows for the API's state. */
function pageState(status: SessionsStatus, isEmpty: boolean): PageState {
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'error';
  return isEmpty ? 'empty' : 'default';
}

/** Practise now starts New session on an instant session. */
const PRACTISE_NOW_ROUTE = `${SESSIONS_ROUTES.newSession}?type=now` as Route;

/**
 * Sessions (design 17): the header with Practise now and New session, the Upcoming, Requests
 * and History tabs, and the loading, error and empty states. Phones get the extended "New
 * session" button above the tab bar instead of the header buttons.
 */
export function SessionsPage({ initialTab }: SessionsPageProps) {
  useSessionsToday();
  const t = useTranslations('Sessions');
  const router = useRouter();
  const pathname = usePathname();
  const baseId = useId();
  const [tab, setTab] = useState<SessionsTab>(initialTab);
  const upcomingCount = useSessionsStore((store) => store.upcoming.length);
  const requestsCount = useSessionsStore((store) => store.requests.length);
  const historyCount = useSessionsStore((store) => store.history.length);
  const status = useSessionsStore((store) => store.status);
  const retry = useSessionsStore((store) => store.retry);
  const shown = pageState(status, upcomingCount + requestsCount + historyCount === 0);

  const idFor = (value: SessionsTab) => ({
    tab: `${baseId}-tab-${value}`,
    panel: `${baseId}-panel-${value}`,
  });

  const changeTab = (next: SessionsTab) => {
    setTab(next);
    // Keep the tab in the address so Back and a reload return to it.
    const query = next === 'upcoming' ? '' : `?tab=${next}`;
    router.replace(`${pathname}${query}` as typeof pathname, { scroll: false });
  };

  const practiseNow = () => router.push(PRACTISE_NOW_ROUTE);

  const isEmpty = shown === 'empty';
  // The design keeps the tabs on the empty page too; Upcoming then shows the empty card.
  const hasTabs = shown === 'default' || isEmpty;

  return (
    <div
      className={cn(
        'flex min-w-0 flex-1 flex-col gap-4 md:gap-6',
        // Phones: room for the floating New session button, which the empty page doesn't show.
        isEmpty ? null : 'pb-24 md:pb-0',
      )}
    >
      <PageIntro
        title={t('title')}
        description={t('subtitle')}
        icon="video"
        actions={
          <>
            <Button variant="secondary" size="md" onClick={practiseNow}>
              <ShellIcon name="video" size={18} />
              {t('practiseNowButton')}
            </Button>
            <Link href={SESSIONS_ROUTES.newSession} className={buttonVariants({ size: 'md' })}>
              <ShellIcon name="plus" size={18} />
              {t('newSessionButton')}
            </Link>
          </>
        }
      />

      <SessionsSync />
      {shown === 'loading' ? <SessionsLoading /> : null}
      {shown === 'error' ? <SessionsError onRetry={() => retry?.()} /> : null}
      {hasTabs ? (
        <>
          <SessionsTabs
            value={tab}
            counts={{ upcoming: upcomingCount, requests: requestsCount }}
            onChange={changeTab}
            idFor={idFor}
          />
          <div
            key={tab}
            role="tabpanel"
            id={idFor(tab).panel}
            aria-labelledby={idFor(tab).tab}
            className="flex min-w-0 flex-1 animate-enter flex-col"
          >
            {tab === 'upcoming' && isEmpty ? <SessionsEmpty onPractiseNow={practiseNow} /> : null}
            {tab === 'upcoming' && !isEmpty ? <UpcomingView /> : null}
            {tab === 'requests' ? <RequestsView /> : null}
            {tab === 'history' ? <HistoryView /> : null}
          </div>
        </>
      ) : null}

      {/* Phones: the extended button floats above the tab bar. */}
      {!isEmpty ? (
        <Link
          href={SESSIONS_ROUTES.newSession}
          className={cn(
            buttonVariants({ size: 'md' }),
            'fixed right-4 bottom-[calc(81px+env(safe-area-inset-bottom))] z-20 h-12 animate-pop rounded-full px-5 shadow-elevation-md md:hidden',
          )}
        >
          <ShellIcon name="plus" size={20} />
          {t('newSessionButton')}
        </Link>
      ) : null}
    </div>
  );
}
