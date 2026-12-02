'use client';

import { GraduationCap, Inbox, Link2, Plus, UserRound, X } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';

import type { CatalogueRequest, RequestListStatus } from '../../api/contract';
import {
  useCountries,
  useExams,
  useProfessionGroups,
  useProfessions,
  useRequestCounts,
  useRequests,
} from '../../api/queries';
import {
  declineReasonLabel,
  formatAge,
  formatCount,
  formatDay,
  formatRecent,
  matchesQuery,
  plural,
} from '../../lib/format';
import { CataloguePage, Toolbar, useCataloguePermissions } from '../shared/catalogue-page';
import {
  FilterMenu,
  RowMenu,
  SearchField,
  SegmentedTabs,
  type RowAction,
} from '../shared/controls';
import {
  DataList,
  ListSkeleton,
  Pagination,
  TwoLine,
  usePage,
  type Column,
} from '../shared/data-list';
import { CountryName, ListEmpty, LoadError, NoResults } from '../shared/states';
import { AddRequestDialog, DeclineRequestDialog, MatchRequestDialog } from './request-dialogs';

type TypeFilter = 'all' | CatalogueRequest['type'];
type Dialog = { kind: 'add' | 'match' | 'decline'; request: CatalogueRequest };

const typeColumn: Column<CatalogueRequest> = {
  key: 'type',
  header: 'Type',
  width: 140,
  cell: (r) => <Badge tone="info">{r.type === 'exam' ? 'Exam' : 'Profession'}</Badge>,
};
const countryColumn: Column<CatalogueRequest> = {
  key: 'country',
  header: 'Country',
  width: 190,
  cell: (r) =>
    r.countryCode && r.countryName ? (
      <CountryName code={r.countryCode} name={r.countryName} />
    ) : (
      'Any country'
    ),
};
/** "1 Dec 2026 · Aisha Bello". */
const resolvedLine = (r: CatalogueRequest) =>
  r.resolvedAt ? `${formatDay(r.resolvedAt)}${r.resolvedBy ? ` · ${r.resolvedBy.name}` : ''}` : '';
/** "Added as PLAB 2" / "Matched to Nurse or midwife". */
const outcome = (r: CatalogueRequest) =>
  `${r.status === 'matched' ? 'Matched to' : 'Added as'} ${r.resultName ?? r.name}`;
const askedTitle = (r: CatalogueRequest) => (
  <TwoLine primary={r.name} secondary={`${plural(r.askedCount, 'candidate')} asked`} />
);

const COLUMNS: Record<RequestListStatus, ReadonlyArray<Column<CatalogueRequest>>> = {
  waiting: [
    {
      key: 'name',
      header: 'Request',
      width: 300,
      cell: (r) => (
        <TwoLine primary={r.name} secondary={`First asked ${formatDay(r.firstAskedAt)}`} />
      ),
    },
    typeColumn,
    countryColumn,
    {
      key: 'asked',
      header: 'Asked by',
      width: 150,
      cell: (r) => plural(r.askedCount, 'candidate'),
    },
    { key: 'last', header: 'Last asked', cell: (r) => formatRecent(r.lastAskedAt) },
  ],
  added: [
    { key: 'name', header: 'Request', width: 300, cell: askedTitle },
    typeColumn,
    countryColumn,
    {
      key: 'result',
      header: 'Result',
      width: 150,
      cell: (r) => (
        <Badge tone="success" showDot>
          {r.status === 'matched' ? 'Matched' : 'Added'}
        </Badge>
      ),
    },
    {
      key: 'resolved',
      header: 'What happened',
      cell: (r) => <TwoLine primary={outcome(r)} secondary={resolvedLine(r) || undefined} />,
      cardCell: (r) => (r.resolvedAt ? `${outcome(r)} · ${formatDay(r.resolvedAt)}` : outcome(r)),
    },
  ],
  declined: [
    { key: 'name', header: 'Request', width: 300, cell: askedTitle },
    typeColumn,
    countryColumn,
    {
      key: 'result',
      header: 'Result',
      width: 150,
      cell: () => (
        <Badge tone="neutral" showDot>
          Declined
        </Badge>
      ),
    },
    {
      key: 'reason',
      header: 'Reason',
      cell: (r) => (
        <span title={r.declineMessage ?? undefined} className="block min-w-0">
          <TwoLine
            primary={declineReasonLabel(r.declineReason, r.type)}
            secondary={resolvedLine(r) || undefined}
          />
        </span>
      ),
      cardCell: (r) => declineReasonLabel(r.declineReason, r.type),
    },
  ],
};

const EMPTY: Record<RequestListStatus, { title: string; description: string }> = {
  waiting: {
    title: 'No requests waiting',
    description:
      'When candidates can’t find their exam or profession in onboarding, their “Request it” shows here.',
  },
  added: {
    title: 'Nothing added yet',
    description: 'Requests you add or match to the catalogue show here.',
  },
  declined: {
    title: 'Nothing declined',
    description: 'Requests you decline show here with the reason candidates saw.',
  },
};

