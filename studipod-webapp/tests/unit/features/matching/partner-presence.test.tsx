import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CandidateCard as CandidateCardData } from '@/features/matching/api';
import { createHttpPartnersApi } from '@/features/matching/api/http-partners-api';
import { CandidateCard } from '@/features/matching/components/discover/candidate-card';
import { partnerPresence } from '@/features/matching/lib/partner-presence';
import { sharedExamsLine } from '@/features/matching/lib/shared-exams';
import { messages } from '@/i18n/messages';

import { sampleCard, SAMPLE_CANDIDATES } from './fixtures/partner-people';

const NOW = new Date('2026-12-16T15:00:00');
const TWO_HOURS_AGO = new Date(NOW.getTime() - 2 * 3_600_000).toISOString();

function wrap(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
      {ui}
    </NextIntlClientProvider>,
  );
}

const cardProps = {
  examName: null,
  isConnectDisabled: false,
  onOpenProfile: () => undefined,
  onConnect: () => undefined,
  onRespond: () => undefined,
};

const base: CandidateCardData = { ...sampleCard(SAMPLE_CANDIDATES[0]!), name: 'Ifeoma Nwosu' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe('partnerPresence', () => {
  it('reads online, last seen, plain offline and hidden', () => {
    expect(partnerPresence({ isOnline: true, lastSeenAt: null, presenceVisible: true })).toEqual({
      state: 'online',
    });
    expect(
      partnerPresence({ isOnline: false, lastSeenAt: TWO_HOURS_AGO, presenceVisible: true }),
    ).toEqual({ state: 'offline', lastSeenMs: Date.parse(TWO_HOURS_AGO) });
    expect(partnerPresence({ isOnline: false, lastSeenAt: null, presenceVisible: true })).toEqual({
      state: 'offline',
      lastSeenMs: null,
    });
    // Hidden by them or by you: nothing, not even "Offline".
    expect(partnerPresence({ isOnline: false, lastSeenAt: null, presenceVisible: false })).toBe(
      null,
    );
  });
});

describe('a Discover card shows offline people too', () => {
  it('says Online with a filled dot', () => {
    wrap(
      <CandidateCard
        candidate={{ ...base, isOnline: true, presenceVisible: true }}
        {...cardProps}
      />,
    );
    expect(screen.getByText('Ifeoma Nwosu is online')).toBeTruthy();
    expect(document.querySelector('[data-presence="online"]')).toBeTruthy();
  });

  it('says when they were last seen, with a hollow dot and a screen reader sentence', () => {
    wrap(
      <CandidateCard
        candidate={{ ...base, isOnline: false, lastSeenAt: TWO_HOURS_AGO, presenceVisible: true }}
        {...cardProps}
      />,
    );
    expect(screen.getByText('Last seen today at 1:00 PM')).toBeTruthy();
    expect(screen.getByText('Ifeoma Nwosu is offline, last seen today at 1:00 PM')).toBeTruthy();
    expect(document.querySelector('[data-presence="offline"]')).toBeTruthy();
  });

  it('says Offline when the time is not known', () => {
    wrap(
      <CandidateCard
        candidate={{ ...base, isOnline: false, lastSeenAt: null, presenceVisible: true }}
        {...cardProps}
      />,
    );
    expect(screen.getByText('Offline')).toBeTruthy();
  });

  it('shows nothing about someone whose status is hidden', () => {
    wrap(
      <CandidateCard
        candidate={{ ...base, isOnline: false, lastSeenAt: null, presenceVisible: false }}
        {...cardProps}
      />,
    );
    expect(screen.queryByText('Offline')).toBeNull();
    expect(document.querySelector('[data-presence]')).toBeNull();
  });
});

describe('shared exams', () => {
  it('names two at most, then how many more', () => {
    expect(sharedExamsLine([])).toBeNull();
    expect(sharedExamsLine(['Final FRCA'])).toEqual({
      key: 'sharedOne',
      values: { first: 'Final FRCA' },
    });
    expect(sharedExamsLine(['Final FRCA', 'Primary FRCA'])?.key).toBe('sharedTwo');
    expect(sharedExamsLine(['A', 'B', 'C', 'D'])).toEqual({
      key: 'sharedMore',
      values: { first: 'A', second: 'B', count: 2 },
    });
  });

  it('reads shared exams and presence from the API, defaulting both for an older API', async () => {
    const card = {
      id: 'p1',
      name: 'Ifeoma Nwosu',
      firstName: 'Ifeoma',
      initials: 'IN',
      photoUrl: null,
      profession: 'Medical doctor',
      city: 'Leeds',
      gmtOffset: 0,
      match: 90,
      countryCode: 'GB',
      countryLabel: 'United Kingdom',
      localTime: '16:45',
      rating: 'excellent',
      isOnline: false,
      sessions: 0,
      joinedAt: '2026-03-01T00:00:00.000Z',
      examId: 'final-frca',
      examName: 'Final FRCA',
      reasons: [],
      relation: 'none',
    };
    const current = {
      ...card,
      id: 'p2',
      lastSeenAt: TWO_HOURS_AGO,
      presenceVisible: true,
      sharedExams: [{ id: 'final-frca', name: 'Final FRCA', primary: true }],
      sharedCount: 1,
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve(
          new Response(JSON.stringify({ data: { total: 2, items: [card, current] } }), {
            status: 200,
          }),
        ),
      ),
    );
    const page = await createHttpPartnersApi('http://api.test/api/v1').discover({
      examId: null,
      matchSchedule: false,
      timezone: 'any',
      language: null,
      country: null,
      q: '',
      sort: 'best',
      offset: 0,
      limit: 6,
    });
    vi.unstubAllGlobals();
    expect(page.items[0]).toMatchObject({
      lastSeenAt: null,
      presenceVisible: false,
      sharedExams: [],
      sharedCount: 0,
    });
    expect(page.items[1]).toMatchObject({
      lastSeenAt: TWO_HOURS_AGO,
      presenceVisible: true,
      sharedCount: 1,
    });
  });
});
