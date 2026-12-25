import type { ShellIconName } from '@/components/ui/icon';

import type { NotificationView } from '../api';

/** Where a notification belongs in the filters and which words name it. */
export type NotificationCategory =
  | 'messages'
  | 'groups'
  | 'requests'
  | 'partners'
  | 'sessions'
  | 'reminders'
  | 'account'
  | 'announcements'
  | 'feed'
  | 'other';

export type KindStyle = {
  category: NotificationCategory;
  /** Asks the candidate to answer something (the Requests filter). */
  isRequest?: boolean;
  icon: ShellIconName;
  /** Tile behind the icon when there is no person to show. */
  tile: string;
  tint: string;
};

const MESSAGE: KindStyle = {
  category: 'messages',
  icon: 'message',
  tile: 'bg-success-bg',
  tint: 'text-icon-success',
};
const REQUEST: KindStyle = {
  category: 'requests',
  isRequest: true,
  icon: 'user',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
const SESSION: KindStyle = {
  category: 'sessions',
  icon: 'calendar',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
const REMINDER: KindStyle = {
  category: 'reminders',
  icon: 'clock',
  tile: 'bg-warning-bg',
  tint: 'text-icon-warning',
};
const ACCOUNT: KindStyle = {
  category: 'account',
  icon: 'info',
  tile: 'bg-neutral-bg',
  tint: 'text-icon-strong',
};
const PARTNER: KindStyle = {
  category: 'partners',
  icon: 'user',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
/** News from the StudiPod team: no person, the brand tile with a megaphone. */
const ANNOUNCEMENT: KindStyle = {
  category: 'announcements',
  icon: 'megaphone',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
/** Updates from StudiPod about your exams and your week: no person, the brand tile. */
const UPDATE: KindStyle = {
  category: 'account',
  icon: 'sparkle',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
/** Study group membership: the brand tile with the groups icon. */
const GROUP: KindStyle = {
  category: 'groups',
  icon: 'groups',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
/** Feed activity on your posts and comments (design 20B · Feed, "Notifications (feed activity)"). */
const FEED: KindStyle = {
  category: 'feed',
  icon: 'comment',
  tile: 'bg-brand-soft',
  tint: 'text-icon-brand',
};
const OTHER: KindStyle = {
  category: 'other',
  icon: 'bell',
  tile: 'bg-neutral-bg',
  tint: 'text-icon-strong',
};

const KINDS: Record<string, KindStyle> = {
  'message.received': MESSAGE,
  'session.requested': REQUEST,
  'session.accepted': SESSION,
  'session.declined': { ...SESSION, icon: 'x', tile: 'bg-neutral-bg', tint: 'text-icon-strong' },
  'session.moved': SESSION,
  'session.cancelled': {
    ...SESSION,
    icon: 'alert',
    tile: 'bg-danger-bg',
    tint: 'text-icon-danger',
  },
  'session.reminder': REMINDER,
  'session.room-open': { ...REMINDER, icon: 'video' },
  'moderation.notice': { ...ACCOUNT, icon: 'alert' },
  'moderation.report-reviewed': ACCOUNT,
  'moderation.appeal-answered': ACCOUNT,
  // Study groups: hrefs come from the API (the chat, Groups › Invitations, the group's page).
  'group.message': { ...MESSAGE, icon: 'groups' },
  'group.invited': { ...REQUEST, icon: 'groups' },
  'group.suspended': { ...ACCOUNT, icon: 'alert' },
  'group.restored': { ...ACCOUNT, icon: 'groups' },
  // Partner requests: only "received" and "accepted" notify (declining stays private).
  'partner.request-received': { ...PARTNER, isRequest: true },
  'partner.request-accepted': { ...PARTNER, icon: 'check' },
  'account.announcement': ANNOUNCEMENT,
  // Things people do. Group membership opens the group (or Groups once you're out of it).
  'group.removed': { ...GROUP, icon: 'logout', tile: 'bg-neutral-bg', tint: 'text-icon-strong' },
  'group.made-moderator': GROUP,
  'group.no-longer-moderator': { ...GROUP, tile: 'bg-neutral-bg', tint: 'text-icon-strong' },
  'group.made-owner': { ...GROUP, icon: 'sparkle' },
  'group.deleted': { ...GROUP, icon: 'trash', tile: 'bg-danger-bg', tint: 'text-icon-danger' },
  'group.member-joined': { ...GROUP, icon: 'user' },
  // Mentions and reactions open the chat.
  'group.mention': { ...MESSAGE, icon: 'groups' },
  'message.reaction': { ...MESSAGE, icon: 'sparkle' },
  // Opens the session, where Join is.
  'session.partner-waiting': {
    ...SESSION,
    icon: 'video',
    tile: 'bg-warning-bg',
    tint: 'text-icon-warning',
  },
  'partner.request-expiring': { ...PARTNER, isRequest: true, icon: 'clock' },
  // Scheduled reminders: finishing set-up, the exam countdown and study days.
  'account.finish-setup': { ...REMINDER, icon: 'user' },
  'exam.countdown': { ...REMINDER, icon: 'calendar' },
  'exam.tomorrow': { ...REMINDER, icon: 'calendar' },
  'account.availability-nudge': REMINDER,
  // Updates: exam requests, new people and exams, the weekly summary.
  'exam.request-added': { ...UPDATE, icon: 'check-circle' },
  'exam.request-declined': {
    ...UPDATE,
    icon: 'info',
    tile: 'bg-neutral-bg',
    tint: 'text-icon-strong',
  },
  'partner.new-on-exam': { ...UPDATE, category: 'partners', icon: 'search-user' },
  'exam.new-in-directory': { ...UPDATE, icon: 'book' },
  'account.weekly-summary': UPDATE,
  // "Rate your session": links to /sessions/<id>/feedback (Sessions filter).
  // Feed: comments, replies and mentions open the post (at the comment); likes open it too; Follow sends a
  // partner request, which opens their profile; a removed post opens why it was removed.
  'feed.comment': FEED,
  'feed.reply': { ...FEED, icon: 'reply' },
  'feed.mention': FEED,
  'feed.like': { ...FEED, icon: 'heart-filled', tile: 'bg-danger-bg', tint: 'text-icon-danger' },
  // A like on your comment or reply opens the post or reel at that comment.
  'feed.comment-like': {
    ...FEED,
    icon: 'heart-filled',
    tile: 'bg-danger-bg',
    tint: 'text-icon-danger',
  },
  'feed.follow': { ...FEED, isRequest: true, icon: 'user' },
  'feed.post-removed': { ...FEED, icon: 'alert', tile: 'bg-danger-bg', tint: 'text-icon-danger' },
  // Support replied to a ticket: opens the ticket (the href comes from the API).
  'support.reply': { ...ACCOUNT, icon: 'help', tile: 'bg-brand-soft', tint: 'text-icon-brand' },
  // Calendar sync stopped: opens Settings › Connected accounts to reconnect.
  'calendar.sync-stopped': {
    ...ACCOUNT,
    icon: 'calendar',
    tile: 'bg-warning-bg',
    tint: 'text-icon-warning',
  },
  // A StudiPod team resource for one of your exams: opens it in the Resource library.
  'resource.added': { ...UPDATE, icon: 'folder' },
  // Billing (hrefs from the API): a failed renewal and an ended plan open Plan & billing, a
  // receipt opens its invoice.
  'billing.payment-failed': {
    ...ACCOUNT,
    icon: 'card',
    tile: 'bg-danger-bg',
    tint: 'text-icon-danger',
  },
  'billing.receipt': {
    ...ACCOUNT,
    icon: 'check-circle',
    tile: 'bg-success-bg',
    tint: 'text-icon-success',
  },
  'billing.subscription-ended': {
    ...ACCOUNT,
    icon: 'card',
    tile: 'bg-warning-bg',
    tint: 'text-icon-warning',
  },
  'session.feedback': {
    ...SESSION,
    icon: 'sparkle',
    tile: 'bg-warning-bg',
    tint: 'text-icon-warning',
  },
};

export function kindOf(type: string): KindStyle {
  return KINDS[type] ?? OTHER;
}

/** Filters on the bell panel (tablet, desktop) and the Notifications page. */
export const PANEL_FILTERS = ['all', 'unread', 'requests'] as const;
export const PAGE_FILTERS = [
  'all',
  'unread',
  'requests',
  'sessions',
  'messages',
  'feed',
  'account',
] as const;
export type NotificationFilter = (typeof PAGE_FILTERS)[number];

export function matchesFilter(item: NotificationView, filter: NotificationFilter): boolean {
  const kind = kindOf(item.type);
  const { category } = kind;
  switch (filter) {
    case 'all':
      return true;
    case 'unread':
      return item.isUnread;
    case 'requests':
      return kind.isRequest === true;
    case 'sessions':
      return category === 'sessions' || category === 'requests' || category === 'reminders';
    case 'messages':
      return category === 'messages' || category === 'groups';
    case 'feed':
      return category === 'feed';
    case 'account':
      return category === 'account';
  }
}

/** Only links inside the app are followed; anything else opens Notifications. */
export function safeHref(href: string): string {
  return href.startsWith('/') && !href.startsWith('//') && !href.includes('\\')
    ? href
    : '/notifications';
}
