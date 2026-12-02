'use client';

import { Eye, EyeOff, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';

import type { CatalogueExam } from '../../api/contract';
import { useCountries, useDeleteExam, useExams, useSetExamLive } from '../../api/queries';
import { inUseFrom, notifyCatalogueFailure } from '../../lib/errors';
import { formatCount, formatDay, matchesQuery, plural } from '../../lib/format';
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
import { BlockedDialog, ConfirmDialog } from '../shared/dialogs';
import { CountryName, ListEmpty, LoadError, NoResults, StatusBadge } from '../shared/states';
import { ExamFormDialog } from './exam-form-dialog';

type Tab = 'all' | 'live' | 'hidden';
const ALL_COUNTRIES = 'all';
const IMPORT_PAGE = '/examinations/import-export';
const HEADERS = ['Exam', 'Country', 'Candidates', 'Status', 'Last updated'];

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit'; exam: CatalogueExam }
  | { kind: 'hide' | 'show' | 'delete'; exam: CatalogueExam }
  | { kind: 'blocked'; exam: CatalogueExam; candidates: number };

const COLUMNS: ReadonlyArray<Column<CatalogueExam>> = [
  {
    key: 'exam',
    header: 'Exam',
    className: 'w-[32%]',
    cell: (e) => <TwoLine primary={e.name} secondary={`ID ${e.id}`} />,
  },
  {
    key: 'country',
    header: 'Country',
    className: 'w-[19%]',
    cell: (e) => <CountryName code={e.countryCode} name={e.countryName} />,
  },
  {
    key: 'candidates',
    header: 'Candidates',
    className: 'w-[13%] tabular-nums',
    cell: (e) => formatCount(e.candidates),
  },
  {
    key: 'status',
    header: 'Status',
    className: 'w-[13%]',
    cell: (e) => <StatusBadge status={e.status} />,
  },
  {
    key: 'updated',
    header: 'Last updated',
    cell: (e) => (
      <>
        <span className="lg:hidden">{`${formatDay(e.updatedAt)}${e.updatedBy ? ` · ${e.updatedBy.name}` : ''}`}</span>
        <span className="max-lg:hidden">
          <TwoLine
            primary={formatDay(e.updatedAt)}
            secondary={e.updatedBy ? `by ${e.updatedBy.name}` : undefined}
          />
        </span>
      </>
    ),
  },
];

/** Exam catalogue: every exam candidates can choose, by country, live or hidden. */
export function ExamCataloguePage() {
  const { canManage, canImport } = useCataloguePermissions();
  const exams = useExams();
  const countries = useCountries();
  const setLive = useSetExamLive();
  const remove = useDeleteExam();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [country, setCountry] = useState(ALL_COUNTRIES);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const all = useMemo(() => exams.data ?? [], [exams.data]);
  const live = all.filter((e) => e.status === 'live').length;
  const hidden = all.length - live;
  const examCountries = useMemo(() => {
    const byCode = new Map(all.map((e) => [e.countryCode, e.countryName]));
    return [...byCode].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const visible = all.filter(
    (e) =>
      (tab === 'all' || e.status === tab) &&
      (country === ALL_COUNTRIES || e.countryCode === country) &&
      matchesQuery(query, e.name, e.id),
  );
  const paging = usePage(visible, `${tab}|${country}|${query}`);
  const close = () => setDialog(null);

  const changeStatus = async (exam: CatalogueExam, makeLive: boolean) => {
    try {
      await setLive.mutateAsync({ id: exam.id, live: makeLive });
      notify.success(
        makeLive
          ? {
              id: 'exam-shown',
              title: 'Exam shown',
              description: `${exam.name} is back in onboarding for ${exam.countryName}.`,
            }
          : {
              id: 'exam-hidden',
              title: 'Exam hidden',
              description: `New candidates can’t choose ${exam.name}. ${plural(exam.candidates, 'candidate')} keep it.`,
            },
      );
      close();
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    }
  };

  const deleteExam = async (exam: CatalogueExam) => {
    try {
      await remove.mutateAsync(exam.id);
      notify.success({
        id: 'exam-deleted',
        title: 'Exam deleted',
        description: `${exam.name} was removed from the catalogue.`,
      });
      close();
    } catch (error: unknown) {
      const inUse = inUseFrom(error);
      if (inUse)
        setDialog({ kind: 'blocked', exam, candidates: inUse.candidates ?? exam.candidates });
      else notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (exam: CatalogueExam): RowAction[] =>
    canManage
      ? [
          {
            key: 'edit',
            label: 'Edit details',
            icon: Pencil,
            onSelect: () => setDialog({ kind: 'edit', exam }),
          },
          exam.status === 'live'
            ? {
                key: 'hide',
                label: 'Hide from candidates',
                icon: EyeOff,
                onSelect: () => setDialog({ kind: 'hide', exam }),
              }
            : {
                key: 'show',
                label: 'Show to candidates',
                icon: Eye,
                onSelect: () => setDialog({ kind: 'show', exam }),
              },
          {
            key: 'delete',
            label: 'Delete exam',
            icon: Trash2,
            tone: 'danger',
            onSelect: () =>
              setDialog(
                exam.candidates > 0
                  ? { kind: 'blocked', exam, candidates: exam.candidates }
                  : { kind: 'delete', exam },
              ),
          },
        ]
      : [];

  const addButton = canManage ? (
    <Button onClick={() => setDialog({ kind: 'add' })}>
      <Plus aria-hidden className="size-4" />
      Add exam
    </Button>
  ) : null;

  const clearFilters = () => {
    setQuery('');
    setCountry(ALL_COUNTRIES);
    setTab('all');
  };

  const tabLabel = tab === 'all' ? '' : `${tab} `;
  const summary =
    paging.from === 1 && paging.to === visible.length
      ? `Showing ${paging.to} of ${plural(visible.length, `${tabLabel}exam`)}`
      : `Showing ${paging.from}–${paging.to} of ${plural(visible.length, `${tabLabel}exam`)}`;

  return (
    <CataloguePage
      title="Exam catalogue"
      description="The exams candidates choose in onboarding. Changes reach the webapp straight away."
      stats={
        exams.isSuccess
          ? [
              { label: 'Live', value: formatCount(live) },
              { label: 'Hidden', value: formatCount(hidden) },
              { label: 'Countries', value: formatCount(examCountries.length) },
            ]
          : undefined
      }
      actions={
        <>
          {canImport ? (
            <Link href={IMPORT_PAGE} className={buttonVariants({ variant: 'secondary' })}>
              Import CSV
            </Link>
          ) : null}
          {addButton}
        </>
      }
      toolbar={
        <Toolbar
          tabs={
            <SegmentedTabs
              label="Exam status"
              value={tab}
              onChange={setTab}
              tabs={[
                { key: 'all', label: 'All', count: exams.isSuccess ? all.length : undefined },
                { key: 'live', label: 'Live', count: exams.isSuccess ? live : undefined },
                { key: 'hidden', label: 'Hidden', count: exams.isSuccess ? hidden : undefined },
              ]}
            />
          }
        >
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Exam name or ID"
            label="Search exams"
          />
          <FilterMenu
            label="All countries"
            value={country}
            onChange={setCountry}
            options={[
              { value: ALL_COUNTRIES, label: 'All countries' },
              ...examCountries.map(([code, name]) => ({ value: code, label: name })),
            ]}
          />
          {addButton ? <div className="w-full lg:hidden [&>button]:w-full">{addButton}</div> : null}
        </Toolbar>
      }
    >
      {exams.isPending ? (
        <ListSkeleton headers={HEADERS} />
      ) : exams.isError ? (
        <LoadError
          title="We couldn’t load the catalogue"
          error={exams.error}
          onRetry={() => void exams.refetch()}
          isRetrying={exams.isFetching}
        />
      ) : all.length === 0 ? (
        <ListEmpty
          icon={GraduationCap}
          title="No exams in the catalogue yet"
          description="Add the first exam or import a list. Candidates can’t finish onboarding until their country has an exam."
          action={addButton}
        />
      ) : visible.length === 0 ? (
        query ? (
          <NoResults
            title={`No exams match "${query.trim()}"`}
            description="Check the spelling or clear the search. Candidates may have asked for it in Requests."
            onClear={() => setQuery('')}
          />
        ) : (
          <NoResults
            title="No exams here"
            description="Nothing matches these filters."
            onClear={clearFilters}
            clearLabel="Show all exams"
          />
        )
      ) : (
        <>
          <DataList
            label="Exams"
            columns={COLUMNS}
            rows={paging.rows}
            rowKey={(e) => e.id}
            menu={(e) => <RowMenu itemName={e.name} actions={actionsFor(e)} />}
          />
          <Pagination
            page={paging.page}
            pageCount={paging.pageCount}
            onChange={paging.setPage}
            summary={summary}
          />
        </>
      )}

      <ExamFormDialog
        open={dialog?.kind === 'add' || dialog?.kind === 'edit'}
        onClose={close}
        exam={dialog?.kind === 'edit' ? dialog.exam : undefined}
        countries={countries.data ?? []}
      />
      <ExamStatusDialogs
        dialog={dialog}
        onClose={close}
        isPending={setLive.isPending || remove.isPending}
        onChangeStatus={(exam, makeLive) => void changeStatus(exam, makeLive)}
        onDelete={(exam) => void deleteExam(exam)}
      />
    </CataloguePage>
  );
}

function ExamStatusDialogs({
  dialog,
  onClose,
  isPending,
  onChangeStatus,
  onDelete,
}: {
  dialog: Dialog | null;
  onClose: () => void;
  isPending: boolean;
  onChangeStatus: (exam: CatalogueExam, live: boolean) => void;
  onDelete: (exam: CatalogueExam) => void;
}) {
  const exam = dialog && dialog.kind !== 'add' ? dialog.exam : null;
  return (
    <>
      <ConfirmDialog
        open={dialog?.kind === 'hide'}
        onClose={onClose}
        onConfirm={() => exam && onChangeStatus(exam, false)}
        isPending={isPending}
        icon={EyeOff}
        title={`Hide ${exam?.name ?? ''} from candidates?`}
        description="Use this for exams that are retired or replaced. Nothing is deleted."
        effects={[
          'New candidates can’t choose it in onboarding or the Exam directory',
          `The ${plural(exam?.candidates ?? 0, 'candidate')} who chose it keep it, and their matches carry on`,
          'You can show it again at any time',
        ]}
        confirmLabel="Hide exam"
        pendingLabel="Hiding…"
      />
      <ConfirmDialog
        open={dialog?.kind === 'show'}
        onClose={onClose}
        onConfirm={() => exam && onChangeStatus(exam, true)}
        isPending={isPending}
        icon={Eye}
        tone="brand"
        title={`Show ${exam?.name ?? ''} to candidates?`}
        description={`It goes back into onboarding and the Exam directory for ${exam?.countryName ?? 'its country'}.`}
        effects={[
          `New candidates in ${exam?.countryName ?? 'this country'} can choose it`,
          'It appears in the Exam directory again',
        ]}
        confirmLabel="Show exam"
        pendingLabel="Showing…"
      />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={onClose}
        onConfirm={() => exam && onDelete(exam)}
        isPending={isPending}
        icon={Trash2}
        tone="danger"
        title={`Delete ${exam?.name ?? ''}?`}
        description="No candidate has chosen it, so it can be removed for good."
        effects={[
          'It’s removed from the catalogue',
          `Requests that were added as ${exam?.name ?? 'this exam'} stay in Requests`,
          'This can’t be undone',
        ]}
        confirmLabel="Delete exam"
        pendingLabel="Deleting…"
        isDestructive
      />
      <BlockedDialog
        open={dialog?.kind === 'blocked'}
        onClose={onClose}
        title={`You can’t delete ${exam?.name ?? ''}`}
        description={
          dialog?.kind === 'blocked'
            ? `${plural(dialog.candidates, 'candidate')} ${dialog.candidates === 1 ? 'has' : 'have'} chosen it.${
                dialog.exam.status === 'live'
                  ? ' Hide it instead: new candidates won’t see it and nobody loses their exam.'
                  : ' It’s already hidden from new candidates.'
              }`
            : ''
        }
        actionLabel={exam?.status === 'live' ? 'Hide instead' : undefined}
        onAction={exam?.status === 'live' ? () => onChangeStatus(exam, false) : undefined}
      />
    </>
  );
}
