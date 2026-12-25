'use client';

import Link from 'next/link';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  KpiTile,
  KpiTileSkeleton,
} from '@/features/dashboard-overview/components/dashboard-widgets';
import type { KpiCard } from '@/features/dashboard-overview/lib/present';

import type { BillingOverview } from '../../api/contract';
import { useBillingOverview } from '../../api/queries';
import { formatCount, formatDateTime } from '../../lib/format';
import { formatUsd } from '../../lib/money';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  billingHref,
  LoadErrorState,
  NoBillingAccess,
  Quiet,
  SettingsCard,
} from '../billing-ui';
import { StripeStatusCard } from '../stripe-status-card';
import { TransactionList } from '../transaction-list';
import { RevenueChart } from './revenue-chart';

const per = (count: number, one: string) => `${formatCount(count)} ${one}`;

/** The KPI tiles, in reading order: money first, then people. */
export function billingKpis(overview: BillingOverview): KpiCard[] {
  const {
    mrrCents,
    activeSubscriptions,
    trialing,
    pastDue,
    revenueThisMonthCents,
    refundsThisMonthCents,
    failedPaymentsThisMonth,
    newThisMonth,
    cancelledThisMonth,
  } = overview;
  return [
    {
      key: 'mrr',
      label: 'Monthly recurring revenue',
      value: formatUsd(mrrCents),
      detail: 'From active subscriptions',
    },
    {
      key: 'active',
      label: 'Active subscriptions',
      value: formatCount(activeSubscriptions),
      detail: `${per(trialing, 'on trial')} · ${per(pastDue, 'past due')}`,
    },
    {
      key: 'revenue',
      label: 'Revenue this month',
      value: formatUsd(revenueThisMonthCents),
      detail:
        refundsThisMonthCents > 0
          ? `${formatUsd(refundsThisMonthCents)} refunded`
          : 'Nothing refunded',
    },
    {
      key: 'failed',
      label: 'Failed payments this month',
      value: formatCount(failedPaymentsThisMonth),
      detail: failedPaymentsThisMonth === 0 ? 'None failed' : 'Stripe retries them automatically',
    },
    {
      key: 'new',
      label: 'New this month',
      value: formatCount(newThisMonth),
      detail: 'Subscriptions started',
    },
    {
      key: 'cancelled',
      label: 'Cancelled this month',
      value: formatCount(cancelledThisMonth),
      detail: 'Subscriptions ended',
    },
  ];
}

/** Business › Billing › Overview: revenue, subscriptions, recent payments and Stripe. */
export function BillingOverviewPage() {
  const { canView } = useBillingPermissions();
  const query = useBillingOverview(canView);
  const data = query.data;

  return (
    <>
      <PageHeader
        title="Billing overview"
        description="Revenue, subscriptions and payments. Everyone pays in US dollars."
        breadcrumb={[BILLING_CRUMB, { label: 'Overview' }]}
        badge={
          data ? (
            <Badge tone="success" showDot className="max-md:hidden">
              {`Updated ${formatDateTime(data.generatedAt)}`}
            </Badge>
          ) : undefined
        }
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoBillingAccess />
        ) : query.isPending ? (
          <OverviewSkeleton />
        ) : query.isError ? (
          <LoadErrorState
            title="We couldn’t load the billing overview"
            error={query.error}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        ) : (
          <OverviewBody overview={query.data} />
        )}
      </PageContent>
    </>
  );
}

function OverviewBody({ overview }: { overview: BillingOverview }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {billingKpis(overview).map((card, index) => (
          <KpiTile key={card.key} card={card} index={index} />
        ))}
      </div>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SettingsCard
            index={1}
            title="Revenue by month"
            subtitle="Payments taken and refunds made, last 12 months, in US dollars."
          >
            <RevenueChart months={overview.revenueByMonth} />
          </SettingsCard>
          <SettingsCard
            index={2}
            title="Recent transactions"
            action={
              <Link
                href={billingHref('/transactions')}
                className="rounded-sm text-caption font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                See all
              </Link>
            }
          >
            {overview.recentTransactions.length === 0 ? (
              <Quiet>No payments yet. They show here as soon as someone subscribes.</Quiet>
            ) : (
              <TransactionList items={overview.recentTransactions} />
            )}
          </SettingsCard>
        </div>
        <StripeStatusCard stripe={overview.stripe} index={3} />
      </div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy>
      <p role="status" className="sr-only">
        Loading the billing overview…
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <KpiTileSkeleton key={index} />
        ))}
      </div>
      <div className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-6 shadow-elevation-sm">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-56 w-full" />
      </div>
    </div>
  );
}
