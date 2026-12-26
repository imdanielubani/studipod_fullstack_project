import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LivePartnersCard } from '@/features/dashboard/components/live-home';
import { recommendedPartners } from '@/features/dashboard/lib/home-view';
import type { CandidateCard, PartnersApi } from '@/features/matching/api';
import { createMockPartnersApi } from '../../../support/mocks/matching/mock-partners-api';
import { messages } from '@/i18n/messages';

// Home › Recommended partners: never empty while someone shares an exam, never a partner.

const partnersApi: { current: PartnersApi } = {
  current: createMockPartnersApi({ latencyMs: 0, preview: () => 'default' }),
};

vi.mock('@/features/matching/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadPartnersApi: () => Promise.resolve(partnersApi.current),
}));

vi.mock('@/components/ui/toast', () => ({
  notify: { success: vi.fn(), info: vi.fn(), error: vi.fn(), dismiss: vi.fn() },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

function renderCard() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        <LivePartnersCard examName="Final FRCA" />
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

function card(id: string, name: string, changes: Partial<CandidateCard> = {}): CandidateCard {
  return {
    id,
    name,
    firstName: name.split(' ')[0] ?? name,
    initials: 'XX',
    photoUrl: null,
    profession: 'Medical doctor',
    city: 'Leeds',
    countryCode: 'GB',
    countryLabel: 'United Kingdom',
    gmtOffset: 0,
    localTime: '16:45',
    match: 70,
    rating: 'good',
    isOnline: false,
    lastSeenAt: null,
    presenceVisible: true,
    sessions: 0,
    joinedAt: '2026-10-01T00:00:00.000Z',
    examId: 'final-frca',
    examName: 'Final FRCA',
    matchKind: 'exact',
    theirExamId: 'final-frca',
    theirExamName: 'Final FRCA',
    categoryName: null,
    sharedExams: [],
    sharedCount: 1,
    reasons: [{ kind: 'check', text: 'Same exam: Final FRCA' }],
    relation: 'none',
    ...changes,
  };
}

beforeEach(() => {
  partnersApi.current = createMockPartnersApi({ latencyMs: 0, preview: () => 'default' });
});

describe('recommendedPartners', () => {
  it('skips partners and people waiting in Requests, filling three from further down', () => {
    const cards = [
      card('u-1', 'Hannah Lewis', { relation: 'connected' }),
      card('u-2', 'Ifeoma Nwosu'),
      card('u-3', 'Kwame Mensah', { relation: 'received' }),
      card('u-4', 'Tom Walker', { relation: 'requested' }),
      card('u-5', 'Priya Sharma', { match: 30 }),
      card('u-6', 'Amara Okafor'),
    ];

    const shown = recommendedPartners(cards, 3, () => 'Final FRCA');

    expect(shown.map((partner) => [partner.name, partner.isRequested])).toEqual([
      ['Ifeoma Nwosu', false],
      ['Tom Walker', true],
      ['Priya Sharma', false],
    ]);
  });

  it('names the exam from My exams when an older API leaves it empty', () => {
    const [shown] = recommendedPartners(
      [card('u-1', 'Ifeoma Nwosu', { examId: 'primary-frca', examName: '' })],
      3,
      () => 'Primary FRCA',
    );

    expect(shown?.examName).toBe('Primary FRCA');
  });
});

describe('Recommended partners on Home', () => {
  it('shows the development mock’s people, best first, and never a partner', async () => {
    renderCard();

    expect(await screen.findByRole('button', { name: 'Connect with Ifeoma Nwosu' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Connect with/ })).toHaveLength(3);
    expect(screen.getByRole('button', { name: 'Connect with Tom Walker' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Connect with Kwame Mensah' })).toBeTruthy();
    // Chidi Obi is already a partner in the mock.
    expect(screen.queryByText('Chidi Obi')).toBeNull();
  });

  it('fills three when the page starts with people it can’t suggest', async () => {
    const discover = vi.fn<PartnersApi['discover']>().mockResolvedValue({
      total: 5,
      facets: null,
      items: [
        card('u-1', 'Hannah Lewis', { relation: 'connected' }),
        card('u-2', 'Kwame Mensah', { relation: 'received' }),
        card('u-3', 'Ifeoma Nwosu'),
        card('u-4', 'Tom Walker'),
        card('u-5', 'Priya Sharma', { match: 30 }),
      ],
    });
    partnersApi.current = { ...partnersApi.current, discover };
    renderCard();

    expect(await screen.findByRole('button', { name: 'Connect with Priya Sharma' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Connect with/ })).toHaveLength(3);
    expect(screen.queryByText('Hannah Lewis')).toBeNull();
    expect(screen.queryByText('Kwame Mensah')).toBeNull();
    expect(discover).toHaveBeenCalledWith(
      expect.objectContaining({ examId: null, limit: 12, recommended: true }),
    );
  });

  it('shows the empty state only when nobody shares an exam', async () => {
    partnersApi.current = createMockPartnersApi({ latencyMs: 0, preview: () => 'empty' });
    renderCard();

    expect(await screen.findByText('No partner suggestions yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Connect with/ })).toBeNull();
  });
});
