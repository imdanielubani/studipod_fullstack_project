'use client';

import { Eye, EyeOff, Pencil, Star, StarOff, Trash, UserRound } from 'lucide-react';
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
  useRequests,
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
import { ByScreen, ListEmpty, LoadError, NoResults, StatusBadge } from '../shared/states';
import { LevelsPanel } from './levels-panel';
import { ProfessionFormDialog } from './profession-dialogs';

type Tab = 'professions' | 'levels';
const ALL_GROUPS = 'all';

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
    <Button onClick={() => setIsAdding(true)}>{addLabel}</Button>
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
        {
          key: 'levels',
          label: 'Education levels',
          compactLabel: 'Levels',
          count: levels.data?.length,
        },
      ]}
    />
  );

  return (
    <CataloguePage
      title="Professions & levels"
      description="What candidates pick in onboarding step 3. Changes reach the webapp straight away."
      phoneDescription="What candidates pick in onboarding step 3. Changes go live straight away."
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
  const requests = useRequests('waiting');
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
      title: makePopular ? `${p.name} is popular` : 'Removed from popular',
      description: makePopular
        ? 'It now shows first on onboarding step 3.'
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
            icon: Trash,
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
      width: 340,
      cell: (p) => <TwoLine primary={p.name} secondary={`ID ${p.id}`} />,
    },
    { key: 'group', header: 'Group', width: 200, cell: (p) => p.groupName },
    {
      key: 'shown',
      header: 'Shown in',
      width: 150,
      cell: (p) => (p.popular ? <Badge tone="info">Popular</Badge> : 'Full list'),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      width: 140,
      className: 'tabular-nums',
      cell: (p) => formatCount(p.candidates),
    },
    { key: 'status', header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
  ];

  const target = dialog?.profession;
  const isPending = update.isPending || setLive.isPending || remove.isPending;
  const summary =
    paging.pageCount === 1
      ? `Showing ${plural(visible.length, 'profession')}`
      : `Showing ${paging.from}–${paging.to} of ${plural(visible.length, 'profession')}`;
  // A search for something candidates asked for points to Requests.
  const asked = query.trim()
    ? (requests.data ?? []).find(
        (r) => r.type === 'profession' && r.name.toLowerCase() === query.trim().toLowerCase(),
      )
    : undefined;

  return (
    <>
      <Toolbar
        tabs={tabs}
        action={addButton}
        showActionOnPhone={professions.isSuccess && all.length > 0}
      >
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Profession name"
          label="Search professions"
        />
        <FilterMenu
          label="All groups"
          phoneLabel="Group"
          value={group}
          onChange={setGroup}
          width={230}
          options={[
            {
              value: ALL_GROUPS,
              label: 'All groups',
              count: professions.isSuccess ? all.length : undefined,
              leading: <UserRound aria-hidden className="size-[18px] shrink-0 text-icon-strong" />,
            },
            ...(groups.data ?? []).map((g) => ({
              value: g.id,
              label: g.name,
              count: professions.isSuccess
                ? all.filter((p) => p.groupId === g.id).length
                : undefined,
              leading: <UserRound aria-hidden className="size-[18px] shrink-0 text-icon-strong" />,
            })),
          ]}
        />
      </Toolbar>

      {professions.isPending ? (
        <ListSkeleton columns={columns} label="Loading professions…" />
      ) : (
        <DataList
          label="Professions"
          columns={columns}
          rows={professions.isError ? [] : paging.rows}
          rowKey={(p) => p.id}
          menu={(p) => <RowMenu itemName={p.name} actions={actionsFor(p)} width={230} />}
          empty={
            professions.isError ? (
              <LoadError
                title="We couldn’t load professions"
                error={professions.error}
                onRetry={() => void professions.refetch()}
                isRetrying={professions.isFetching}
              />
            ) : all.length === 0 ? (
              <ListEmpty
                icon={UserRound}
                title="No professions yet"
                description={
                  <ByScreen phone="Add the professions candidates can pick in onboarding step 3.">
                    Add the professions candidates can pick. Step 3 of onboarding stays optional
                    until you do.
                  </ByScreen>
                }
                action={addButton}
              />
            ) : (
              <NoResults
                title={
                  query ? `No professions match “${query.trim()}”` : 'No professions in this group'
                }
                description={
                  asked
                    ? `${plural(asked.askedCount, 'candidate')} asked for it. Review it in Requests to add it.`
                    : 'Check the spelling or clear the search. Candidates may have asked for it in Requests.'
                }
                onClear={() => {
                  setQuery('');
                  setGroup(ALL_GROUPS);
                }}
              />
            )
          }
        />
      )}
      {professions.isSuccess && visible.length > 0 ? (
        <Pagination
          page={paging.page}
          pageCount={paging.pageCount}
          onChange={paging.setPage}
          summary={summary}
        />
      ) : null}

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
            title: makeLive ? `${target.name} is live` : `${target.name} is hidden`,
            description: makeLive
              ? 'Candidates can pick it again.'
              : `New candidates can’t pick it. ${plural(target.candidates, 'candidate')} keep it.`,
          });
        }}
        isPending={isPending}
        icon={dialog?.kind === 'show' ? Eye : EyeOff}
        tone={dialog?.kind === 'show' ? 'success' : 'warning'}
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
            title: `${target.name} deleted`,
            description: 'It’s no longer in the list.',
          })
        }
        isPending={isPending}
        icon={Trash}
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
                  title: `${target.name} is hidden`,
                  description: `New candidates can’t pick it. ${plural(target.candidates, 'candidate')} keep it.`,
                })
            : undefined
        }
      />
    </>
  );
}
