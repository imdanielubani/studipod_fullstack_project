'use client';

import { Gift, SearchX, TimerOff } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  RowMenu,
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

import type { Entitlements, OverrideFilter, OverrideRow } from '../../api/contract';
import { useEntitlements, useOverrides } from '../../api/queries';
import {
  formatDay,
  LIMIT_ROWS,
  OVERRIDE_STATUS,
  overrideEnds,
  pageSummary,
} from '../../lib/format';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  LoadErrorState,
  NoBillingAccess,
  PersonCell,
  planHref,
  SettingsCard,
  StatusPill,
} from '../billing-ui';
import { EndOverrideDialog, GrantOverrideDialog } from './override-dialogs';

const SEARCH_DELAY_MS = 300;

const COLUMNS: ReadonlyArray<Column<OverrideRow>> = [
  { key: 'person', header: 'Candidate', width: 260, cell: (row) => <PersonCell user={row.user} /> },
  { key: 'plan', header: 'Plan', width: 110, cell: (row) => row.plan.name },
  {
    key: 'status',
    header: 'Status',
    width: 100,
    cell: (row) => <StatusPill status={OVERRIDE_STATUS[row.status]} />,
  },
  { key: 'starts', header: 'Started', width: 120, cell: (row) => formatDay(row.startsAt) },
  { key: 'ends', header: 'Ends', width: 130, cell: (row) => overrideEnds(row) },
  {
    key: 'by',
    header: 'Granted by',
    width: 140,
    cell: (row) => row.grantedByName ?? 'Not recorded',
  },
  {
    key: 'reason',
    header: 'Reason',
    cell: (row) => <span className="line-clamp-2 break-words">{row.reason}</span>,
  },
];

/** Business › Billing › Entitlements: what each plan allows, and complimentary plans. */
export function EntitlementsPage() {
  const { canView, canManage } = useBillingPermissions();
  const [isGranting, setIsGranting] = useState(false);
  const grantButton = canManage ? (
    <Button onClick={() => setIsGranting(true)} aria-haspopup="dialog">
      <Gift aria-hidden className="size-4" />
      Grant complimentary plan
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title="Entitlements"
        description="What each plan lets someone do, and who has a plan for free."
        breadcrumb={[BILLING_CRUMB, { label: 'Entitlements' }]}
        actions={grantButton}
        actionsFromDesktop
      />
      <PageContent className="flex flex-col gap-5 pt-4 md:pt-0">
        {canView ? (
          <>
            <LimitsMatrix />
            <OverridesList canManage={canManage} grantButton={grantButton} />
          </>
        ) : (
          <NoBillingAccess />
        )}
      </PageContent>
      {isGranting ? <GrantOverrideDialog onClose={() => setIsGranting(false)} /> : null}
    </>
  );
}

function EditLink({ plan, canManage }: { plan: { id: string; name: string }; canManage: boolean }) {
  return (
    <Link
      href={planHref(plan.id)}
      aria-label={`${canManage ? 'Edit limits' : 'View'} for ${plan.name}`}
      className="rounded-sm text-caption font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {canManage ? 'Edit limits' : 'View plan'}
    </Link>
  );
}

function LimitsMatrix() {
  const { canManagePlans } = useBillingPermissions();
  const query = useEntitlements();
  return (
    <SettingsCard
      index={0}
      title="Plan limits"
      subtitle="The app enforces these straight away. Edit them on each plan."
    >
      {query.isPending ? (
        <div role="status" aria-label="Loading plan limits…" className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((row) => (
            <Skeleton key={row} className="h-4 w-full" />
          ))}
        </div>
      ) : query.isError ? (
        <LoadErrorState
          title="We couldn’t load the plan limits"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
          placement="section"
        />
      ) : (
        <Matrix plans={query.data.plans} canManage={canManagePlans} />
      )}
    </SettingsCard>
  );
}

