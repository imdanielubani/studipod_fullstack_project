'use client';

import { ExternalLink, History, Scale, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  FilterMenu,
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';

import {
  HISTORY_PAGE_SIZE,
  type AppealRow,
  type DecisionKind,
  type DecisionRow,
} from '../../api/contract';
import { useAppealList, useDecisionList, useHistorySummary } from '../../api/queries';
import {
  DECISION_FILTERS,
  adminName,
  formatCount,
  formatPercent,
  formatWhen,
  plural,
  reasonLabel,
} from '../../lib/format';
import { ModerationListPage, RowChevron } from '../moderation-page';
import { AppealBadge, DecisionBadge, PersonCell, caseHref, userHref } from '../moderation-ui';
import { AppealDialog } from './appeal-dialog';

const SEARCH_DELAY_MS = 300;
type HistoryTab = 'decisions' | 'appeals';

const DECISION_COLUMNS: ReadonlyArray<Column<DecisionRow>> = [
  {
    key: 'report',
    header: 'Report',
    width: 160,
    cell: (row) => (
      <Link
        href={caseHref(row.case.id)}
        className="block min-w-0 rounded-sm focus-visible:shadow-focus focus-visible:outline-none"
      >
        <TwoLine primary={row.case.number} secondary={reasonLabel(row.reasonCategory)} />
      </Link>
    ),
  },
  {
    key: 'about',
    header: 'About',
    width: 250,
    cell: (row) => <TwoLine primary={row.person.fullName} secondary={row.person.shortId} />,
    cardCell: (row) => row.person.fullName,
  },
  {
    key: 'decision',
    header: 'Decision',
    width: 220,
    cell: (row) =>
      row.reversedAt ? (
        <span className="flex items-center gap-2">
          <DecisionBadge decision={row} />
          <span className="text-caption text-fg-secondary">changed</span>
        </span>
      ) : (
        <DecisionBadge decision={row} />
      ),
  },
  {
    key: 'by',
    header: 'Decided by',
    width: 180,
    cell: (row) => adminName(row.decidedBy),
    hideOnPhone: true,
  },
  { key: 'when', header: 'When', cell: (row) => formatWhen(row.createdAt) },
];

const appealColumns = (onOpen: (row: AppealRow) => void): ReadonlyArray<Column<AppealRow>> => [
  {
    key: 'appeal',
    header: 'Appeal',
    width: 150,
    cell: (row) => (
      <button
        type="button"
        onClick={() => onOpen(row)}
        className="block min-w-0 rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
      >
        <TwoLine primary={row.number} secondary={formatWhen(row.createdAt)} />
      </button>
    ),
    cardCell: (row) => (
      <button
        type="button"
        onClick={() => onOpen(row)}
        className="block min-w-0 text-left focus-visible:outline-none"
      >
        <TwoLine primary={`${row.number} · ${formatWhen(row.createdAt)}`} />
      </button>
    ),
  },
  {
    key: 'person',
    header: 'Person',
    width: 260,
    cell: (row) => (
      <PersonCell
        person={row.person}
        secondary={
          row.decision.kind === 'restrict' && row.decision.days
            ? `Restricted, ${plural(row.decision.days, 'day')}`
            : undefined
        }
      />
    ),
    cardCell: (row) => row.person.fullName,
  },
  {
    key: 'decision',
    header: 'Decision',
    width: 190,
    cell: (row) => <DecisionBadge decision={row.decision} />,
    hideOnPhone: true,
  },
  {
    key: 'report',
    header: 'Report',
    width: 120,
    cell: (row) => row.case.number,
    hideOnPhone: true,
  },
  {
    key: 'by',
    header: 'Decided by',
    width: 160,
    cell: (row) => adminName(row.decision.decidedBy),
    hideOnPhone: true,
  },
  { key: 'status', header: 'Status', cell: (row) => <AppealBadge status={row.status} /> },
];

const APPEAL_SHAPE = appealColumns(() => undefined);

/** Moderation › History: every decision, and appeals against them. */
export function HistoryPage() {
  const router = useRouter();
  const [tab, setTab] = useState<HistoryTab>('decisions');
  const [kind, setKind] = useState<DecisionKind | 'all'>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [appeal, setAppeal] = useState<AppealRow | null>(null);
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);
  const summary = useHistorySummary();
  const decisions = useDecisionList(
    { kind: kind === 'all' ? null : kind, search: term, page },
    tab === 'decisions',
  );
  const appeals = useAppealList({ status: 'all', search: term, page }, tab === 'appeals');
  const active = tab === 'decisions' ? decisions : appeals;
  const total = active.data?.total ?? 0;
  const shown = active.data?.items.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / HISTORY_PAGE_SIZE));
  const waiting = summary.data?.appealsWaiting ?? 0;
  const reset = () => setPage(1);

  const first = (page - 1) * HISTORY_PAGE_SIZE + 1;
  const range = (what: string) =>
    total > HISTORY_PAGE_SIZE
      ? `Showing ${first}–${first + shown - 1} of ${what}`
      : `Showing ${formatCount(shown)} of ${what}`;
  const kindLabel = DECISION_FILTERS.find((option) => option.value === kind)?.label ?? '';
  const footer =
    tab === 'decisions'
      ? `${range(kind === 'all' ? plural(total, 'decision') : `${formatCount(total)} ${kindLabel.toLowerCase()}`)} · newest first`
      : `${range(plural(total, 'appeal'))} · waiting first`;

  const decisionActions = (row: DecisionRow): RowAction[] => [
    {
      key: 'case',
      label: 'Open the report',
      icon: ExternalLink,
      onSelect: () => router.push(caseHref(row.case.id)),
    },
    {
      key: 'profile',
      label: 'Open profile',
      icon: UserRound,
      onSelect: () => router.push(userHref(row.person.id)),
    },
  ];

  const isFiltered = term !== '' || (tab === 'decisions' && kind !== 'all');
  const empty = active.isError ? (
    <LoadError
      title={tab === 'decisions' ? 'We couldn’t load decisions' : 'We couldn’t load appeals'}
      error={active.error}
      onRetry={() => void active.refetch()}
      isRetrying={active.isFetching}
    />
  ) : isFiltered ? (
    <NoResults
      title={term ? `Nothing matches “${term}”` : `No ${kindLabel.toLowerCase()} decisions`}
      description="Check the ID or the name, or clear the filters."
      clearLabel="Clear filters"
      onClear={() => {
        setSearch('');
        setKind('all');
        reset();
      }}
    />
  ) : (
    <ListEmpty
      icon={tab === 'decisions' ? History : Scale}
      title={tab === 'decisions' ? 'No decisions yet' : 'No appeals'}
      description={
        tab === 'decisions'
          ? 'Every decision shows here with who made it.'
          : 'People can appeal a decision within 14 days. Appeals show here.'
      }
    />
  );

  return (
    <ModerationListPage
      title="History"
      crumb="History"
      badge={
        waiting > 0 ? (
          <Badge tone="warning" showDot>
            {plural(waiting, 'appeal')} waiting
          </Badge>
        ) : null
      }
      description="Every decision made, and appeals against them."
      stats={
        summary.isSuccess
          ? [
              { label: 'Decisions', value: formatCount(summary.data.decisions) },
              { label: 'Last 7 days', value: formatCount(summary.data.last7Days) },
              {
                label: 'Changed on appeal',
                value: formatPercent(summary.data.changedOnAppealRate),
              },
            ]
          : undefined
      }
      toolbar={
        <Toolbar
          tabs={
            <SegmentedTabs
              label="History"
              value={tab}
              onChange={(next) => {
                setTab(next);
                reset();
              }}
              tabs={[
                { key: 'decisions', label: 'Decisions' },
                { key: 'appeals', label: 'Appeals', count: summary.data?.appealsWaiting },
              ]}
            />
          }
        >
          <SearchField
            value={search}
            onChange={(value) => {
              setSearch(value);
              reset();
            }}
            placeholder={tab === 'decisions' ? 'Report ID or user' : 'Appeal ID or user'}
            label={tab === 'decisions' ? 'Search decisions' : 'Search appeals'}
          />
          {tab === 'decisions' ? (
            <FilterMenu
              label="Decision"
              value={kind}
              onChange={(value) => {
                setKind(value as DecisionKind | 'all');
                reset();
              }}
              width={200}
              options={DECISION_FILTERS}
            />
          ) : null}
        </Toolbar>
      }
    >
      {tab === 'decisions' ? (
        decisions.isPending ? (
          <ListSkeleton columns={DECISION_COLUMNS} label="Loading decisions…" />
        ) : (
          <DataList
            label="Decisions"
            columns={DECISION_COLUMNS}
            rows={decisions.isError ? [] : (decisions.data?.items ?? [])}
            rowKey={(row) => row.id}
            menu={(row) => <RowMenu itemName={row.case.number} actions={decisionActions(row)} />}
            empty={empty}
          />
        )
      ) : appeals.isPending ? (
        <ListSkeleton columns={APPEAL_SHAPE} label="Loading appeals…" rows={4} />
      ) : (
        <DataList
          label="Appeals"
          columns={appealColumns(setAppeal)}
          rows={appeals.isError ? [] : (appeals.data?.items ?? [])}
          rowKey={(row) => row.id}
          onRowClick={setAppeal}
          menu={() => <RowChevron />}
          empty={empty}
        />
      )}
      {active.data && shown > 0 ? (
        <Pagination page={page} pageCount={pageCount} onChange={setPage} summary={footer} />
      ) : null}

      {appeal ? <AppealDialog appeal={appeal} onClose={() => setAppeal(null)} /> : null}
    </ModerationListPage>
  );
}
