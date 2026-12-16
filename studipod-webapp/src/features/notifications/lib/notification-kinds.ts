import type { ShellIconName } from '@/components/ui/icon';

import type { NotificationView } from '../api';

/** Where a notification belongs in the filters and which words name it. */
export type NotificationCategory =
  | 'messages'
  | 'requests'
  | 'partners'
  | 'sessions'
  | 'reminders'
  | 'account'
  | 'announcements'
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
      return category === 'messages';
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
