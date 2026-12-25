import { describe, expect, it } from 'vitest';

import { sampleOverview } from '@tests/fixtures/dashboard-overview/sample-overview';
import { overviewSchema } from '../api/http-dashboard-api';
import {
  age,
  initialsOf,
  isHiddenForRole,
  kpiCards,
  nowStats,
  ticketTitle,
  updatedAgo,
} from './present';

const NOW = new Date('2026-12-05T10:00:00Z');

describe('dashboard presentation', () => {
  it('matches the backend schema with the sample data', () => {
    expect(overviewSchema.safeParse(sampleOverview(NOW)).success).toBe(true);
  });

  it('builds the KPI cards in the design order', () => {
    const cards = kpiCards(sampleOverview(NOW));
    expect(cards.map((card) => card.label)).toEqual([
      'Total users',
      'Active users',
      'New registrations',
      'Active subscriptions',
      'Monthly recurring revenue',
      'Study sessions',
      'Video minutes',
      'Study groups',
      'Open tickets',
    ]);
    expect(cards[3]).toMatchObject({ value: 'Not yet', detail: 'Not tracked yet' });
  });

  it('shows study groups with how many are suspended', () => {
    const card = (value: number, suspended: number) =>
      kpiCards({
        generatedAt: NOW.toISOString(),
        now: {},
        kpis: { studyGroups: { tracked: true, value, suspended } },
      })[0];
    expect(card(7, 1)).toMatchObject({ label: 'Study groups', value: '7', detail: '1 suspended' });
    expect(card(12, 0)).toMatchObject({ detail: 'None suspended' });
    expect(card(0, 0)).toMatchObject({ value: '0', detail: 'Nothing yet' });
    expect(
      overviewSchema.safeParse({
        generatedAt: NOW.toISOString(),
        now: {},
        kpis: { studyGroups: { tracked: true, value: 3, suspended: 1 } },
      }).success,
    ).toBe(true);
  });

  it('describes registrations against the previous 30 days', () => {
    const detail = (value: number, previous30Days: number) =>
      kpiCards({
        generatedAt: NOW.toISOString(),
        now: {},
        kpis: { newRegistrations: { tracked: true, value, previous30Days } },
      })[0]?.detail;
    expect(detail(90, 100)).toBe('Last 30 days, 10% fewer');
    expect(detail(5, 0)).toBe('Last 30 days');
    expect(detail(5, 5)).toBe('Last 30 days, same as before');
    expect(detail(0, 4)).toBe('Nothing yet');
  });

  it('shows recorded session counts once bookings are tracked', () => {
    const overview = {
      generatedAt: NOW.toISOString(),
      now: { sessionsInProgress: { tracked: true as const, value: 3 } },
      kpis: { studySessions: { tracked: true as const, value: 1240 } },
    };
    expect(overviewSchema.safeParse(overview).success).toBe(true);
    expect(kpiCards(overview)[0]).toMatchObject({
      label: 'Study sessions',
      value: '1,240',
      detail: 'Held in the last 30 days',
    });
    expect(nowStats(overview)).toEqual([{ label: 'Sessions in progress', value: '3' }]);
  });

  it('shows subscriptions, revenue in US dollars and recent payments once Billing tracks them', () => {
    const overview = {
      generatedAt: NOW.toISOString(),
      now: {},
      kpis: {
        activeSubscriptions: { tracked: true as const, value: 42 },
        monthlyRecurringRevenue: {
          tracked: true as const,
          valueCents: 41958,
          currency: 'usd' as const,
        },
      },
      recentPayments: {
        tracked: true as const,
        items: [
          {
            id: 'pay_1',
            type: 'payment' as const,
            paymentId: 'pay_1',
            user: { id: 'u1', fullName: 'Amara Okafor', email: 'a@example.com', photoUrl: null },
            amountCents: 999,
            currency: 'usd' as const,
            status: 'succeeded',
            description: 'Plus, monthly',
            occurredAt: NOW.toISOString(),
          },
        ],
      },
    };
    expect(overviewSchema.safeParse(overview).success).toBe(true);
    expect(kpiCards(overview)).toEqual([
      expect.objectContaining({ label: 'Active subscriptions', value: '42' }),
      expect.objectContaining({ label: 'Monthly recurring revenue', value: '$419.58' }),
    ]);
  });

  it('reads one overdue ticket in the singular', () => {
    const [card] = kpiCards({
      generatedAt: NOW.toISOString(),
      now: {},
      kpis: { openTickets: { tracked: true, value: 4, overdue: 1 } },
    });
    expect(card?.detail).toBe('1 is overdue');
  });

  it('shows the now strip with an untracked dash', () => {
    expect(nowStats(sampleOverview(NOW))).toEqual([
      { label: 'Active now', value: '312' },
      { label: 'Sessions in progress', value: 'Not yet' },
      { label: 'Open tickets', value: '18' },
    ]);
  });

  it('knows when nothing is open to the role', () => {
    expect(isHiddenForRole({ generatedAt: NOW.toISOString(), now: {}, kpis: {} })).toBe(true);
    expect(isHiddenForRole(sampleOverview(NOW))).toBe(false);
  });

  it('formats titles, ages and initials', () => {
    expect(ticketTitle('TCK-1', 'Partner was rude')).toBe('TCK-1, partner was rude');
    expect(ticketTitle('TCK-2', 'MRCEM date wrong')).toBe('TCK-2, MRCEM date wrong');
    expect(age('2026-12-03T10:00:00Z', NOW)).toBe('2 days ago');
    expect(age('2026-12-05T09:59:30Z', NOW)).toBe('just now');
    expect(updatedAgo(NOW.getTime() - 3 * 60_000, NOW)).toBe('updated 3 min ago');
    expect(initialsOf('Kemi Adeyemi')).toBe('KA');
    expect(initialsOf('  ')).toBe('?');
  });
});
