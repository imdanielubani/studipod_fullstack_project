import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  Lock,
  MessageSquare,
  MessageSquareOff,
  RotateCcw,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from 'next';

import type { AccessItem, CommentItem, ContentItem, FeedPerson, PhotoItem } from '../api/contract';
import { reportersPhrase } from '../lib/format';
import { formatFeedDay } from '../lib/time';
import type { ActionDialogSpec } from './feed-dialogs';
import { itemHref, userHref } from './feed-ui';

/** A row-menu (or header) action: it opens a page, or a popup. */
export type FeedMenuEntry = {
  key: string;
  label: string;
  icon: LucideIcon;
  tone?: 'danger';
  href?: Route;
  spec?: ActionDialogSpec;
};

export type FeedAbilities = {
  canAct: boolean;
  canReview: boolean;
  canManageAccess: boolean;
};

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const possessive = (name: string) => `${name}’s`;

const PAUSE_TEXT = {
  post: 'They can still read and like posts. Their existing posts stay up unless you remove them.',
  reel: 'They can still watch and like reels and posts. Their existing reels stay up unless you remove them.',
  comment:
    'They can still read and like posts and reels. They can’t post, comment or share reels until the pause ends.',
} as const;

/** "Pause Ifeoma Nwosu's posting": the popup for a pause starting now. */
export function pauseSpec(
  person: FeedPerson,
  from: keyof typeof PAUSE_TEXT,
  again?: { endedAt: string },
): ActionDialogSpec {
  const name = person.fullName;
  return {
    icon: Clock,
    tone: 'danger',
    title: again
      ? `Pause ${possessive(name)} posting again?`
      : `Pause ${possessive(name)} posting?`,
    description: again
      ? `Their last pause ended on ${formatFeedDay(again.endedAt)}. They can still read and like posts and reels.`
      : PAUSE_TEXT[from],
    needsReason: true,
    reasonPlaceholder: 'Why are you pausing their posting?',
    pause: from === 'post' && !again ? 'combined' : 'split',
    codePhrase: `pausing ${possessive(name)} posting`,
    confirmLabel: 'Pause posting',
    pendingLabel: 'Pausing…',
    isDestructive: true,
    change: ({ reason, days }) => ({ kind: 'pause', personId: person.id, days, reason }),
    toast: ({ until }) => ({
      title: `Posting paused until ${formatFeedDay(until)}`,
      description: `${name} was told by email and in the app.`,
    }),
  };
}

function pauseEntry(person: FeedPerson, from: keyof typeof PAUSE_TEXT): FeedMenuEntry {
  return {
    key: 'pause',
    label: `Pause ${possessive(person.fullName)} posting`,
    icon: Lock,
    tone: 'danger',
    spec: pauseSpec(person, from),
  };
}

type ContentSpecs = Record<
  'hide' | 'commentsOff' | 'commentsOn' | 'remove' | 'approve' | 'decline' | 'unhide' | 'restore',
  ActionDialogSpec
>;

