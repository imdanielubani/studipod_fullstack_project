'use client';

import { Eye, EyeOff, Pencil, Plus, Star, StarOff, Trash2, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';

import type { CatalogueProfession } from '../../api/contract';
import {
  useDeleteProfession,
  useEducationLevels,
  useProfessionGroups,
  useProfessions,
  useSetProfessionLive,
  useUpdateProfession,
} from '../../api/queries';
import { inUseFrom, notifyCatalogueFailure } from '../../lib/errors';
import { formatCount, matchesQuery, plural } from '../../lib/format';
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
import { ListEmpty, LoadError, NoResults, StatusBadge } from '../shared/states';
import { LevelsPanel } from './levels-panel';
import { ProfessionFormDialog } from './profession-dialogs';

type Tab = 'professions' | 'levels';
const ALL_GROUPS = 'all';
const HEADERS = ['Profession', 'Group', 'Shown in', 'Candidates', 'Status'];

/** Professions & levels: what candidates pick in onboarding step 3. */
export function ProfessionsPage() {
  const { canManage } = useCataloguePermissions();
  const professions = useProfessions();
  const levels = useEducationLevels();
  const [tab, setTab] = useState<Tab>('professions');
  const [isAdding, setIsAdding] = useState(false);

  const list = professions.data ?? [];
  const popular = list.filter((p) => p.popular).length;
  const addLabel = tab === 'professions' ? 'Add profession' : 'Add level';
  const addButton = canManage ? (
    <Button onClick={() => setIsAdding(true)}>
      <Plus aria-hidden className="size-4" />
      {addLabel}
    </Button>
  ) : null;

  const tabs = (
    <SegmentedTabs
      label="Lists"
      value={tab}
      onChange={(next) => {
        setTab(next);
        setIsAdding(false);
      }}
      tabs={[
        { key: 'professions', label: 'Professions', count: professions.data?.length },
        { key: 'levels', label: 'Education levels', count: levels.data?.length },
      ]}
    />
  );

  return (
    <CataloguePage
      title="Professions & levels"
      description="What candidates pick in onboarding step 3. Changes reach the webapp straight away."
      stats={
        professions.isSuccess && levels.isSuccess
          ? [
              { label: 'Professions', value: formatCount(list.length) },
              { label: 'Popular', value: formatCount(popular) },
              { label: 'Education levels', value: formatCount(levels.data.length) },
            ]
          : undefined
      }
      actions={addButton}
    >
      {tab === 'professions' ? (
        <ProfessionsPanel
          tabs={tabs}
          addButton={addButton}
          isAdding={isAdding}
          onAddClosed={() => setIsAdding(false)}
        />
      ) : (
        <LevelsPanel
          tabs={tabs}
          addButton={addButton}
          isAdding={isAdding}
          onAddClosed={() => setIsAdding(false)}
        />
      )}
    </CataloguePage>
  );
}

type Dialog =
  | { kind: 'edit' | 'popular' | 'hide' | 'show' | 'delete'; profession: CatalogueProfession }
  | { kind: 'blocked'; profession: CatalogueProfession; candidates: number };

export type PanelProps = {
  tabs: ReactNode;
  addButton: ReactNode;
  isAdding: boolean;
  onAddClosed: () => void;
};

function ProfessionsPanel({ tabs, addButton, isAdding, onAddClosed }: PanelProps) {
  const { canManage } = useCataloguePermissions();
  const professions = useProfessions();
  const groups = useProfessionGroups();
  const update = useUpdateProfession();
  const setLive = useSetProfessionLive();
  const remove = useDeleteProfession();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState(ALL_GROUPS);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = () => setDialog(null);

  const all = professions.data ?? [];
  const visible = all.filter(
    (p) => (group === ALL_GROUPS || p.groupId === group) && matchesQuery(query, p.name, p.id),
  );
  const paging = usePage(visible, `${group}|${query}`);

  const run = async (
    action: () => Promise<unknown>,
    toast: { id: string; title: string; description: string },
  ) => {
    try {
      await action();
      notify.success(toast);
      close();
    } catch (error: unknown) {
      const inUse = inUseFrom(error);
      if (inUse && dialog)
        setDialog({
          kind: 'blocked',
          profession: dialog.profession,
          candidates: inUse.candidates ?? 0,
        });
      else notifyCatalogueFailure(error);
    }
  };

  const setPopular = (p: CatalogueProfession, makePopular: boolean) =>
    run(() => update.mutateAsync({ id: p.id, popular: makePopular }), {
      id: 'profession-popular',
      title: makePopular ? 'Added to popular' : 'Removed from popular',
      description: makePopular
        ? `${p.name} shows in the first list on onboarding step 3.`
        : `${p.name} stays in search as before.`,
    });

  const actionsFor = (p: CatalogueProfession): RowAction[] =>
    canManage
      ? [
          {
            key: 'edit',
            label: 'Edit details',
            icon: Pencil,
            onSelect: () => setDialog({ kind: 'edit', profession: p }),
          },
          p.popular
            ? {
                key: 'unpopular',
                label: 'Remove from popular',
                icon: StarOff,
                onSelect: () => void setPopular(p, false),
              }
            : {
                key: 'popular',
                label: 'Add to popular',
                icon: Star,
                onSelect: () => setDialog({ kind: 'popular', profession: p }),
              },
          p.status === 'live'
            ? {
                key: 'hide',
                label: 'Hide from candidates',
                icon: EyeOff,
                onSelect: () => setDialog({ kind: 'hide', profession: p }),
              }
            : {
                key: 'show',
                label: 'Show to candidates',
                icon: Eye,
                onSelect: () => setDialog({ kind: 'show', profession: p }),
              },
          {
            key: 'delete',
            label: 'Delete profession',
            icon: Trash2,
            tone: 'danger',
            onSelect: () =>
              setDialog(
                p.candidates > 0
                  ? { kind: 'blocked', profession: p, candidates: p.candidates }
                  : { kind: 'delete', profession: p },
              ),
          },
        ]
      : [];

  const columns: ReadonlyArray<Column<CatalogueProfession>> = [
    {
      key: 'name',
      header: 'Profession',
      className: 'w-[30%]',
      cell: (p) => <TwoLine primary={p.name} secondary={`ID ${p.id}`} />,
    },
    { key: 'group', header: 'Group', className: 'w-[19%]', cell: (p) => p.groupName },
    {
      key: 'shown',
      header: 'Shown in',
      className: 'w-[14%]',
      cell: (p) => (p.popular ? <Badge tone="info">Popular</Badge> : 'Full list'),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      className: 'w-[13%] tabular-nums',
      cell: (p) => formatCount(p.candidates),
    },
    { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
  ];

  const target = dialog?.profession;
  const isPending = update.isPending || setLive.isPending || remove.isPending;
  const summary = `Showing ${paging.from}–${paging.to} of ${plural(visible.length, 'profession')}`;

  return (
    <>
      <Toolbar tabs={tabs}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Profession name"
          label="Search professions"
        />
        <FilterMenu
          label="All groups"
          value={group}
          onChange={setGroup}
          options={[
            { value: ALL_GROUPS, label: 'All groups' },
            ...(groups.data ?? []).map((g) => ({ value: g.id, label: g.name })),
          ]}
        />
        {addButton ? <div className="w-full lg:hidden [&>button]:w-full">{addButton}</div> : null}
      </Toolbar>

      {professions.isPending ? (
        <ListSkeleton headers={HEADERS} />
      ) : professions.isError ? (
        <LoadError
          title="We couldn’t load the professions"
          error={professions.error}
          onRetry={() => void professions.refetch()}
          isRetrying={professions.isFetching}
        />
      ) : all.length === 0 ? (
        <ListEmpty
          icon={UserRound}
          title="No professions yet"
          description="Add the professions candidates can pick. Step 3 of onboarding stays optional until you do."
          action={addButton}
        />
      ) : visible.length === 0 ? (
        <NoResults
          title={query ? `No professions match "${query.trim()}"` : 'No professions in this group'}
          description="Check the spelling or clear the search. Candidates may have asked for it in Requests."
          onClear={() => {
            setQuery('');
            setGroup(ALL_GROUPS);
          }}
        />
      ) : (
        <>
          <DataList
            label="Professions"
            columns={columns}
            rows={paging.rows}
            rowKey={(p) => p.id}
            menu={(p) => <RowMenu itemName={p.name} actions={actionsFor(p)} />}
          />
          <Pagination
            page={paging.page}
            pageCount={paging.pageCount}
            onChange={paging.setPage}
            summary={summary}
          />
        </>
      )}

      <ProfessionFormDialog
        open={isAdding || dialog?.kind === 'edit'}
        onClose={() => {
          onAddClosed();
          close();
        }}
        profession={dialog?.kind === 'edit' ? dialog.profession : undefined}
        groups={groups.data ?? []}
      />
      <ConfirmDialog
        open={dialog?.kind === 'popular'}
        onClose={close}
        onConfirm={() => target && void setPopular(target, true)}
        isPending={isPending}
        icon={Star}
        tone="brand"
        title={`Add ${target?.name ?? ''} to the popular list?`}
        description={`Popular professions show before candidates search. Keep the list short — ${formatCount(all.filter((p) => p.popular).length)} is already a lot.`}
        effects={[
          `${target?.name ?? 'It'} shows in the first list on onboarding step 3`,
          'It stays in search as before',
        ]}
        confirmLabel="Add to popular"
        pendingLabel="Adding…"
      />
      <ConfirmDialog
        open={dialog?.kind === 'hide' || dialog?.kind === 'show'}
        onClose={close}
        onConfirm={() => {
          if (!target) return;
          const makeLive = dialog?.kind === 'show';
          void run(() => setLive.mutateAsync({ id: target.id, live: makeLive }), {
            id: 'profession-status',
            title: makeLive ? 'Profession shown' : 'Profession hidden',
            description: makeLive
              ? `Candidates can pick ${target.name} again.`
              : `New candidates can’t pick ${target.name}. ${plural(target.candidates, 'candidate')} keep it.`,
          });
        }}
        isPending={isPending}
        icon={dialog?.kind === 'show' ? Eye : EyeOff}
        tone={dialog?.kind === 'show' ? 'brand' : 'warning'}
        title={
          dialog?.kind === 'show'
            ? `Show ${target?.name ?? ''} to candidates?`
            : `Hide ${target?.name ?? ''} from candidates?`
        }
        description={
          dialog?.kind === 'show'
            ? 'Candidates can pick it again in onboarding and Settings.'
            : 'Use this for professions you no longer offer. Nothing is deleted.'
        }
        effects={
          dialog?.kind === 'show'
            ? ['New candidates can pick it in onboarding and Settings']
            : [
                'New candidates can’t pick it in onboarding or Settings',
                `The ${plural(target?.candidates ?? 0, 'candidate')} who have it keep it`,
                'You can show it again at any time',
              ]
        }
        confirmLabel={dialog?.kind === 'show' ? 'Show profession' : 'Hide profession'}
        pendingLabel={dialog?.kind === 'show' ? 'Showing…' : 'Hiding…'}
      />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={close}
        onConfirm={() =>
          target &&
          void run(() => remove.mutateAsync(target.id), {
            id: 'profession-deleted',
            title: 'Profession deleted',
            description: `${target.name} was removed from the list.`,
          })
        }
        isPending={isPending}
        icon={Trash2}
        tone="danger"
        title={`Delete ${target?.name ?? ''}?`}
        description="No candidate has this profession, so it can be removed for good."
        effects={['It’s removed from the list', 'This can’t be undone']}
        confirmLabel="Delete profession"
        pendingLabel="Deleting…"
        isDestructive
      />
      <BlockedDialog
        open={dialog?.kind === 'blocked'}
        onClose={close}
        title={`You can’t delete ${target?.name ?? ''}`}
        description={
          dialog?.kind === 'blocked'
            ? `${plural(dialog.candidates, 'candidate')} ${dialog.candidates === 1 ? 'has' : 'have'} this profession.${
                target?.status === 'live'
                  ? ' Hide it instead: new candidates won’t see it and nobody loses theirs.'
                  : ''
              }`
            : ''
        }
        actionLabel={target?.status === 'live' ? 'Hide instead' : undefined}
        onAction={
          target?.status === 'live'
            ? () =>
                void run(() => setLive.mutateAsync({ id: target.id, live: false }), {
                  id: 'profession-status',
                  title: 'Profession hidden',
                  description: `New candidates can’t pick ${target.name}.`,
                })
            : undefined
        }
      />
    </>
  );
}
