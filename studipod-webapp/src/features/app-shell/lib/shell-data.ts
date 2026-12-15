import type { CandidatePlan } from '@/features/authentication/api/contract';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { sessionsSource } from '@/features/sessions/api';
import { useHasUnreadNotifications } from '@/features/notifications/hooks/use-notifications';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';
import { useSessionStore } from '@/stores/session-store';

import type { BadgeSource } from './navigation';

export type PlanId = CandidatePlan;

/** What the shell shows around every page: who is signed in, counts and plan usage. */
export type ShellData = {
  /** `photoUrl`: their own photo (Settings › Profile photo); initials show without one. */
  user: { name: string; email: string; initials: string; photoUrl?: string | null } | null;
  counts: Record<BadgeSource, number>;
  /** The bell's dot: anything unread in Notifications. */
  hasUnreadNotifications: boolean;
  plan: PlanId;
  /** Video minutes this month; null where they aren't counted yet (every API). */
  videoMinutes: { used: number; limit: number } | null;
};

/**
 * Example values from the design. Plan usage has no API yet ("usage numbers are examples
 * until plan limits are agreed"), so the shell shows these until that service exists. The
 * signed-in candidate, the badges and the bell are real (see `useShellData`).
 */
export const SAMPLE_SHELL_DATA: Omit<ShellData, 'user'> = {
  counts: { sessionRequests: 2, unreadMessages: 3 },
  hasUnreadNotifications: false,
  plan: 'free',
  videoMinutes: { used: 42, limit: 60 },
};

/** "Daniel Ubani" → "DU"; one name gives one letter. */
export function initialsOf(firstName: string, lastName: string): string {
  return `${firstName.trim().charAt(0)}${lastName.trim().charAt(0)}`.toUpperCase();
}

export function useShellData(): ShellData {
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  // The same photo as Settings, so a new one shows around the app straight away.
  const { photoUrl } = useOwnPhoto();
  const user = candidate
    ? {
        name: `${candidate.firstName} ${candidate.lastName}`.trim(),
        email: candidate.email,
        initials: initialsOf(candidate.firstName, candidate.lastName),
        photoUrl,
      }
    : null;
  // Requests waiting for your answer, from the same store as Sessions, Calendar and Home,
  // so accepting or declining one updates the badge straight away.
  const sessionRequests = useSessionsStore((state) => state.requests.length);
  // With the API, MessagesBadgeSync keeps the count of conversations with unread messages.
  const liveUnread = useMessagesStore((state) => state.unreadTotal);
  // The bell follows the unread count from Notifications (live with the socket).
  const hasUnreadNotifications = useHasUnreadNotifications();
  return {
    ...SAMPLE_SHELL_DATA,
    // The signed-in candidate's plan from the session (the sample's until someone signs in).
    plan: candidate?.plan ?? SAMPLE_SHELL_DATA.plan,
    // The backend doesn't count video minutes yet: only the built-in sample shows a meter.
    videoMinutes: sessionsSource() === 'sample' ? SAMPLE_SHELL_DATA.videoMinutes : null,
    hasUnreadNotifications,
    counts: {
      ...SAMPLE_SHELL_DATA.counts,
      sessionRequests,
      unreadMessages: liveUnread ?? SAMPLE_SHELL_DATA.counts.unreadMessages,
    },
    user,
  };
}