/** Every popup for a post or reel. */
export function contentSpecs(item: ContentItem): ContentSpecs {
  const noun = item.kind;
  const Noun = capital(noun);
  const name = item.author.fullName;
  const everyone = item.sharedWith === 'Everyone';
  const contentChange =
    (
      action:
        | 'hide'
        | 'unhide'
        | 'remove'
        | 'restore'
        | 'approve'
        | 'decline'
        | 'commentsOff'
        | 'commentsOn',
    ) =>
    ({ reason }: { reason: string }) => ({ kind: 'content' as const, id: item.id, action, reason });

  return {
    hide: {
      icon: EyeOff,
      tone: 'warning',
      title: `Hide this ${noun}?`,
      description: `It disappears from every feed. ${name} can still see it, marked “Hidden by StudiPod”.`,
      needsReason: true,
      reasonPlaceholder: `Why are you hiding this ${noun}?`,
      confirmLabel: `Hide ${noun}`,
      pendingLabel: 'Hiding…',
      isDestructive: false,
      change: contentChange('hide'),
      toast: () => ({ title: `${Noun} hidden`, description: `Only ${name} can see it now.` }),
    },
    commentsOff: {
      icon: MessageSquareOff,
      tone: 'warning',
      title: 'Turn off comments?',
      description: 'No one can add new comments. Existing comments stay visible.',
      needsReason: false,
      confirmLabel: 'Turn off comments',
      pendingLabel: 'Turning off…',
      isDestructive: false,
      change: contentChange('commentsOff'),
      toast: () => ({
        title: 'Comments turned off',
        description: `${name} was told in a notification.`,
      }),
    },
    commentsOn: {
      icon: MessageSquare,
      tone: 'brand',
      title: 'Turn comments back on?',
      description: `People can comment on ${possessive(name)} ${noun} again.`,
      needsReason: false,
      confirmLabel: 'Turn on comments',
      pendingLabel: 'Turning on…',
      isDestructive: false,
      change: contentChange('commentsOn'),
      toast: () => ({
        title: 'Comments turned on',
        description: `${name} was told in a notification.`,
      }),
    },
    remove: {
      icon: Trash2,
      tone: 'danger',
      title: `Remove this ${noun}?`,
      description: `The ${noun} is deleted for everyone. ${name} is told why and sees the reason on a notice page.`,
      needsReason: true,
      reasonPlaceholder: `Why are you removing this ${noun}? Name the feed rule if you can.`,
      codePhrase: `removing ${item.number}`,
      confirmLabel: `Remove ${noun}`,
      pendingLabel: 'Removing…',
      isDestructive: true,
      change: contentChange('remove'),
      toast: () => ({ title: `${Noun} removed`, description: `${name} was told why.` }),
    },
    approve: {
      icon: CheckCircle2,
      tone: 'success',
      title: 'Approve and publish?',
      description: `${possessive(name)} first ${noun} goes live ${everyone ? 'for everyone' : `in ${item.sharedWith}`}. Their next ${noun}s won’t need review.`,
      needsReason: false,
      confirmLabel: 'Approve and publish',
      pendingLabel: 'Publishing…',
      isDestructive: false,
      change: contentChange('approve'),
      toast: () => ({ title: `${Noun} published`, description: `${name} was told it’s live.` }),
    },
    decline: {
      icon: XCircle,
      tone: 'danger',
      title: `Decline this ${noun}?`,
      description: `It won’t be published. ${name} is told why and can post again.`,
      needsReason: true,
      reasonPlaceholder: `Why are you declining this ${noun}?`,
      confirmLabel: `Decline ${noun}`,
      pendingLabel: 'Declining…',
      isDestructive: true,
      change: contentChange('decline'),
      toast: () => ({ title: `${Noun} declined`, description: `${name} was told why.` }),
    },
    unhide: {
      icon: Eye,
      tone: 'brand',
      title: `Unhide this ${noun}?`,
      description: `${possessive(name)} ${noun} goes back into the feed for everyone it was shared with.`,
      needsReason: true,
      reasonPlaceholder: `Why are you unhiding this ${noun}?`,
      confirmLabel: `Unhide ${noun}`,
      pendingLabel: 'Unhiding…',
      isDestructive: false,
      change: contentChange('unhide'),
      toast: () => ({
        title: `${Noun} unhidden`,
        description: everyone
          ? 'It’s back in the feed for everyone.'
          : `It’s back in the feed for ${item.sharedWith}.`,
      }),
    },
    restore: {
      icon: RotateCcw,
      tone: 'brand',
      title: `Restore this ${noun}?`,
      description: `${possessive(name)} ${noun} goes back into the feed and they’re told it was restored.`,
      needsReason: true,
      reasonPlaceholder: `Why are you restoring this ${noun}?`,
      confirmLabel: `Restore ${noun}`,
      pendingLabel: 'Restoring…',
      isDestructive: false,
      change: contentChange('restore'),
      toast: () => ({
        title: `${Noun} restored`,
        description: `${name} was told it’s back in the feed.`,
      }),
    },
  };
}

/** The ⋯ menu of a post or reel, by its status. */
export function contentMenu(item: ContentItem, can: FeedAbilities): FeedMenuEntry[] {
  const area = item.kind === 'post' ? 'posts' : 'reels';
  const noun = item.kind;
  const specs = contentSpecs(item);
  const view: FeedMenuEntry = {
    key: 'view',
    label: `View ${noun}`,
    icon: FileText,
    href: itemHref(area, item.id),
  };
  const entries: Array<FeedMenuEntry | false> = (() => {
    switch (item.status) {
      case 'live':
      case 'reported':
        return [
          view,
          can.canAct && { key: 'hide', label: 'Hide from feed', icon: EyeOff, spec: specs.hide },
          can.canAct &&
            (item.commentsOff
              ? {
                  key: 'commentsOn',
                  label: 'Turn on comments',
                  icon: MessageSquare,
                  spec: specs.commentsOn,
                }
              : {
                  key: 'commentsOff',
                  label: 'Turn off comments',
                  icon: MessageSquareOff,
                  spec: specs.commentsOff,
                }),
          can.canManageAccess && pauseEntry(item.author, item.kind),
          can.canAct && {
            key: 'remove',
            label: `Remove ${noun}`,
            icon: Trash2,
            tone: 'danger' as const,
            spec: specs.remove,
          },
        ];
      case 'held':
        return [
          view,
          can.canReview && {
            key: 'approve',
            label: 'Approve and publish',
            icon: CheckCircle2,
            spec: specs.approve,
          },
          can.canReview && {
            key: 'decline',
            label: `Decline ${noun}`,
            icon: XCircle,
            tone: 'danger' as const,
            spec: specs.decline,
          },
        ];
      case 'hidden':
        return [
          view,
          can.canAct && { key: 'unhide', label: `Unhide ${noun}`, icon: Eye, spec: specs.unhide },
        ];
      case 'removed':
        return [
          view,
          can.canAct && {
            key: 'restore',
            label: `Restore ${noun}`,
            icon: RotateCcw,
            spec: specs.restore,
          },
        ];
    }
  })();
  return entries.filter((entry): entry is FeedMenuEntry => entry !== false);
}

