import type { TransactionRow } from '@/features/subscription-management/api/contract';

// Dashboard › Overview, as GET /api/v1/admin/dashboard returns it (studipod-backend
// src/modules/admin/dashboard). Parts the administrator's role can't open are left out.

/** A figure the platform doesn't record yet (payments, subscriptions, video). */
export type Untracked = { tracked: false };
export type Count = { tracked: true; value: number };
/** Money in whole US cents (Billing). */
export type Money = { tracked: true; valueCents: number; currency: 'usd' };

export const SUPPORT_TOPICS = [
  'video',
  'sessions',
  'partners',
  'billing',
  'account',
  'messages',
  'exams',
  'other',
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

export const SUPPORT_PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type SupportPriority = (typeof SUPPORT_PRIORITIES)[number];

export type PendingTicket = {
  id: string;
  /** "TCK-1042". */
  reference: string;
  subject: string;
  candidateName: string;
  topic: SupportTopic;
  priority: SupportPriority;
  overdue: boolean;
  createdAt: string;
};

export type ActivityItem = {
  id: string;
  administrator: {
    id: string | null;
    name: string;
    /** Their profile photo; null or left out when they have none. */
    photoUrl?: string | null;
  };
  /** "Signed in from Lagos, NG". */
  description: string;
  createdAt: string;
};

export type DashboardOverview = {
  /** When the numbers were read. */
  generatedAt: string;
  now: {
    activeNow?: Count;
    /** A count once sessions are recorded (studipod-backend bookings). */
    sessionsInProgress?: Untracked | Count;
    openTickets?: Count;
  };
  kpis: {
    totalUsers?: Count & { newLast30Days: number };
    activeUsers?: Count & { percentOfUsers: number };
    newRegistrations?: Count & { previous30Days: number };
    /** Needs billing.view. */
    activeSubscriptions?: Untracked | Count;
    monthlyRecurringRevenue?: Untracked | Money;
    studySessions?: Untracked | Count;
    videoMinutes?: Untracked;
    /** Study groups that exist now (active or suspended). Needs groups.view. */
    studyGroups?: Count & { suspended: number };
    openTickets?: Count & { overdue: number };
  };
  pendingTickets?: { tracked: true; total: number; items: PendingTicket[] };
  /** The latest 5 payments and refunds. Needs billing.view. */
  recentPayments?: Untracked | { tracked: true; items: TransactionRow[] };
  failedVideoSessions?: Untracked;
  activity?: { tracked: true; items: ActivityItem[] };
};

export interface DashboardApi {
  getOverview(): Promise<DashboardOverview>;
}
