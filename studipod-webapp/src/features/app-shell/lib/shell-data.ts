import type { CandidatePlan } from '@/features/authentication/api/contract';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { useHasUnreadNotifications } from '@/features/notifications/hooks/use-notifications';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { useOwnPhoto } from '@/features/settings/hooks/use-own-profile';
import {
  useBillingSummaryStore,
  type ShellBilling,
} from '@/features/subscriptions/lib/billing-summary';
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
  /** The plan and its usage from `GET /billing/me`; null until it answers. */
  billing: ShellBilling | null;
};

/** "Ada Obi" → "AO"; one name gives one letter. */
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
  // The plan in force from the billing API (BillingSync), so an upgrade shows straight away.
  const billing = useBillingSummaryStore((state) => (candidate ? state.summary : null));
  const sessionPlan: PlanId = candidate?.plan ?? 'free';
  return {
    plan: billing ? (billing.isPaid ? 'plus' : 'free') : sessionPlan,
    billing,
    hasUnreadNotifications,
    // No count until the stores answer: the badges stay hidden rather than guess.
    counts: { sessionRequests, unreadMessages: liveUnread ?? 0 },
    user,
  };
}
