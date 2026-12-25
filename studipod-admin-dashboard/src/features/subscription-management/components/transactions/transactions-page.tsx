'use client';

import { Receipt, SearchX } from 'lucide-react';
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

import type {
  TransactionListQuery,
  TransactionRow,
  TransactionTypeFilter,
} from '../../api/contract';
import { useTransactions } from '../../api/queries';
import {
  formatDateTime,
  pageSummary,
  PAYMENT_STATUS_OPTIONS,
  REFUND_STATUS_OPTIONS,
  transactionStatus,
} from '../../lib/format';
import { useBillingPermissions } from '../../lib/permissions';
import { BILLING_CRUMB, NoBillingAccess, paymentHref, PersonCell, StatusPill } from '../billing-ui';
import { signedAmount } from '../transaction-list';

const SEARCH_DELAY_MS = 300;
const ANY = '';

const COLUMNS: ReadonlyArray<Column<TransactionRow>> = [
  {
    key: 'person',
    header: 'Candidate',
    width: 260,
    cell: (row) => <PersonCell user={row.user} />,
  },
  {
    key: 'description',
    header: 'Description',
    width: 230,
    cell: (row) => (
      <Link
        href={paymentHref(row.paymentId)}
        className="truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {row.description}
      </Link>
    ),
  },
  {
    key: 'type',
    header: 'Type',
    width: 100,
    cell: (row) => (row.type === 'refund' ? 'Refund' : 'Payment'),
  },
  {
    key: 'amount',
    header: 'Amount',
    width: 110,
    className: 'tabular-nums',
    cell: (row) => signedAmount(row),
  },
  {
    key: 'status',
    header: 'Status',
    width: 140,
    cell: (row) => <StatusPill status={transactionStatus(row.type, row.status)} />,
  },
  { key: 'date', header: 'Date', cell: (row) => formatDateTime(row.occurredAt) },
];

function statusOptions(type: TransactionTypeFilter) {
  if (type === 'payment') return PAYMENT_STATUS_OPTIONS;
  if (type === 'refund') return REFUND_STATUS_OPTIONS;
  const seen = new Set<string>();
  return [...PAYMENT_STATUS_OPTIONS, ...REFUND_STATUS_OPTIONS].filter((option) => {
    if (seen.has(option.value)) return false;
    seen.add(option.value);
    return true;
  });
}

/** Business › Billing › Transactions: every payment and refund, newest first. */
export function TransactionsPage() {
  const { canView } = useBillingPermissions();
  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every payment and refund, in US dollars. Open a payment to see its invoice or refund it."
        breadcrumb={[BILLING_CRUMB, { label: 'Transactions' }]}
      />
      <PageContent className="pt-4 md:pt-0">
        {canView ? <TransactionsList /> : <NoBillingAccess />}
      </PageContent>
    </>
  );
}

function TransactionsList() {
  const router = useRouter();
  const [type, setType] = useState<TransactionTypeFilter>('all');
  const [status, setStatus] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [pageState, setPageState] = useState({ page: 1, key: '' });
  const options = statusOptions(type);
  // A status that doesn't exist for the chosen type drops out.
  const activeStatus = status && options.some((o) => o.value === status) ? status : null;
  const listKey = [type, activeStatus, search].join('|');
  const page = pageState.key === listKey ? pageState.page : 1;
  const query: TransactionListQuery = { type, status: activeStatus, search, page };
  const list = useTransactions(query);
  const statusLabel = activeStatus ? options.find((o) => o.value === activeStatus)?.label : null;

  let empty: ReactNode;
  if (list.isError) {
    empty = (
      <ListError
        title="We couldn’t load transactions"
        error={list.error}
        onRetry={() => void list.refetch()}
        isRetrying={list.isFetching}
      />
    );
  } else if (search) {
    empty = (
      <ListState
        icon={SearchX}
        title={`No transactions match “${search}”`}
        description="Search looks at each candidate’s full name and email."
        action={
          <Button variant="secondary" onClick={() => setSearchInput('')}>
            Clear search
          </Button>
        }
      />
    );
  } else if (activeStatus || type !== 'all') {
    empty = (
      <ListState
        icon={SearchX}
        title="No transactions match these filters"
        description={[
          type === 'all' ? null : type === 'refund' ? 'Refunds' : 'Payments',
          statusLabel,
        ]
          .filter(Boolean)
          .join(', ')}
        action={
          <Button
            variant="secondary"
            onClick={() => {
              setType('all');
              setStatus(null);
            }}
          >
            Clear filters
          </Button>
        }
      />
    );
  } else {
    empty = (
      <ListState
        icon={Receipt}
        tone="brand"
        title="No transactions yet"
        description="Payments show here as soon as a candidate subscribes, and refunds when one is made."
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
            label="Transaction type"
            value={type}
            onChange={setType}
            tabs={[
              { key: 'all', label: 'All' },
              { key: 'payment', label: 'Payments' },
              { key: 'refund', label: 'Refunds' },
            ]}
          />
        }
      >
        <SearchField
          value={searchInput}
          onChange={setSearchInput}
          placeholder="Name or email"
          label="Search transactions"
        />
        <FilterMenu
          label="Status"
          phoneLabel="Status"
          options={[{ value: ANY, label: 'Any status' }, ...options]}
          value={activeStatus ?? ANY}
          onChange={(next) => setStatus(next || null)}
        />
      </Toolbar>
      {list.isPending ? (
        <ListSkeleton columns={COLUMNS} label="Loading transactions…" />
      ) : (
        <div aria-busy={list.isPlaceholderData || undefined}>
          <DataList
            label="Transactions"
            columns={COLUMNS}
            rows={rows}
            rowKey={(row) => row.id}
            onRowClick={(row) => router.push(paymentHref(row.paymentId))}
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
                'transaction',
              )}
              className="max-md:flex-col max-md:items-start"
            />
          ) : null}
        </div>
      )}
    </ContentCard>
  );
}