type CommentSpecs = Record<'dismiss' | 'remove' | 'restore', ActionDialogSpec>;

export function commentSpecs(item: CommentItem): CommentSpecs {
  const name = item.author.fullName;
  const change =
    (action: 'remove' | 'restore' | 'dismiss') =>
    ({ reason }: { reason: string }) => ({ kind: 'comment' as const, id: item.id, action, reason });
  const reporters = reportersPhrase(item.reports);
  return {
    dismiss: {
      icon: ShieldCheck,
      tone: 'brand',
      title: 'Dismiss the reports?',
      description: `${possessive(name)} comment stays up. ${capital(reporters)} ${item.reports === 1 ? 'is' : 'are'} told it doesn’t break the feed rules.`,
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
    remove: {
      icon: Trash2,
      tone: 'danger',
      title: 'Remove this comment?',
      description: `The comment is deleted for everyone. ${name} is told why.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you removing this comment? Name the feed rule if you can.',
      codePhrase: `removing ${item.number}`,
      confirmLabel: 'Remove comment',
      pendingLabel: 'Removing…',
      isDestructive: true,
      change: change('remove'),
      toast: () => ({ title: 'Comment removed', description: `${name} was told why.` }),
    },
    restore: {
      icon: RotateCcw,
      tone: 'brand',
      title: 'Restore this comment?',
      description: `${possessive(name)} comment goes back under ${possessive(item.onOwner)} ${item.onKind} and they’re told it was restored.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you restoring this comment?',
      confirmLabel: 'Restore comment',
      pendingLabel: 'Restoring…',
      isDestructive: false,
      change: change('restore'),
      toast: () => ({ title: 'Comment restored', description: `${name} was told it’s back.` }),
    },
  };
}

export function commentMenu(item: CommentItem, can: FeedAbilities): FeedMenuEntry[] {
  const specs = commentSpecs(item);
  const view: FeedMenuEntry = {
    key: 'view',
    label: 'View comment',
    icon: FileText,
    href: itemHref('comments', item.id),
  };
  const remove: FeedMenuEntry = {
    key: 'remove',
    label: 'Remove comment',
    icon: Trash2,
    tone: 'danger',
    spec: specs.remove,
  };
  const entries: Array<FeedMenuEntry | false> =
    item.status === 'removed'
      ? [
          view,
          can.canAct && {
            key: 'restore',
            label: 'Restore comment',
            icon: RotateCcw,
            spec: specs.restore,
          },
        ]
      : [
          view,
          can.canAct &&
            item.status === 'reported' && {
              key: 'dismiss',
              label: 'Dismiss reports',
              icon: ShieldCheck,
              spec: specs.dismiss,
            },
          can.canManageAccess && pauseEntry(item.author, 'comment'),
          can.canAct && remove,
        ];
  return entries.filter((entry): entry is FeedMenuEntry => entry !== false);
}

type PhotoSpecs = Record<'remove' | 'dismiss' | 'ask' | 'restore', ActionDialogSpec>;

export function photoSpecs(item: PhotoItem): PhotoSpecs {
  const name = item.author.fullName;
  const change =
    (action: 'remove' | 'restore' | 'dismiss' | 'askDescription') =>
    ({ reason }: { reason: string }) => ({ kind: 'photo' as const, id: item.id, action, reason });
  const reporters = reportersPhrase(item.reports);
  return {
    remove: {
      icon: Trash2,
      tone: 'danger',
      title: 'Remove this photo?',
      description: `Only this photo is removed. The rest of ${possessive(name)} post stays up, and they’re told why.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you removing this photo? Name the feed rule if you can.',
      confirmLabel: 'Remove photo',
      pendingLabel: 'Removing…',
      isDestructive: true,
      change: change('remove'),
      toast: () => ({ title: 'Photo removed', description: `${name} was told why.` }),
    },
    dismiss: {
      icon: ShieldCheck,
      tone: 'brand',
      title: 'Dismiss the reports?',
      description: `${possessive(name)} photo stays up. ${capital(reporters)} ${item.reports === 1 ? 'is' : 'are'} told it doesn’t break the feed rules.`,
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
    ask: {
      icon: ImagePlus,
      tone: 'brand',
      title: `Ask ${name} for a description?`,
      description:
        'They get a notification asking them to describe the photo for people who use screen readers. The photo stays up.',
      needsReason: false,
      confirmLabel: 'Send request',
      pendingLabel: 'Sending…',
      isDestructive: false,
      change: change('askDescription'),
      toast: () => ({
        title: 'Request sent',
        description: `${name} was asked to describe the photo.`,
      }),
    },
    restore: {
      icon: RotateCcw,
      tone: 'brand',
      title: 'Restore this photo?',
      description: `${possessive(name)} photo goes back into their post and they’re told it was restored.`,
      needsReason: true,
      reasonPlaceholder: 'Why are you restoring this photo?',
      confirmLabel: 'Restore photo',
      pendingLabel: 'Restoring…',
      isDestructive: false,
      change: change('restore'),
      toast: () => ({ title: 'Photo restored', description: `${name} was told it’s back.` }),
    },
  };
}

export function photoMenu(
  item: PhotoItem,
  can: FeedAbilities,
  postHref: Route | null,
): FeedMenuEntry[] {
  const specs = photoSpecs(item);
  const view: FeedMenuEntry = {
    key: 'view',
    label: 'View photo',
    icon: FileText,
    href: itemHref('photos', item.id),
  };
  const openPost: FeedMenuEntry | false = postHref !== null && {
    key: 'post',
    label: 'Open post',
    icon: FileText,
    href: postHref,
  };
  if (item.status === 'removed') {
    return [
      view,
      ...(can.canAct
        ? [{ key: 'restore', label: 'Restore photo', icon: RotateCcw, spec: specs.restore }]
        : []),
    ];
  }
  const entries: Array<FeedMenuEntry | false> = [
    view,
    can.canAct &&
      item.status === 'reported' && {
        key: 'dismiss',
        label: 'Dismiss reports',
        icon: ShieldCheck,
        spec: specs.dismiss,
      },
    can.canAct &&
      item.description === null && {
        key: 'ask',
        label: 'Ask for a description',
        icon: ImagePlus,
        spec: specs.ask,
      },
    openPost,
    can.canAct && {
      key: 'remove',
      label: 'Remove photo',
      icon: Trash2,
      tone: 'danger',
      spec: specs.remove,
    },
  ];
  return entries.filter((entry): entry is FeedMenuEntry => entry !== false);
}

export function accessMenu(item: AccessItem, can: FeedAbilities): FeedMenuEntry[] {
  const name = item.person.fullName;
  const profile: FeedMenuEntry = {
    key: 'profile',
    label: 'View profile',
    icon: UserRound,
    href: userHref(item.person.id),
  };
  if (!can.canManageAccess) return [profile];
  if (item.status !== 'paused') {
    return [
      profile,
      {
        key: 'pauseAgain',
        label: 'Pause posting again',
        icon: Lock,
        tone: 'danger',
        spec: pauseSpec(item.person, 'comment', { endedAt: item.until }),
      },
    ];
  }
  return [
    profile,
    {
      key: 'changeEnd',
      label: 'Change end date',
      icon: CalendarClock,
      spec: {
        icon: CalendarClock,
        tone: 'brand',
        title: 'Change when posting comes back',
        description: `${name} is told the new date by email and in the app.`,
        needsReason: true,
        reasonPlaceholder: 'Why are you changing the date?',
        changeEnd: item.until,
        codePhrase: `changing when ${name} can post again`,
        confirmLabel: 'Save new date',
        pendingLabel: 'Saving…',
        isDestructive: false,
        change: ({ reason, until }) => ({ kind: 'changeEnd', accessId: item.id, until, reason }),
        toast: ({ until }) => ({
          title: `Pause now ends ${formatFeedDay(until)}`,
          description: `${name} was told.`,
        }),
      },
    },
    {
      key: 'restore',
      label: 'Restore posting now',
      icon: RotateCcw,
      spec: {
        icon: RotateCcw,
        tone: 'brand',
        title: `Let ${name} post again?`,
        description: 'They can post straight away. They are told by email and in the app.',
        needsReason: true,
        reasonPlaceholder: 'Why are you restoring their posting?',
        confirmLabel: 'Restore posting',
        pendingLabel: 'Restoring…',
        isDestructive: false,
        change: ({ reason }) => ({ kind: 'restoreAccess', accessId: item.id, reason }),
        toast: () => ({ title: `${name} can post again`, description: 'They were told by email.' }),
      },
    },
  ];
}
