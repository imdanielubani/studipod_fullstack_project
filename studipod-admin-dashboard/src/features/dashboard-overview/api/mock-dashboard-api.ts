import { subDays, subHours, subMinutes } from 'date-fns';

import type { DashboardApi, DashboardOverview } from './contract';

/**
 * Development-only dashboard (NEXT_PUBLIC_AUTH_MOCK=true): a busy platform as a
 * Super Admin sees it. Payments, subscriptions, study sessions and video are not
 * recorded by the platform yet, so they stay untracked here too.
 */
const LATENCY_MS = 450;
const UNTRACKED = { tracked: false } as const;

export function sampleOverview(now: Date = new Date()): DashboardOverview {
  const iso = (date: Date) => date.toISOString();
  return {
    generatedAt: iso(now),
    now: {
      activeNow: { tracked: true, value: 312 },
      sessionsInProgress: UNTRACKED,
      openTickets: { tracked: true, value: 18 },
    },
    kpis: {
      totalUsers: { tracked: true, value: 12_480, newLast30Days: 1_148 },
      activeUsers: { tracked: true, value: 9_860, percentOfUsers: 79 },
      newRegistrations: { tracked: true, value: 1_148, previous30Days: 1_053 },
      activeSubscriptions: UNTRACKED,
      monthlyRecurringRevenue: UNTRACKED,
      studySessions: UNTRACKED,
      videoMinutes: UNTRACKED,
      studyGroups: { tracked: true, value: 7, suspended: 1 },
      openTickets: { tracked: true, value: 18, overdue: 3 },
    },
    pendingTickets: {
      tracked: true,
      total: 7,
      items: [
        {
          id: '01937a1e-0000-7000-8000-000000008819',
          reference: 'TCK-8819',
          subject: 'Partner was unprofessional',
          candidateName: 'Omar Haddad',
          topic: 'partners',
          priority: 'high',
          overdue: true,
          createdAt: iso(subDays(now, 2)),
        },
        {
          id: '01937a1e-0000-7000-8000-000000008836',
          reference: 'TCK-8836',
          subject: 'Charged twice for Premium',
          candidateName: 'Ama Owusu',
          topic: 'billing',
          priority: 'normal',
          overdue: false,
          createdAt: iso(subHours(now, 5)),
        },
        {
          id: '01937a1e-0000-7000-8000-000000008840',
          reference: 'TCK-8840',
          subject: 'Can’t change my exam date',
          candidateName: 'Lucas Pereira',
          topic: 'exams',
          priority: 'low',
          overdue: false,
          createdAt: iso(subHours(now, 3)),
        },
      ],
    },
    recentPayments: UNTRACKED,
    failedVideoSessions: UNTRACKED,
    activity: {
      tracked: true,
      items: [
        {
          id: 'act_1',
          administrator: { id: 'adm_2', name: 'Kemi Adeyemi' },
          description: 'Added exam MRCEM Primary',
          createdAt: iso(subMinutes(now, 14)),
        },
        {
          id: 'act_2',
          administrator: { id: 'adm_3', name: 'Tomás Ruiz' },
          description: 'Signed in from Lisbon, PT',
          createdAt: iso(subMinutes(now, 42)),
        },
        {
          id: 'act_3',
          administrator: { id: 'adm_1', name: 'Daniel Ubani' },
          description: 'Imported exams-us.csv',
          createdAt: iso(subHours(now, 2)),
        },
        {
          id: 'act_4',
          administrator: { id: 'adm_4', name: 'Priya Nair' },
          description: 'Changed their password',
          createdAt: iso(subHours(now, 4)),
        },
      ],
    },
  };
}

export function createMockDashboardApi(): DashboardApi {
  return {
    getOverview: () =>
      new Promise((resolve) => setTimeout(() => resolve(sampleOverview()), LATENCY_MS)),
  };
}
