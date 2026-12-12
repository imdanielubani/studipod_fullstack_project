'use client';

import { ExternalLink, Flag, ShieldCheck, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Toolbar } from '@/features/examination-management/components/shared/catalogue-page';
import {
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import {
  ListEmpty,
  LoadError,
  NoResults,
} from '@/features/examination-management/components/shared/states';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';

import {
  BLOCKS_PAGE_SIZE,
  type BlockRow,
  type BlockTab,
  type ModerationPerson,
  type SeveralBlocksRow,
} from '../../api/contract';
import { useBlockList, useBlocksSummary, useSeveralBlocks } from '../../api/queries';
import { formatCount, formatWhen, plural } from '../../lib/format';
import { useModerationPermissions } from '../../lib/permissions';
import { ModerationListPage } from '../moderation-page';
import { PersonCell, caseHref, userHref } from '../moderation-ui';
import { OpenReportDialog } from './open-report-dialog';

const SEARCH_DELAY_MS = 300;

const SOURCE_LABELS: Record<string, string> = {
  messages: 'Messages',
  partners: 'Find partners',
};

function reportsLabel(row: SeveralBlocksRow): string {
  const parts = [
    row.reports.open > 0 ? `${formatCount(row.reports.open)} open` : null,
    row.reports.closed > 0 ? `${formatCount(row.reports.closed)} closed` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'None';
}

const SEVERAL_COLUMNS: ReadonlyArray<Column<SeveralBlocksRow>> = [
  {
    key: 'person',
    header: 'Person',
    width: 300,
    cell: (row) => <PersonCell person={row.person} link />,
  },
  {
    key: 'blockedBy',
    header: 'Blocked by',
    width: 150,
    cell: (row) => plural(row.blockedBy, 'person', 'people'),
  },
  {
    key: 'last30',
    header: 'Last 30 days',
    width: 150,
    cell: (row) => formatCount(row.last30Days),
    hideOnPhone: true,
  },
  { key: 'reports', header: 'Reports', width: 170, cell: reportsLabel },
  { key: 'latest', header: 'Latest block', cell: (row) => formatWhen(row.latestBlockAt) },
];

const ALL_COLUMNS: ReadonlyArray<Column<BlockRow>> = [
  {
    key: 'blocked',
    header: 'Person blocked',
    width: 300,
    cell: (row) => <PersonCell person={row.blocked} link />,
  },
  {
    key: 'blocker',
    header: 'Blocked by',
    width: 260,
    cell: (row) => <PersonCell person={row.blocker} link />,
    cardCell: (row) => row.blocker.fullName,
  },
  { key: 'when', header: 'When', width: 180, cell: (row) => formatWhen(row.createdAt) },
  {
    key: 'source',
    header: 'Where',
    cell: (row) => SOURCE_LABELS[row.source] ?? row.source,
    hideOnPhone: true,
  },
];

/** Moderation › Blocks: candidates who blocked each other, and who is blocked by several. */
export function BlocksPage() {
  const router = useRouter();
  const { canManage } = useModerationPermissions();
  const [tab, setTab] = useState<BlockTab>('several');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reporting, setReporting] = useState<{
    person: ModerationPerson;
    blockedBy: number;
  } | null>(null);
  const term = useDebouncedValue(search.trim(), SEARCH_DELAY_MS);
  const summary = useBlocksSummary();
  const query = { tab, search: term, page };
  const several = useSeveralBlocks(query, tab === 'several');
  const all = useBlockList(query, tab === 'all');
  const active = tab === 'several' ? several : all;
  const total = active.data?.total ?? 0;
  const shown = active.data?.items.length ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / BLOCKS_PAGE_SIZE));

  const actionsFor = (
    person: ModerationPerson,
    openCaseId: string | null,
    blockedBy: number,
  ): RowAction[] => [
    {
      key: 'profile',
      label: 'Open profile',
      icon: UserRound,
      onSelect: () => router.push(userHref(person.id)),
    },
    ...(openCaseId
      ? [
          {
            key: 'case',
            label: 'Open the report',
            icon: ExternalLink,
            onSelect: () => router.push(caseHref(openCaseId)),
          },
        ]
      : canManage
        ? [
            {
              key: 'report',
              label: 'Open a report',
              icon: Flag,
              onSelect: () => setReporting({ person, blockedBy }),
            },
          ]
        : []),
  ];

  const first = (page - 1) * BLOCKS_PAGE_SIZE + 1;
  const footer =
    tab === 'several'
      ? `Showing ${formatCount(shown)} of ${plural(total, 'person', 'people')} · blocked by 3 or more`
      : total > BLOCKS_PAGE_SIZE
        ? `Showing ${first}–${first + shown - 1} of ${plural(total, 'block')} · newest first`
        : `Showing ${plural(total, 'block')} · newest first`;

  const empty = active.isError ? (
    <LoadError
      title="We couldn’t load blocks"
      error={active.error}
      onRetry={() => void active.refetch()}
      isRetrying={active.isFetching}
    />
  ) : term ? (
    <NoResults
      title={`No one matches “${term}”`}
      description="Check the name or the user ID, or clear the search."
      onClear={() => {
        setSearch('');
        setPage(1);
      }}
    />
  ) : (
    <ListEmpty
      icon={ShieldCheck}
      title={tab === 'several' ? 'No one is blocked by several people' : 'No blocks yet'}
      description={
        tab === 'several'
          ? 'People blocked by 3 or more candidates show here.'
          : 'When candidates block each other, it shows here.'
      }
    />
  );

  return (
    <ModerationListPage
      title="Blocks"
      crumb="Blocks"
      description="Candidates who blocked each other. Only the person who blocked someone can undo it."
      phoneDescription="Candidates who blocked each other."
      stats={
        summary.isSuccess
          ? [
              { label: 'Blocks', value: formatCount(summary.data.total) },
              { label: 'Last 7 days', value: formatCount(summary.data.last7Days) },
              { label: 'Blocked by 3 or more', value: formatCount(summary.data.blockedBy3OrMore) },
            ]
          : undefined
      }
      toolbar={
        <Toolbar
          tabs={
            <SegmentedTabs
              label="Blocks"
              value={tab}
              onChange={(next) => {
                setTab(next);
                setPage(1);
              }}
              tabs={[
                {
                  key: 'several',
                  label: 'Blocked by several people',
                  compactLabel: 'Several',
                  count: summary.data?.blockedBy3OrMore,
                },
                { key: 'all', label: 'All blocks', count: summary.data?.total },
              ]}
            />
          }
        >
          <SearchField
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
            placeholder="Name or user ID"
            label="Search blocks"
          />
        </Toolbar>
      }
    >
      {tab === 'several' ? (
        several.isPending ? (
          <ListSkeleton columns={SEVERAL_COLUMNS} label="Loading blocks…" rows={6} />
        ) : (
          <DataList
            label="People blocked by several candidates"
            columns={SEVERAL_COLUMNS}
            rows={several.isError ? [] : (several.data?.items ?? [])}
            rowKey={(row) => row.person.id}
            menu={(row) => (
              <RowMenu
                itemName={row.person.fullName}
                actions={actionsFor(row.person, row.openCaseId, row.blockedBy)}
              />
            )}
            empty={empty}
          />
        )
      ) : all.isPending ? (
        <ListSkeleton columns={ALL_COLUMNS} label="Loading blocks…" />
      ) : (
        <DataList
          label="All blocks"
          columns={ALL_COLUMNS}
          rows={all.isError ? [] : (all.data?.items ?? [])}
          rowKey={(row) => `${row.blocker.id}:${row.blocked.id}:${row.createdAt}`}
          menu={(row) => (
            <RowMenu
              itemName={row.blocked.fullName}
              actions={actionsFor(row.blocked, row.openCaseId, 1)}
            />
          )}
          empty={empty}
        />
      )}
      {active.data && shown > 0 ? (
        <Pagination page={page} pageCount={pageCount} onChange={setPage} summary={footer} />
      ) : null}

      {reporting ? (
        <OpenReportDialog
          person={reporting.person}
          blockedBy={reporting.blockedBy}
          onClose={() => setReporting(null)}
        />
      ) : null}
    </ModerationListPage>
  );
}
