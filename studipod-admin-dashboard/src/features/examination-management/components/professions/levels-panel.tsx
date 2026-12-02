'use client';

import { ChevronDown, ChevronUp, GripVertical, Layers, Pencil, Trash } from 'lucide-react';
import { useState, type DragEvent } from 'react';

import { notify } from '@/components/ui/toast';

import type { EducationLevel } from '../../api/contract';
import { useDeleteLevel, useEducationLevels, useReorderLevels } from '../../api/queries';
import { inUseFrom, notifyCatalogueFailure } from '../../lib/errors';
import { formatCount, plural } from '../../lib/format';
import { Toolbar, useCataloguePermissions } from '../shared/catalogue-page';
import { RowMenu, type RowAction } from '../shared/controls';
import { DataList, ListSkeleton, TwoLine, type Column } from '../shared/data-list';
import { BlockedDialog, ConfirmDialog } from '../shared/dialogs';
import { ByScreen, ListEmpty, LoadError, StatusBadge } from '../shared/states';
import { LevelFormDialog } from './profession-dialogs';
import type { PanelProps } from './professions-page';

type Dialog =
  | { kind: 'edit' | 'delete'; level: EducationLevel }
  | { kind: 'blocked'; level: EducationLevel; candidates: number };

/** Moves one id to another place in the list. */
export function moveId(ids: ReadonlyArray<string>, id: string, toIndex: number): string[] {
  const rest = ids.filter((item) => item !== id);
  const index = Math.max(0, Math.min(toIndex, rest.length));
  return [...rest.slice(0, index), id, ...rest.slice(index)];
}

