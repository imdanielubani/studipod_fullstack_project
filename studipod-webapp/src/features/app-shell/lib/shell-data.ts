import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { useSessionStore } from '@/stores/session-store';

import type { BadgeSource } from './navigation';

export type PlanId = 'free' | 'plus';

/** What the shell shows around every page: who is signed in, counts and plan usage. */
export type ShellData = {
  user: { name: string; email: string; initials: string } | null;
  counts: Record<BadgeSource, number>;
  hasUnreadNotifications: boolean;
  plan: PlanId;
  videoMinutes: { used: number; limit: number };
  /** Booking requests, messages, group posts… shown in the bell panel. */
  notifications: readonly ShellNotification[];
};

export type NotificationKind = 'message' | 'group' | 'invite' | 'request' | 'reminder';

export type ShellNotification = {
  id: string;
  kind: NotificationKind;
  isUnread: boolean;
  title: string;
  body: string;
  time: string;
};

/**
 * Example values from the design. Unread messages, plan usage and notifications have no API
 * yet ("usage numbers are examples until plan limits are agreed"), so the shell shows these
 * until those services exist. The signed-in candidate and the Sessions badge are real: the
 * badge counts the requests waiting for your answer (see `useShellData`).
 */
export const SAMPLE_SHELL_DATA: Omit<ShellData, 'user'> = {
  counts: { sessionRequests: 2, unreadMessages: 3 },
  hasUnreadNotifications: true,
  plan: 'free',
  videoMinutes: { used: 42, limit: 60 },
  notifications: [
    {
      id: 'n1',
      kind: 'message',
      isUnread: true,
      title: 'New message from Sarah Kelly',
      body: '“See you at 19:00!”',
      time: '12 min',
    },
    {
      id: 'n2',
      kind: 'group',
      isUnread: true,
      title: 'New post in Final FRCA, Sep 2027',
      body: 'Chidi Okafor shared SOE revision notes',
      time: '1 h',
    },
    {
      id: 'n3',
      kind: 'invite',
      isUnread: true,
      title: 'Group invitation',
      body: 'Grace Eze invited you to North West SOE Circle',
      time: '4 h',
    },
    {
      id: 'n4',
      kind: 'request',
      isUnread: false,
      title: 'New booking request',
      body: 'Maya Thompson wants to practise Physiology on Sun 29 Nov, 14:00',
      time: '5 h',
    },
    {
      id: 'n5',
      kind: 'reminder',
      isUnread: false,
      title: 'Reminder: Pharmacology SOE',
      body: 'Today 19:00 with Sarah Kelly · room opens 18:50',
      time: 'Yesterday',
    },
  ],
};

/** "Daniel Ubani" → "DU"; one name gives one letter. */
export function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}

export function useShellData(): ShellData {
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const user = candidate
    ? {
        name: `${candidate.firstName} ${candidate.lastName}`.trim(),
        email: candidate.email,
        initials: initialsOf(candidate.firstName, candidate.lastName),
      }
    : null;
  // Requests waiting for your answer, from the same store as Sessions, Calendar and Home,
  // so accepting or declining one updates the badge straight away.
  const sessionRequests = useSessionsStore((state) => state.requests.length);
  // With the API, MessagesBadgeSync keeps the count of conversations with unread messages.
  const liveUnread = useMessagesStore((state) => state.unreadTotal);
  return {
    ...SAMPLE_SHELL_DATA,
    counts: {
      ...SAMPLE_SHELL_DATA.counts,
      sessionRequests,
      unreadMessages: liveUnread ?? SAMPLE_SHELL_DATA.counts.unreadMessages,
    },
    user,
  };
}
