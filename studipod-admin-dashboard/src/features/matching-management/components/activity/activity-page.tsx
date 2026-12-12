'use client';

import type { Route } from 'next';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import {
  KpiTile,
  KpiTileSkeleton,
  WidgetSkeleton,
} from '@/features/dashboard-overview/components/dashboard-widgets';
import { SegmentedTabs } from '@/features/examination-management/components/shared/controls';

import { PERIODS, type MatchingActivity, type Period } from '../../api/contract';
import { useMatchingActivity } from '../../api/queries';
import { useMatchingPermissions } from '../../lib/permissions';
import { formatCount, formatPercent, formatReplyTime } from '../../lib/rules';
import { LoadErrorState, MATCHING_CRUMB, NoMatchingAccess } from '../matching-ui';
import { DailyChart, FunnelCard, ScoreBandsCard, SupplyCard } from './activity-charts';
import { RequestsLog } from './requests-log';

const PERIOD_LABELS: Record<Period, { label: string; short: string }> = {
  '7d': { label: 'Last 7 days', short: '7 days' },
  '30d': { label: 'Last 30 days', short: '30 days' },
  '90d': { label: 'Last 90 days', short: '90 days' },
};

const isPeriod = (value: string | null): value is Period =>
  value !== null && (PERIODS as ReadonlyArray<string>).includes(value);

function kpis(activity: MatchingActivity) {
  const { totals } = activity;
  return [
    {
      key: 'sent',
      label: 'Requests sent',
      value: formatCount(totals.sent),
      detail: `${formatCount(totals.pending)} still waiting for a reply`,
    },
    {
      key: 'accepted',
      label: 'Accepted',
      value: formatPercent(totals.acceptanceRate),
      detail: `${formatCount(totals.accepted)} accepted, ${formatCount(totals.declined)} declined, ${formatCount(totals.expired)} expired`,
    },
    {
      key: 'reply',
      label: 'Usual reply time',
      value: formatReplyTime(totals.medianReplyHours),
      detail: 'Half of the answers came faster',
    },
    {
      key: 'connections',
      label: 'New partners',
      value: formatCount(totals.newConnections),
      detail: `${formatCount(totals.removedConnections)} connections removed`,
    },
    {
      key: 'limit',
      label: 'Weekly limit reached',
      value: formatCount(totals.limitReached),
      detail: 'Times a candidate couldn’t send another request',
    },
    {
      key: 'safety',
      label: 'Blocks and reports',
      value: formatCount(totals.blocks + totals.reports),
      detail: `${formatCount(totals.blocks)} blocks, ${formatCount(totals.reports)} reports`,
    },
  ];
}

/** Matching › Activity: is matching working? Requests, partners, score bands and supply. */
export function MatchingActivityPage() {
  const { canView } = useMatchingPermissions();
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const requested = params.get('period');
  const period: Period = isPeriod(requested) ? requested : '30d';
  const activity = useMatchingActivity(period);

  const setPeriod = (next: Period) => {
    const query = next === '30d' ? '' : `?period=${next}`;
    router.replace(`${pathname}${query}` as Route, { scroll: false });
  };

  const data = activity.data;

  return (
    <>
      <PageHeader
        title="Matching activity"
        description="How candidates use Find partners: requests, new partners, which match ratings get accepted and where exams need more candidates."
        breadcrumb={[MATCHING_CRUMB, { label: 'Activity' }]}
        stats={
          data
            ? [
                { label: 'Requests', value: formatCount(data.totals.sent) },
                { label: 'Accepted', value: formatPercent(data.totals.acceptanceRate) },
                { label: 'New partners', value: formatCount(data.totals.newConnections) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
      />
      <PageContent>
        {!canView ? (
          <NoMatchingAccess />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="rounded-xl border border-line bg-surface p-2 shadow-elevation-sm md:w-fit">
              <SegmentedTabs
                label="Period"
                tabs={PERIODS.map((key) => ({
                  key,
                  label: PERIOD_LABELS[key].label,
                  compactLabel: PERIOD_LABELS[key].short,
                }))}
                value={period}
                onChange={setPeriod}
              />
            </div>

            {activity.isPending ? (
              <ActivitySkeleton />
            ) : activity.isError ? (
              <LoadErrorState
                title="We couldn’t load matching activity"
                error={activity.error}
                onRetry={() => void activity.refetch()}
                isRetrying={activity.isFetching}
              />
            ) : (
              <div
                key={activity.data.period}
                className="flex flex-col gap-5 transition-opacity data-[updating=true]:opacity-60"
                data-updating={activity.isPlaceholderData}
                aria-busy={activity.isPlaceholderData}
              >
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {kpis(activity.data).map((card, index) => (
                    <KpiTile key={card.key} card={card} index={index} />
                  ))}
                </div>
                <DailyChart daily={activity.data.daily} index={0} />
                <div className="grid items-start gap-5 lg:grid-cols-2">
                  <FunnelCard funnel={activity.data.funnel} index={1} />
                  <ScoreBandsCard bands={activity.data.scoreBands} index={2} />
                </div>
                <SupplyCard exams={activity.data.exams} index={3} />
              </div>
            )}

            <RequestsLog exams={data?.exams ?? []} index={4} />
          </div>
        )}
      </PageContent>
    </>
  );
}

function ActivitySkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy aria-label="Loading matching activity">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((key) => (
          <KpiTileSkeleton key={key} />
        ))}
      </div>
      <WidgetSkeleton />
      <div className="grid gap-5 lg:grid-cols-2">
        <WidgetSkeleton />
        <WidgetSkeleton />
      </div>
    </div>
  );
}
