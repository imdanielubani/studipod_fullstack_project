'use client';

import { Eye, EyeOff, Languages, Pencil, Shapes, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { notify } from '@/components/ui/toast';

import type { CatalogueLanguage, ProfessionGroup } from '../../api/contract';
import {
  useCreateGroup,
  useCreateLanguage,
  useDeleteGroup,
  useLanguages,
  useProfessionGroups,
  useRenameGroup,
  useRenameLanguage,
  useSetLanguageLive,
} from '../../api/queries';
import { inUseFrom, notifyCatalogueFailure } from '../../lib/errors';
import { matchesQuery, plural } from '../../lib/format';
import { Toolbar, useCataloguePermissions } from '../shared/catalogue-page';
import { RowMenu, SearchField, type RowAction } from '../shared/controls';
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
import { AddLanguageDialog, NameDialog } from './taxonomy-dialogs';
import type { TaxonomyPanelProps } from './taxonomy-page';

const PROFESSIONS_PAGE = '/examinations/professions';

/** Languages candidates pick in onboarding step 6. */
export function LanguagesPanel({ tabs, addButton, isAdding, onAddClosed }: TaxonomyPanelProps) {
  const { canManage } = useCataloguePermissions();
  const languages = useLanguages();
  const create = useCreateLanguage();
  const rename = useRenameLanguage();
  const setLive = useSetLanguageLive();
  const [query, setQuery] = useState('');
  const [renaming, setRenaming] = useState<CatalogueLanguage | null>(null);
  const [toggling, setToggling] = useState<CatalogueLanguage | null>(null);

  const all = languages.data ?? [];
  const visible = all.filter((l) => matchesQuery(query, l.name, l.code));
  const paging = usePage(visible, query);
  const makeLive = toggling?.status === 'hidden';

  const toggle = async () => {
    if (!toggling) return;
    try {
      await setLive.mutateAsync({ code: toggling.code, live: makeLive });
      notify.success({
        id: 'language-visibility',
        title: makeLive ? 'Language shown' : 'Language hidden',
        description: makeLive
          ? `Candidates can pick ${toggling.name} again.`
          : `New candidates can’t pick ${toggling.name}.`,
      });
      setToggling(null);
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (l: CatalogueLanguage): RowAction[] =>
    canManage
      ? [
          { key: 'rename', label: 'Rename language', icon: Pencil, onSelect: () => setRenaming(l) },
          l.status === 'live'
            ? {
                key: 'hide',
                label: 'Hide from onboarding',
                icon: EyeOff,
                onSelect: () => setToggling(l),
              }
            : {
                key: 'show',
                label: 'Show in onboarding',
                icon: Eye,
                onSelect: () => setToggling(l),
              },
        ]
      : [];

  const columns: ReadonlyArray<Column<CatalogueLanguage>> = [
    {
      key: 'language',
      header: 'Language',
      className: 'w-[30%]',
      cell: (l) => <TwoLine primary={l.name} secondary={`Code ${l.code}`} />,
    },
    {
      key: 'main',
      header: 'Main language of',
      className: 'w-[20%]',
      cell: (l) => plural(l.mainCandidates, 'candidate'),
    },
    {
      key: 'other',
      header: 'Also speak it',
      className: 'w-[20%]',
      cell: (l) => plural(l.otherCandidates, 'candidate'),
    },
    {
      key: 'status',
      header: 'In onboarding',
      cell: (l) => <StatusBadge status={l.status} liveLabel="Shown" />,
    },
  ];

  const speakers = toggling ? toggling.mainCandidates + toggling.otherCandidates : 0;
  return (
    <>
      <Toolbar tabs={tabs}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Language name or code"
          label="Search languages"
        />
        {addButton ? <div className="w-full lg:hidden [&>button]:w-full">{addButton}</div> : null}
      </Toolbar>
      {languages.isPending ? (
        <ListSkeleton
          headers={['Language', 'Main language of', 'Also speak it', 'In onboarding']}
        />
      ) : languages.isError ? (
        <LoadError
          title="We couldn’t load the languages"
          error={languages.error}
          onRetry={() => void languages.refetch()}
          isRetrying={languages.isFetching}
        />
      ) : all.length === 0 ? (
        <ListEmpty
          icon={Languages}
          title="No languages yet"
          description="Add the languages candidates can pick in onboarding step 6."
          action={addButton}
        />
      ) : visible.length === 0 ? (
        <NoResults
          title={`No languages match "${query.trim()}"`}
          description="Search by the English name or the ISO code."
          onClear={() => setQuery('')}
        />
      ) : (
        <>
          <DataList
            label="Languages"
            columns={columns}
            rows={paging.rows}
            rowKey={(l) => l.code}
            menu={(l) => <RowMenu itemName={l.name} actions={actionsFor(l)} />}
          />
          <Pagination
            page={paging.page}
            pageCount={paging.pageCount}
            onChange={paging.setPage}
            summary={`Showing ${paging.from}–${paging.to} of ${plural(visible.length, 'language')}`}
          />
        </>
      )}

      {isAdding ? (
        <AddLanguageDialog
          onClose={onAddClosed}
          isPending={create.isPending}
          onSave={async (input) => {
            await create.mutateAsync(input);
            notify.success({
              id: 'language-added',
              title: 'Language added',
              description: `Candidates can pick ${input.name} in step 6.`,
            });
          }}
        />
      ) : null}
      {renaming ? (
        <NameDialog
          onClose={() => setRenaming(null)}
          title={`Rename ${renaming.name}`}
          description="The code never changes. The new name shows in onboarding straight away."
          label="Language name"
          initialName={renaming.name}
          submitLabel="Save changes"
          isPending={rename.isPending}
          isRename
          onSave={async (name) => {
            await rename.mutateAsync({ code: renaming.code, name });
            notify.success({
              id: 'language-renamed',
              title: 'Changes saved',
              description: `Candidates see ${name} straight away.`,
            });
          }}
        />
      ) : null}
      <ConfirmDialog
        open={toggling !== null}
        onClose={() => setToggling(null)}
        onConfirm={() => void toggle()}
        isPending={setLive.isPending}
        icon={makeLive ? Eye : EyeOff}
        tone={makeLive ? 'brand' : 'warning'}
        title={
          makeLive
            ? `Show ${toggling?.name ?? ''} in onboarding?`
            : `Hide ${toggling?.name ?? ''} from onboarding?`
        }
        description={
          makeLive
            ? 'Candidates can pick it again in step 6.'
            : 'Nothing is deleted. You can show it again at any time.'
        }
        effects={
          makeLive
            ? [`New candidates can pick ${toggling?.name ?? 'it'}`]
            : [
                `New candidates can’t pick ${toggling?.name ?? 'it'}`,
                `The ${plural(speakers, 'candidate')} who speak it keep it on their profile`,
              ]
        }
        confirmLabel={makeLive ? 'Show language' : 'Hide language'}
        pendingLabel={makeLive ? 'Showing…' : 'Hiding…'}
      />
    </>
  );
}

type GroupDialog =
  | { kind: 'rename' | 'delete'; group: ProfessionGroup }
  | { kind: 'blocked'; group: ProfessionGroup; professions: number };

/** Profession groups: they sort the profession list in onboarding. */
export function GroupsPanel({ tabs, addButton, isAdding, onAddClosed }: TaxonomyPanelProps) {
  const router = useRouter();
  const { canManage } = useCataloguePermissions();
  const groups = useProfessionGroups();
  const create = useCreateGroup();
  const rename = useRenameGroup();
  const remove = useDeleteGroup();
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState<GroupDialog | null>(null);
  const close = () => setDialog(null);

  const all = groups.data ?? [];
  const visible = all.filter((g) => matchesQuery(query, g.name));

  const deleteGroup = async (group: ProfessionGroup) => {
    try {
      await remove.mutateAsync(group.id);
      notify.success({
        id: 'group-deleted',
        title: 'Group deleted',
        description: `${group.name} was removed.`,
      });
      close();
    } catch (error: unknown) {
      const inUse = inUseFrom(error);
      if (inUse)
        setDialog({ kind: 'blocked', group, professions: inUse.professions ?? group.professions });
      else notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (group: ProfessionGroup): RowAction[] =>
    canManage
      ? [
          {
            key: 'rename',
            label: 'Rename group',
            icon: Pencil,
            onSelect: () => setDialog({ kind: 'rename', group }),
          },
          {
            key: 'delete',
            label: 'Delete group',
            icon: Trash2,
            tone: 'danger',
            onSelect: () =>
              setDialog(
                group.professions > 0
                  ? { kind: 'blocked', group, professions: group.professions }
                  : { kind: 'delete', group },
              ),
          },
        ]
      : [];

  const columns: ReadonlyArray<Column<ProfessionGroup>> = [
    {
      key: 'group',
      header: 'Group',
      className: 'w-[46%]',
      cell: (g) => (
        <TwoLine
          primary={g.name}
          secondary={`${plural(g.professions, 'profession')}${g.professionNames.length > 0 ? ` · ${g.professionNames.join(', ')}${g.professions > g.professionNames.length ? '…' : ''}` : ''}`}
        />
      ),
    },
    {
      key: 'candidates',
      header: 'Candidates',
      className: 'w-[22%] tabular-nums',
      cell: (g) => g.candidates.toLocaleString('en-GB'),
    },
    {
      key: 'status',
      header: 'In onboarding',
      cell: (g) =>
        g.professions > 0 ? (
          <StatusBadge status="live" liveLabel="Shown" />
        ) : (
          <Badge tone="neutral">Empty</Badge>
        ),
    },
  ];

  const target = dialog?.group;
  return (
    <>
      <Toolbar tabs={tabs}>
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Group name"
          label="Search groups"
        />
        {addButton ? <div className="w-full lg:hidden [&>button]:w-full">{addButton}</div> : null}
      </Toolbar>
      {groups.isPending ? (
        <ListSkeleton headers={['Group', 'Candidates', 'In onboarding']} rows={6} />
      ) : groups.isError ? (
        <LoadError
          title="We couldn’t load the profession groups"
          error={groups.error}
          onRetry={() => void groups.refetch()}
          isRetrying={groups.isFetching}
        />
      ) : all.length === 0 ? (
        <ListEmpty
          icon={Shapes}
          title="No profession groups yet"
          description="Groups sort the profession list in onboarding."
          action={addButton}
        />
      ) : visible.length === 0 ? (
        <NoResults
          title={`No groups match "${query.trim()}"`}
          description="Check the spelling or clear the search."
          onClear={() => setQuery('')}
        />
      ) : (
        <>
          <DataList
            label="Profession groups"
            columns={columns}
            rows={visible}
            rowKey={(g) => g.id}
            menu={(g) => <RowMenu itemName={g.name} actions={actionsFor(g)} />}
          />
          <p className="px-4 py-4 text-caption text-fg-secondary lg:px-5">{`${plural(all.length, 'group')} · they sort the profession list in onboarding`}</p>
        </>
      )}

      {isAdding ? (
        <NameDialog
          onClose={onAddClosed}
          title="Add a profession group"
          description="Groups sort the profession list. Add professions to it in Professions & levels."
          label="Group name"
          submitLabel="Add group"
          isPending={create.isPending}
          isRename={false}
          onSave={async (name) => {
            await create.mutateAsync(name);
            notify.success({
              id: 'group-added',
              title: 'Group added',
              description: `Add professions to ${name} in Professions & levels.`,
            });
          }}
        />
      ) : null}
      {dialog?.kind === 'rename' ? (
        <NameDialog
          onClose={close}
          title={`Rename ${dialog.group.name}`}
          description="The new name shows in onboarding straight away."
          label="Group name"
          initialName={dialog.group.name}
          submitLabel="Save changes"
          isPending={rename.isPending}
          isRename
          onSave={async (name) => {
            await rename.mutateAsync({ id: dialog.group.id, name });
            notify.success({
              id: 'group-renamed',
              title: 'Group renamed',
              description: `Candidates see ${name} straight away.`,
            });
          }}
        />
      ) : null}
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={close}
        onConfirm={() => target && void deleteGroup(target)}
        isPending={remove.isPending}
        icon={Trash2}
        tone="danger"
        title={`Delete ${target?.name ?? ''}?`}
        description="It has no professions, so it can be removed for good."
        effects={['It’s removed from onboarding', 'This can’t be undone']}
        confirmLabel="Delete group"
        pendingLabel="Deleting…"
        isDestructive
      />
      <BlockedDialog
        open={dialog?.kind === 'blocked'}
        onClose={close}
        title={`You can’t delete ${target?.name ?? ''}`}
        description={
          dialog?.kind === 'blocked'
            ? `It has ${plural(dialog.professions, 'profession')}. Move them to another group in Professions & levels first.`
            : ''
        }
        actionLabel="Open Professions & levels"
        onAction={() => router.push(PROFESSIONS_PAGE)}
      />
    </>
  );
}
