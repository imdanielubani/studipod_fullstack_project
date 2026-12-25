'use client';

import { Repeat, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Button } from '@/components/ui/button';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  FilterMenu,
  SearchField,
  SegmentedTabs,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';

import type { SubscriptionListQuery, SubscriptionRow, SubscriptionTab } from '../../api/contract';
import { usePlans, useSubscriptions } from '../../api/queries';
import { formatDay, pageSummary, renewalLabel, SUBSCRIPTION_STATUS } from '../../lib/format';
import { formatUsdPer } from '../../lib/money';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  NoBillingAccess,
  PersonCell,
  StatusPill,
  subscriptionHref,
} from '../billing-ui';

const SEARCH_DELAY_MS = 300;
const ANY = '';

const COLUMNS: ReadonlyArray<Column<SubscriptionRow>> = [
  {
    key: 'person',
    header: 'Candidate',
    width: 280,
    cell: (row) => <PersonCell user={row.user} />,
  },
  {
    key: 'plan',
    header: 'Plan',
    width: 130,
    cell: (row) => (
      <Link
        href={subscriptionHref(row.id)}
        className="font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {row.plan.name}
      </Link>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    width: 120,
    cell: (row) => <StatusPill status={SUBSCRIPTION_STATUS[row.status]} />,
  },
  {
    key: 'amount',
    header: 'Amount',
    width: 140,
    className: 'tabular-nums',
    cell: (row) => formatUsdPer(row.amountCents, row.interval),
  },
  { key: 'renews', header: 'Renews or ends', width: 170, cell: (row) => renewalLabel(row) },
  { key: 'started', header: 'Started', cell: (row) => formatDay(row.startedAt) },
];

const EMPTY_TABS: Record<Exclude<SubscriptionTab, 'all'>, string> = {
  active: 'No active subscriptions.',
  trialing: 'Nobody is on a trial.',
  past_due: 'No payments are overdue.',
  canceled: 'No cancelled subscriptions.',
};

/** Business › Billing › Subscriptions: everyone paying (or who paid) through Stripe. */
export function SubscriptionsPage() {
  const { canView } = useBillingPermissions();
  return (
    <>
      <PageHeader
        title="Subscriptions"
        description="Everyone who subscribed through Stripe, with their plan and when it renews."
        breadcrumb={[BILLING_CRUMB, { label: 'Subscriptions' }]}
      />
      <PageContent className="pt-4 md:pt-0">
        {canView ? <SubscriptionsList /> : <NoBillingAccess />}
      </PageContent>
    </>
  );
}

function SubscriptionsList() {
  const router = useRouter();
  const [status, setStatus] = useState<SubscriptionTab>('all');
  const [planId, setPlanId] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const listKey = [status, planId, search].join('|');
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: SubscriptionListQuery = { status, planId, search, page };
  const list = useSubscriptions(query);
  const plans = usePlans();
  const counts = list.data?.counts;

  const planOptions = [
    { value: ANY, label: 'All plans' },
    ...(plans.data?.items ?? [])
      .filter((plan) => !plan.isDefault)
      .map((plan) => ({ value: plan.id, label: plan.name })),
  ];
  const planLabel = planId ? planOptions.find((o) => o.value === planId)?.label : null;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load subscriptions"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No subscriptions match “${search}”`}
        description="Search looks at each candidate’s full name and email."
        action={
          <Button variant="secondary" onClick={() => setSearchInput('')}>
            Clear search
          </Button>
        }
      />
    );
  } else if (planId) {
    empty = (
      <ListState
        icon={SearchX}
        title={`Nobody here is on ${planLabel ?? 'this plan'}`}
        description="Try all plans, or another status."
        action={
          <Button variant="secondary" onClick={() => setPlanId(null)}>
            All plans
          </Button>
        }
      />
    );
  } else if (status !== 'all') {
    empty = <ListState icon={SearchX} title={EMPTY_TABS[status]} description="Try another tab." />;
  } else {
    empty = (
      <ListState
        icon={Repeat}
        tone="brand"
        title="No subscriptions yet"
        description="They show here as soon as a candidate subscribes to a paid plan."
      />
    );
  }

  const data = list.data;
  const rows = list.isError || !data ? [] : data.items;

  return (
    <ContentCard className="overflow-hidden shadow-elevation-sm">
      <Toolbar
        className="gap-3 lg:gap-4"
        tabs={
          <SegmentedTabs
            label="Subscription status"
            value={status}
            onChange={setStatus}
            tabs={[
              { key: 'all', label: 'All', count: counts?.all },
              { key: 'active', label: 'Active', count: counts?.active },
              { key: 'trialing', label: 'Trial', count: counts?.trialing },
              { key: 'past_due', label: 'Past due', count: counts?.past_due },
              { key: 'canceled', label: 'Cancelled', count: counts?.canceled },
            ]}
          />
        }
      >
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Name or email"
          label="Search subscriptions"
        />
        <FilterMenu
          label="Plan"
          phoneLabel="Plan"
          options={planOptions}
          value={planId ?? ANY}
          onChange={(next) => setPlanId(next || null)}
        />
      </Toolbar>
      {list.isPending ? (
        <ListSkeleton columns={COLUMNS} label="Loading subscriptions…" />
      ) : (
        <div aria-busy={list.isPlaceholderData || undefined}>
          <DataList
            label="Subscriptions"
            columns={COLUMNS}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.push(subscriptionHref(row.id))}
            empty={empty}
          />
          {data && rows.length > 0 ? (
            <Pagination
              page={data.page}
              pageCount={Math.max(1, data.totalPages)}
              onChange={(next) => setPageState({ page: next, key: listKey })}
              summary={[
                pageSummary(data.page, data.pageSize, rows.length, data.total, 'subscription'),
                ...(planLabel ? [planLabel] : []),
              ].join(' · ')}
              className="max-md:flex-col max-md:items-start"
            />
          ) : null}
        </div>
      )}
    </ContentCard>
  );
}
