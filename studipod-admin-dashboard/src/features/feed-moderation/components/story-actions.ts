import { CircleDot, RotateCcw, ShieldCheck, Trash2 } from 'lucide-react';

import type { StoryItem } from '../api/contract';
import { reportersPhrase } from '../lib/format';
import { formatFeedWhenInSentence } from '../lib/time';
import type { FeedAbilities, FeedMenuEntry } from './feed-actions';
import type { ActionDialogSpec } from './feed-dialogs';
import { itemHref } from './feed-ui';

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

type StoryAction = 'dismiss' | 'remove' | 'restore';

/** Its 24 hours are over: nobody sees it, and it can't come back. */
export function hasRunOut(item: StoryItem, now: Date = new Date()): boolean {
  return item.status === 'expired' || Date.parse(item.expiresAt) <= now.getTime();
}

/** Every popup for a story. */
export function storySpecs(item: StoryItem): Record<StoryAction, ActionDialogSpec> {
  const name = item.owner.fullName;
  const reporters = reportersPhrase(item.reports);
  const isOne = item.reports === 1;
  const change =
    (action: StoryAction) =>
    ({ reason }: { reason: string }) => ({
      kind: 'story' as const,
      id: item.id,
      action,
      reason,
    });
  const runsOut = formatFeedWhenInSentence(item.expiresAt);
  return {
    dismiss: {
      icon: ShieldCheck,
      tone: 'brand',
      title: 'Dismiss the reports?',
      description: `The story stays up for ${name}’s study partners until it runs out ${runsOut}. ${capital(reporters)} ${isOne ? 'is' : 'are'} told it doesn’t break the feed rules.`,
      needsReason: true,
      reasonPlaceholder: 'Why doesn’t it break the feed rules?',
      confirmLabel: 'Dismiss reports',
      pendingLabel: 'Dismissing…',
      isDestructive: false,
      change: change('dismiss'),
      toast: () => ({
        title: 'Reports dismissed',
        description: `${capital(reporters)} ${isOne ? 'was' : 'were'} told.`,
      }),
    },
    remove: {
      icon: Trash2,
      tone: 'danger',
      title: 'Remove this story?',
      description: `Nobody sees it any more, not even ${name}. They are told why by email and in the app.${item.reports > 0 ? ` ${capital(reporters)} ${isOne ? 'hears' : 'hear'} the outcome.` : ''}`,
      needsReason: true,
      reasonPlaceholder: 'Why are you removing this story? Name the feed rule if you can.',
      codePhrase: `removing ${item.number}`,
      confirmLabel: 'Remove story',
      pendingLabel: 'Removing…',
      isDestructive: true,
      change: change('remove'),
      toast: () => ({ title: 'Story removed', description: `${name} was told why.` }),
    },
    restore: {
      icon: RotateCcw,
      tone: 'brand',
      title: 'Restore this story?',
      description: `It shows to ${name}’s study partners again until it runs out ${runsOut}. They are told it was restored.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you restoring this story?',
      explainsConflicts: true,
      confirmLabel: 'Restore story',
      pendingLabel: 'Restoring…',
      isDestructive: false,
      change: change('restore'),
      toast: () => ({ title: 'Story restored', description: `${name} was told it’s back.` }),
    },
  };
}

/** The ⋯ menu of a story, by its status. Stories that ran out can only be viewed. */
export function storyMenu(
  item: StoryItem,
  can: FeedAbilities,
  now: Date = new Date(),
): FeedMenuEntry[] {
  const view: FeedMenuEntry = {
    key: 'view',
    label: 'View story',
    icon: CircleDot,
    href: itemHref('stories', item.id),
  };
  if (!can.canAct) return [view];
  const specs = storySpecs(item);
  if (item.status === 'removed') {
    return hasRunOut(item, now)
      ? [view]
      : [view, { key: 'restore', label: 'Restore story', icon: RotateCcw, spec: specs.restore }];
  }
  if (item.status === 'expired') return [view];
  return [
    view,
    ...(item.status === 'reported'
      ? [{ key: 'dismiss', label: 'Dismiss reports', icon: ShieldCheck, spec: specs.dismiss }]
      : []),
    {
      key: 'remove',
      label: 'Remove story',
      icon: Trash2,
      tone: 'danger' as const,
      spec: specs.remove,
    },
  ];
}
