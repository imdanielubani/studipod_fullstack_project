import { z } from 'zod';

import { transactionRowSchema } from '@/features/subscription-management/api/contract';
import type { HttpClient } from '@/services/http/http-client';

import {
  SUPPORT_PRIORITIES,
  SUPPORT_TOPICS,
  type DashboardApi,
  type DashboardOverview,
} from './contract';

/** Dashboard routes on studipod-backend (`/api/v1/admin/dashboard`). */
export const DASHBOARD_ENDPOINTS = { overview: 'admin/dashboard' } as const;

const untracked = z.object({ tracked: z.literal(false) });
const count = z.object({ tracked: z.literal(true), value: z.number().int().min(0) });
const money = z.object({
  tracked: z.literal(true),
  valueCents: z.number().int(),
  currency: z.literal('usd'),
});

export const overviewSchema = z.object({
  generatedAt: z.iso.datetime({ offset: true }),
  now: z.object({
    activeNow: count.optional(),
    sessionsInProgress: z.union([untracked, count]).optional(),
    openTickets: count.optional(),
  }),
  kpis: z.object({
    totalUsers: count.extend({ newLast30Days: z.number().int().min(0) }).optional(),
    activeUsers: count.extend({ percentOfUsers: z.number().min(0).max(100) }).optional(),
    newRegistrations: count.extend({ previous30Days: z.number().int().min(0) }).optional(),
    activeSubscriptions: z.union([untracked, count]).optional(),
    monthlyRecurringRevenue: z.union([untracked, money]).optional(),
    studySessions: z.union([untracked, count]).optional(),
    videoMinutes: untracked.optional(),
    studyGroups: count.extend({ suspended: z.number().int().min(0) }).optional(),
    openTickets: count.extend({ overdue: z.number().int().min(0) }).optional(),
  }),
  pendingTickets: z
    .object({
      tracked: z.literal(true),
      total: z.number().int().min(0),
      items: z.array(
        z.object({
          id: z.string().min(1),
          reference: z.string().min(1),
          subject: z.string(),
          candidateName: z.string(),
          topic: z.enum(SUPPORT_TOPICS),
          priority: z.enum(SUPPORT_PRIORITIES),
          overdue: z.boolean(),
          createdAt: z.iso.datetime({ offset: true }),
        }),
      ),
    })
    .optional(),
  recentPayments: z
    .union([
      untracked,
      z.object({ tracked: z.literal(true), items: z.array(transactionRowSchema) }),
    ])
    .optional(),
  failedVideoSessions: untracked.optional(),
  activity: z
    .object({
      tracked: z.literal(true),
      items: z.array(
        z.object({
          id: z.string().min(1),
          administrator: z.object({ id: z.string().nullable(), name: z.string() }),
          description: z.string(),
          createdAt: z.iso.datetime({ offset: true }),
        }),
      ),
    })
    .optional(),
}) satisfies z.ZodType<DashboardOverview>;

export function createHttpDashboardApi(http: HttpClient): DashboardApi {
  return {
    getOverview: () =>
      http.request(DASHBOARD_ENDPOINTS.overview, { authenticated: true, schema: overviewSchema }),
  };
}
