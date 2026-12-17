'use client';

import { CloudOff, FolderPlus, ShieldAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';

import { PageContent, PageHeader, type HeaderStat } from '@/components/layout/page-header';
import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { hasPermission } from '@/config/navigation';
import { greetingFor } from '@/features/authentication/lib/identity';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { formatClockAt } from '@/lib/clock';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import type { DashboardOverview } from '../api/contract';
import { useDashboardOverview } from '../api/queries';
import {
  LOADING_VALUE,
  isHiddenForRole,
  isNewPlatform,
  kpiCards,
  nowStats,
  updatedAgo,
} from '../lib/present';
import {
  DashboardWidgets,
  ENTER,
  KpiTile,
  KpiTileSkeleton,
  WidgetSkeleton,
} from './dashboard-widgets';

const NO_PERMISSIONS: ReadonlyArray<string> = [];
const LOADING_STATS: HeaderStat[] = [
  { label: 'Active now', value: LOADING_VALUE },
  { label: 'Sessions in progress', value: LOADING_VALUE },
  { label: 'Open tickets', value: LOADING_VALUE },
];
const KPI_GRID = 'grid grid-cols-2 gap-3 md:gap-x-4 md:gap-y-6 lg:grid-cols-4';
/** A state in place of the overview: a card filling the content area, message centred. */
const STATE_CARD = cn(
  'flex items-center justify-center rounded-xl border border-line bg-surface px-6 py-16 shadow-elevation-sm',
  FULL_STATE_HEIGHT,
);

/** The current time, moved on every minute so "updated 3 min ago" stays true. */
function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Sidebar › Dashboard › Overview: real counts and short lists, only what the role may open. */
export function DashboardOverviewPage() {
  const { administrator } = useDisplayedSession();
  const permissions = administrator?.permissions ?? NO_PERMISSIONS;
  const canView = hasPermission(permissions, 'dashboard.view');
  const query = useDashboardOverview(canView);
  const now = useMinuteClock();

  const overview = query.data;
  const isStale = Boolean(overview) && query.isError;
  const isEmpty = overview ? isNewPlatform(overview) : false;

  let badge: ReactNode = null;
  let stats: ReadonlyArray<HeaderStat> = [];
  if (canView && overview) {
    stats = nowStats(overview);
    badge = isStale ? (
      <Badge tone="warning">Last updated {formatClockAt(query.dataUpdatedAt)}</Badge>
    ) : isEmpty ? (
      <Badge tone="neutral">No data yet</Badge>
    ) : (
      <Badge tone="success" showDot>
        Live · {updatedAgo(query.dataUpdatedAt, now)}
      </Badge>
    );
  } else if (canView && query.isPending) {
    stats = LOADING_STATS;
    badge = <Badge tone="neutral">Loading</Badge>;
  }

  return (
    <>
      <PageHeader
        title={greetingFor(now, administrator?.firstName ?? '')}
        badge={badge}
        description="What’s happening on StudiPod right now. Every number comes from real records."
        breadcrumb={[{ label: 'Dashboard', href: '/dashboard' }, { label: 'Overview' }]}
        stats={stats}
      />
      <PageContent className="pt-4 md:pt-0">
        <div className="flex flex-col gap-4 md:gap-6">
          {!canView ? (
            <div className={STATE_CARD}>
              <EmptyState
                icon={ShieldAlert}
                title="You don’t have access to this page"
                description="It needs the dashboard.view permission. Ask a Super Admin if you need it."
              />
            </div>
          ) : overview ? (
            <Loaded
              overview={overview}
              now={now}
              isStale={isStale}
              isEmpty={isEmpty}
              updatedAt={query.dataUpdatedAt}
              canOpenAuditLog={hasPermission(permissions, 'audit.view')}
            />
          ) : query.isError ? (
            <LoadFailed
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          ) : (
            <Loading />
          )}
        </div>
      </PageContent>
    </>
  );
}

function Loaded({
  overview,
  now,
  isStale,
  isEmpty,
  updatedAt,
  canOpenAuditLog,
}: {
  overview: DashboardOverview;
  now: Date;
  isStale: boolean;
  isEmpty: boolean;
  updatedAt: number;
  canOpenAuditLog: boolean;
}) {
  if (isHiddenForRole(overview)) {
    return (
      <div className={STATE_CARD}>
        <EmptyState
          icon={ShieldAlert}
          title="Nothing here for your role yet"
          description="The dashboard only shows numbers from modules your role can open. Ask a Super Admin if you need more."
        />
      </div>
    );
  }
  const cards = kpiCards(overview);
  return (
    <>
      {isStale ? (
        <Alert tone="warning" title={`These numbers are from ${formatClockAt(updatedAt)}`}>
          We’ll update them as soon as the connection is back.
        </Alert>
      ) : null}
      {cards.length > 0 ? (
        <div className={KPI_GRID}>
          {cards.map((card, index) => (
            <KpiTile key={card.key} card={card} index={index} />
          ))}
        </div>
      ) : null}
      {isEmpty ? (
        <div className={cn(STATE_CARD, ENTER)}>
          <EmptyState
            icon={FolderPlus}
            tone="brand"
            title="Nothing to show yet"
            description="Numbers and lists fill in after the first people join and study."
          />
        </div>
      ) : (
        <DashboardWidgets overview={overview} now={now} canOpenAuditLog={canOpenAuditLog} />
      )}
    </>
  );
}

function Loading() {
  return (
    <>
      <p role="status" className="sr-only">
        Loading the dashboard…
      </p>
      <div className={KPI_GRID}>
        {Array.from({ length: 8 }, (_, index) => (
          <KpiTileSkeleton key={index} />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
        {Array.from({ length: 4 }, (_, index) => (
          <WidgetSkeleton key={index} />
        ))}
      </div>
    </>
  );
}

function LoadFailed({
  error,
  onRetry,
  isRetrying,
}: {
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const reference = isApiError(error) ? error.requestId : undefined;
  return (
    <div className={cn(STATE_CARD, 'lg:min-h-[710px]')}>
      <EmptyState
        icon={CloudOff}
        tone="danger"
        title="We couldn’t load the dashboard"
        description={
          reference
            ? `Try again. If it keeps happening, quote reference ${reference}.`
            : 'Try again. If it keeps happening, check the status page.'
        }
        actions={
          <Button
            variant="secondary"
            onClick={onRetry}
            isLoading={isRetrying}
            loadingLabel="Trying again…"
          >
            Try again
          </Button>
        }
      />
    </div>
  );
}