/** Education levels, in the order candidates see them. Drag rows or use Move up / Move down. */
export function LevelsPanel({ tabs, addButton, isAdding, onAddClosed }: PanelProps) {
  const { canManage } = useCataloguePermissions();
  const levels = useEducationLevels();
  const reorder = useReorderLevels();
  const remove = useDeleteLevel();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const close = () => setDialog(null);

  const list = [...(levels.data ?? [])].sort((a, b) => a.position - b.position);
  const ids = list.map((level) => level.id);

  const saveOrder = async (next: string[]) => {
    if (next.join() === ids.join()) return;
    try {
      await reorder.reorder(next);
      notify.success({
        id: 'levels-order',
        title: 'Order saved',
        description: 'Candidates see the new order in onboarding straight away.',
      });
    } catch (error: unknown) {
      notifyCatalogueFailure(error);
    }
  };

  const deleteLevel = async (level: EducationLevel) => {
    try {
      await remove.mutateAsync(level.id);
      notify.success({
        id: 'level-deleted',
        title: `${level.name} deleted`,
        description: 'It’s no longer in the list.',
      });
      close();
    } catch (error: unknown) {
      const inUse = inUseFrom(error);
      if (inUse)
        setDialog({ kind: 'blocked', level, candidates: inUse.candidates ?? level.candidates });
      else notifyCatalogueFailure(error);
    }
  };

  const actionsFor = (level: EducationLevel, index: number): RowAction[] => {
    if (!canManage) return [];
    const actions: RowAction[] = [
      {
        key: 'edit',
        label: 'Edit level',
        icon: Pencil,
        onSelect: () => setDialog({ kind: 'edit', level }),
      },
    ];
    if (index > 0)
      actions.push({
        key: 'up',
        label: 'Move up',
        icon: ChevronUp,
        onSelect: () => void saveOrder(moveId(ids, level.id, index - 1)),
      });
    if (index < list.length - 1)
      actions.push({
        key: 'down',
        label: 'Move down',
        icon: ChevronDown,
        onSelect: () => void saveOrder(moveId(ids, level.id, index + 1)),
      });
    actions.push({
      key: 'delete',
      label: 'Delete level',
      icon: Trash,
      tone: 'danger',
      onSelect: () =>
        setDialog(
          level.candidates > 0
            ? { kind: 'blocked', level, candidates: level.candidates }
            : { kind: 'delete', level },
        ),
    });
    return actions;
  };

  const dragRow = (level: EducationLevel) => ({
    draggable: canManage && !reorder.isPending,
    onDragStart: (event: DragEvent) => {
      event.dataTransfer.effectAllowed = 'move';
      setDraggedId(level.id);
    },
    onDragOver: (event: DragEvent) => {
      if (draggedId) event.preventDefault();
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (draggedId && draggedId !== level.id)
        void saveOrder(moveId(ids, draggedId, ids.indexOf(level.id)));
      setDraggedId(null);
    },
    onDragEnd: () => setDraggedId(null),
  });

  const columns: ReadonlyArray<Column<EducationLevel>> = [
    {
      key: 'level',
      header: 'Level (order candidates see)',
      width: 420,
      cell: (level) => (
        <span className="flex items-center gap-2.5">
          {canManage ? (
            <GripVertical aria-hidden className="size-[18px] shrink-0 cursor-grab text-icon" />
          ) : null}
          <TwoLine
            primary={level.name}
            secondary={level.hint ? `Hint: ${level.hint}` : undefined}
          />
        </span>
      ),
      // Cards number the levels, since they can't be dragged there.
      cardCell: (level) => (
        <TwoLine
          primary={`${ids.indexOf(level.id) + 1}. ${level.name}`}
          secondary={level.hint ? `Hint: ${level.hint}` : undefined}
        />
      ),
    },
    {
      key: 'short',
      header: 'Short name in summaries',
      cardHeader: 'Short name',
      width: 260,
      cell: (level) => level.shortName,
    },
    {
      key: 'candidates',
      header: 'Candidates',
      width: 150,
      className: 'tabular-nums',
      cell: (level) => formatCount(level.candidates),
    },
    { key: 'status', header: 'Status', cell: (level) => <StatusBadge status={level.status} /> },
  ];

  const target = dialog?.level;
  return (
    <>
      <Toolbar
        tabs={tabs}
        action={addButton}
        showActionOnPhone={levels.isSuccess && list.length > 0}
      />

      {levels.isPending ? (
        <ListSkeleton columns={columns} rows={7} label="Loading education levels…" />
      ) : (
        <DataList
          label="Education levels"
          columns={columns}
          rows={levels.isError ? [] : list}
          rowKey={(level) => level.id}
          menu={(level) => (
            <RowMenu
              itemName={level.name}
              actions={actionsFor(level, ids.indexOf(level.id))}
              width={230}
            />
          )}
          dragRow={dragRow}
          empty={
            levels.isError ? (
              <LoadError
                title="We couldn’t load education levels"
                error={levels.error}
                onRetry={() => void levels.refetch()}
                isRetrying={levels.isFetching}
              />
            ) : (
              <ListEmpty
                icon={Layers}
                title="No education levels yet"
                description="Add the levels candidates choose from, in the order they should see them."
                action={addButton}
              />
            )
          }
        />
      )}
      {levels.isSuccess && list.length > 0 ? (
        <p className="flex min-h-11 items-center px-5 py-3 text-caption text-fg-secondary">
          {canManage ? (
            <>
              <span className="max-lg:hidden">
                {`${plural(list.length, 'level')} · drag ⠿ to change the order candidates see`}
              </span>
              <span className="lg:hidden">
                <ByScreen
                  phone={`${plural(list.length, 'level')}, in the order candidates see. Use ··· to move one.`}
                >
                  {`${plural(list.length, 'level')} · shown in this order. Use ··· › Move up or Move down to reorder.`}
                </ByScreen>
              </span>
            </>
          ) : (
            `${plural(list.length, 'level')}, in the order candidates see them`
          )}
        </p>
      ) : null}

      <LevelFormDialog
        open={isAdding || dialog?.kind === 'edit'}
        onClose={() => {
          onAddClosed();
          close();
        }}
        level={dialog?.kind === 'edit' ? dialog.level : undefined}
      />
      <ConfirmDialog
        open={dialog?.kind === 'delete'}
        onClose={close}
        onConfirm={() => target && void deleteLevel(target)}
        isPending={remove.isPending}
        icon={Trash}
        tone="danger"
        title={`Delete ${target?.name ?? ''}?`}
        description="No candidate has this level, so it can be removed for good."
        effects={['It’s removed from the list', 'This can’t be undone']}
        confirmLabel="Delete level"
        pendingLabel="Deleting…"
        isDestructive
      />
      <BlockedDialog
        open={dialog?.kind === 'blocked'}
        onClose={close}
        title={`You can’t delete ${target?.name ?? ''}`}
        description={
          dialog?.kind === 'blocked'
            ? `${plural(dialog.candidates, 'candidate')} ${dialog.candidates === 1 ? 'has' : 'have'} this level. Rename it instead, or move them to another level first.`
            : ''
        }
        actionLabel="Edit level"
        onAction={() => target && setDialog({ kind: 'edit', level: target })}
      />
    </>
  );
}
