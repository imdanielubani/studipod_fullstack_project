import { FileText, PenLine, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';

import { COLLECTION_TITLE_MAX, type CollectionItem } from '../api/contract';
import { reportersPhrase } from '../lib/format';
import type { FeedAbilities, FeedMenuEntry } from './feed-actions';
import type { ActionDialogSpec } from './feed-dialogs';
import { itemHref } from './feed-ui';

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type CollectionAction = 'dismiss' | 'rename' | 'remove' | 'restore';

/** Every popup for a profile collection. */
export function collectionSpecs(item: CollectionItem): Record<CollectionAction, ActionDialogSpec> {
  const name = item.owner.fullName;
  const reporters = reportersPhrase(item.reports);
  const change =
    (action: CollectionAction) =>
    ({ reason, title }: { reason: string; title: string }) => ({
      kind: 'collection' as const,
      id: item.id,
      action,
      reason,
      ...(action === 'rename' ? { title } : {}),
    });
  const isRemoved = item.status === 'removed';
  return {
    dismiss: {
      icon: ShieldCheck,
      tone: 'brand',
      title: 'Dismiss the reports?',
      description: `“${item.title}” stays on ${name}’s profile. ${capital(reporters)} ${item.reports === 1 ? 'is' : 'are'} told it doesn’t break the feed rules.`,
      needsReason: true,
      reasonPlaceholder: 'Why doesn’t it break the feed rules?',
      confirmLabel: 'Dismiss reports',
      pendingLabel: 'Dismissing…',
      isDestructive: false,
      change: change('dismiss'),
      toast: () => ({
        title: 'Reports dismissed',
        description: `${capital(reporters)} ${item.reports === 1 ? 'was' : 'were'} told.`,
      }),
    },
    rename: {
      icon: PenLine,
      tone: 'brand',
      title: 'Rename this collection?',
      description: isRemoved
        ? `It stays removed. Give it a neutral title so it can be restored later.`
        : `The posts in it stay as they are. ${name} is told the new title and why in a notification.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you changing the title?',
      newTitle: { current: item.title, max: COLLECTION_TITLE_MAX },
      confirmLabel: 'Rename collection',
      pendingLabel: 'Renaming…',
      isDestructive: false,
      change: change('rename'),
      toast: ({ title }) => ({
        title: 'Collection renamed',
        description: isRemoved
          ? `It’s now called “${title}”.`
          : `It’s now called “${title}”. ${name} was told.`,
      }),
    },
    remove: {
      icon: Trash2,
      tone: 'danger',
      title: 'Remove this collection?',
      description: `It disappears from ${name}’s profile for everyone. The posts in it stay up. ${name} is told why by email and in the app.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you removing this collection? Name the feed rule if you can.',
      codePhrase: `removing ${item.number}`,
      confirmLabel: 'Remove collection',
      pendingLabel: 'Removing…',
      isDestructive: true,
      change: change('remove'),
      toast: () => ({ title: 'Collection removed', description: `${name} was told why.` }),
    },
    restore: {
      icon: RotateCcw,
      tone: 'brand',
      title: 'Restore this collection?',
      description: `“${item.title}” goes back on ${name}’s profile and they’re told it was restored.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you restoring this collection?',
      explainsConflicts: true,
      confirmLabel: 'Restore collection',
      pendingLabel: 'Restoring…',
      isDestructive: false,
      change: change('restore'),
      toast: () => ({ title: 'Collection restored', description: `${name} was told it’s back.` }),
    },
  };
}

/** The ⋯ menu of a collection, by its status. */
export function collectionMenu(item: CollectionItem, can: FeedAbilities): FeedMenuEntry[] {
  const specs = collectionSpecs(item);
  const view: FeedMenuEntry = {
    key: 'view',
    label: 'View collection',
    icon: FileText,
    href: itemHref('collections', item.id),
  };
  if (!can.canAct) return [view];
  const rename: FeedMenuEntry = {
    key: 'rename',
    label: 'Rename collection',
    icon: PenLine,
    spec: specs.rename,
  };
  if (item.status === 'removed') {
    return [
      view,
      rename,
      { key: 'restore', label: 'Restore collection', icon: RotateCcw, spec: specs.restore },
    ];
  }
  return [
    view,
    ...(item.status === 'reported'
      ? [
          {
            key: 'dismiss',
            label: 'Dismiss reports',
            icon: ShieldCheck,
            spec: specs.dismiss,
          },
        ]
      : []),
    rename,
    {
      key: 'remove',
      label: 'Remove collection',
      icon: Trash2,
      tone: 'danger' as const,
      spec: specs.remove,
    },
  ];
}