/** Requests: everything candidates sent with "Request it" in onboarding. */
export function RequestsPage() {
  const { canManage } = useCataloguePermissions();
  const [status, setStatus] = useState<RequestListStatus>('waiting');
  const [type, setType] = useState<TypeFilter>('all');
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const counts = useRequestCounts();
  const requests = useRequests(status);
  // The lists the add and match dialogs choose from.
  const countries = useCountries();
  const groups = useProfessionGroups();
  const exams = useExams();
  const professions = useProfessions();

  const all = requests.data ?? [];
  const visible = all.filter(
    (r) => (type === 'all' || r.type === type) && matchesQuery(query, r.name, ...r.details),
  );
  const paging = usePage(visible, `${status}|${type}|${query}`);
  const close = () => setDialog(null);

  const actionsFor = (r: CatalogueRequest): RowAction[] => {
    if (!canManage || r.status !== 'waiting') return [];
    const isExam = r.type === 'exam';
    return [
      {
        key: 'add',
        label: isExam ? 'Add to the catalogue' : 'Add to professions',
        icon: Plus,
        onSelect: () => setDialog({ kind: 'add', request: r }),
      },
      {
        key: 'match',
        label: isExam ? 'Match to an existing exam' : 'Match to an existing profession',
        icon: Link2,
        onSelect: () => setDialog({ kind: 'match', request: r }),
      },
      {
        key: 'decline',
        label: 'Decline',
        icon: X,
        tone: 'danger',
        onSelect: () => setDialog({ kind: 'decline', request: r }),
      },
    ];
  };

  const typeCount = (t: CatalogueRequest['type']) => all.filter((r) => r.type === t).length;
  const label = status === 'waiting' ? 'waiting request' : `${status} request`;
  const summary =
    paging.from === 1 && paging.to === visible.length
      ? `Showing ${plural(visible.length, label)}`
      : `Showing ${paging.from}–${paging.to} of ${plural(visible.length, label)}`;

  return (
    <CataloguePage
      title="Requests"
      description="Exams and professions candidates asked for with “Request it”. Add, match or decline them."
      phoneDescription="Exams and professions candidates asked for. Add, match or decline them."
      stats={
        counts.isSuccess
          ? [
              { label: 'Waiting', value: formatCount(counts.data.waiting) },
              { label: 'Candidates waiting', value: formatCount(counts.data.candidatesWaiting) },
              { label: 'Oldest', value: formatAge(counts.data.oldestWaitingAt) },
            ]
          : undefined
      }
      toolbar={
        <Toolbar
          tabs={
            <SegmentedTabs
              label="Request status"
              value={status}
              onChange={setStatus}
              tabs={[
                { key: 'waiting', label: 'Waiting', count: counts.data?.waiting },
                { key: 'added', label: 'Added', count: counts.data?.added },
                { key: 'declined', label: 'Declined', count: counts.data?.declined },
              ]}
            />
          }
        >
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Request name"
            label="Search requests"
          />
          <FilterMenu
            label="Exams and professions"
            phoneLabel="Type"
            value={type}
            onChange={(value) => setType(value as TypeFilter)}
            width={230}
            options={[
              {
                value: 'all',
                label: 'Exams and professions',
                count: requests.isSuccess ? all.length : undefined,
                leading: <Inbox aria-hidden className="size-[18px] shrink-0 text-icon-strong" />,
              },
              {
                value: 'exam',
                label: 'Exams',
                count: requests.isSuccess ? typeCount('exam') : undefined,
                leading: (
                  <GraduationCap aria-hidden className="size-[18px] shrink-0 text-icon-strong" />
                ),
              },
              {
                value: 'profession',
                label: 'Professions',
                count: requests.isSuccess ? typeCount('profession') : undefined,
                leading: (
                  <UserRound aria-hidden className="size-[18px] shrink-0 text-icon-strong" />
                ),
              },
            ]}
          />
        </Toolbar>
      }
    >
      {requests.isPending ? (
        <ListSkeleton columns={COLUMNS[status]} label="Loading requests…" />
      ) : (
        <DataList
          label={`${status[0]?.toUpperCase()}${status.slice(1)} requests`}
          columns={COLUMNS[status]}
          rows={requests.isError ? [] : paging.rows}
          rowKey={(r) => r.id}
          menu={(r) => <RowMenu itemName={r.name} actions={actionsFor(r)} width={270} />}
          empty={
            requests.isError ? (
              <LoadError
                title="We couldn’t load requests"
                error={requests.error}
                onRetry={() => void requests.refetch()}
                isRetrying={requests.isFetching}
              />
            ) : all.length === 0 ? (
              <ListEmpty
                icon={Inbox}
                title={EMPTY[status].title}
                description={EMPTY[status].description}
              />
            ) : (
              <NoResults
                title={query ? `No requests match “${query.trim()}”` : 'No requests of this type'}
                description="Check the spelling or clear the search."
                onClear={() => {
                  setQuery('');
                  setType('all');
                }}
              />
            )
          }
        />
      )}
      {requests.isSuccess && visible.length > 0 ? (
        <Pagination
          page={paging.page}
          pageCount={paging.pageCount}
          onChange={paging.setPage}
          summary={summary}
        />
      ) : null}

      {dialog?.kind === 'add' ? (
        <AddRequestDialog
          request={dialog.request}
          onClose={close}
          countries={countries.data ?? []}
          groups={groups.data ?? []}
        />
      ) : null}
      {dialog?.kind === 'match' ? (
        <MatchRequestDialog
          request={dialog.request}
          onClose={close}
          exams={exams.data ?? []}
          professions={professions.data ?? []}
        />
      ) : null}
      {dialog?.kind === 'decline' ? (
        <DeclineRequestDialog request={dialog.request} onClose={close} />
      ) : null}
    </CataloguePage>
  );
}
