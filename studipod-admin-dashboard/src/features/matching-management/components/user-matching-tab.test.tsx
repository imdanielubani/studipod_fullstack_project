import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { MatchingApi } from '../api/contract';
import { createMockMatchingApi } from '@tests/fixtures/matching-management/mock-matching-api';
import { UserMatchingTab } from './user-matching-tab';

let api: MatchingApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadMatchingApi: () => Promise.resolve(api),
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  api = createMockMatchingApi({ latencyMs: 0 });
});

describe('UserMatchingTab', () => {
  it('shows visibility, this week’s requests, partners and recent requests', async () => {
    renderWithQueries(<UserMatchingTab userId="usr_chiamaka" />);

    expect(await screen.findByText('People preparing for the same exam')).toBeTruthy();
    expect(screen.getByRole('img', { name: '3 of 5 requests used this week' })).toBeTruthy();
    const partners = screen.getByRole('region', { name: 'Partners' });
    expect(within(partners).getByRole('link', { name: 'Ngozi Okonkwo' })).toHaveAttribute(
      'href',
      '/users/usr_ngozi',
    );
    expect(screen.getByRole('region', { name: 'Recent requests' })).toBeTruthy();
  });

  it('explains when they haven’t finished onboarding', async () => {
    renderWithQueries(<UserMatchingTab userId="usr_empty" />);
    expect(
      await screen.findByText(
        'They haven’t finished onboarding, so they don’t appear in Discover yet.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('No partners yet')).toBeTruthy();
  });

  it('offers a retry when loading fails', async () => {
    api = { ...api, getUserMatching: () => Promise.reject(new Error('offline')) };
    renderWithQueries(<UserMatchingTab userId="usr_chiamaka" />);
    expect(await screen.findByText('We couldn’t load their matching details')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