function Matrix({ plans, canManage }: { plans: Entitlements['plans']; canManage: boolean }) {
  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[560px] border-collapse text-left">
          <thead>
            <tr className="border-b border-line">
              <th
                scope="col"
                className="py-3 pr-4 text-overline font-semibold text-fg-secondary uppercase"
              >
                Limit
              </th>
              {plans.map((plan) => (
                <th key={plan.id} scope="col" className="py-3 pr-4 align-bottom">
                  <span className="flex flex-col gap-0.5">
                    <span className="text-body-sm font-semibold text-fg">{plan.name}</span>
                    <EditLink plan={plan} canManage={canManage} />
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {LIMIT_ROWS.map((row) => (
              <tr key={row.key} className="border-b border-line last:border-b-0">
                <th scope="row" className="py-3 pr-4 text-body-sm font-normal text-fg-secondary">
                  {row.label}
                </th>
                {plans.map((plan) => (
                  <td key={plan.id} className="py-3 pr-4 text-body-sm font-medium text-fg">
                    {row.value(plan.limits)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="flex flex-col gap-3 md:hidden" aria-label="Plan limits">
        {plans.map((plan) => (
          <li key={plan.id} className="flex flex-col gap-2 rounded-lg border border-line p-3.5">
            <span className="flex items-center justify-between gap-3">
              <span className="text-body-md font-semibold text-fg">{plan.name}</span>
              <EditLink plan={plan} canManage={canManage} />
            </span>
            <dl className="flex flex-col gap-1.5">
              {LIMIT_ROWS.map((row) => (
                <div key={row.key} className="flex justify-between gap-3 text-caption">
                  <dt className="text-fg-secondary">{row.label}</dt>
                  <dd className="text-right font-medium text-fg">{row.value(plan.limits)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}

const EMPTY: Record<OverrideFilter, { title: string; description: string }> = {
  active: {
    title: 'No complimentary plans',
    description: 'Grant one to give someone a paid plan’s limits without paying.',
  },
  ended: { title: 'Nothing has ended yet', description: 'Ended and expired plans show here.' },
  all: {
    title: 'No complimentary plans yet',
    description: 'Grant one to give someone a paid plan’s limits without paying.',
  },
};

function OverridesList({ canManage, grantButton }: { canManage: boolean; grantButton: ReactNode }) {
  const [status, setStatus] = useState<OverrideFilter>('active');
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const [ending, setEnding] = useState<OverrideRow | null>(null);
  const listKey = [status, search].join('|');
  const page = pageState.key === listKey ? pageState.page : 1;
  const list = useOverrides({ status, search, page });
  const data = list.data;
  const rows = list.isError || !data ? [] : data.items;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load complimentary plans"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`Nobody matches “${search}”`}
        description="Search looks at each candidate’s full name and email."
        action={
          <Button variant="secondary" onClick={() => setSearchInput('')}>
            Clear search
          </Button>
        }
      />
    );
  } else {
    empty = (
      <ListState
        icon={Gift}
        tone={status === 'ended' ? 'neutral' : 'brand'}
        {...EMPTY[status]}
        action={status === 'ended' ? undefined : (grantButton ?? undefined)}
      />
    );
  }

  return (
    <ContentCard className="overflow-hidden shadow-elevation-sm">
      <div className="px-5 pt-5">
        <h2 className="text-h4 font-semibold text-fg">Complimentary plans</h2>
        <p className="text-body-sm text-fg-secondary">
          People given a paid plan for free, for a number of days or until someone ends it.
        </p>
      </div>
      <Toolbar
        className="gap-3 lg:gap-4"
        action={grantButton}
        showActionOnPhone={rows.length > 0}
        tabs={
          <SegmentedTabs
            label="Complimentary plan status"
            value={status}
            onChange={setStatus}
            tabs={[
              { key: 'active', label: 'Active' },
              { key: 'ended', label: 'Ended' },
              { key: 'all', label: 'All' },
            ]}
          />
        }
      >
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Name or email"
          label="Search complimentary plans"
        />
      </Toolbar>
      {list.isPending ? (
        <ListSkeleton columns={COLUMNS} label="Loading complimentary plans…" />
      ) : (
        <div aria-busy={list.isPlaceholderData || undefined}>
          <DataList
            label="Complimentary plans"
            columns={COLUMNS}
            rows={rows}
            rowKey={(row) => row.id}
            menu={(row) =>
              canManage && row.status === 'active' ? (
                <RowMenu
                  itemName={`${row.user?.fullName ?? 'this person'}’s ${row.plan.name}`}
                  actions={[
                    {
                      key: 'end',
                      label: 'End now',
                      icon: TimerOff,
                      tone: 'danger',
                      onSelect: () => setEnding(row),
                    },
                  ]}
                />
              ) : null
            }
            empty={empty}
          />
          {data && rows.length > 0 ? (
            <Pagination
              page={data.page}
              pageCount={Math.max(1, data.totalPages)}
              onChange={(next) => setPageState({ page: next, key: listKey })}
              summary={pageSummary(
                data.page,
                data.pageSize,
                rows.length,
                data.total,
                'complimentary plan',
              )}
              className="max-md:flex-col max-md:items-start"
            />
          ) : null}
        </div>
      )}
      {ending ? <EndOverrideDialog row={ending} onClose={() => setEnding(null)} /> : null}
    </ContentCard>
  );
}
