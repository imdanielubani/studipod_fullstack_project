import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@/features/examination-management/test-utils';

import type * as ApiModule from '../api';
import type { BookingsApi } from '../api/contract';
import { MOCK_CANDIDATES, createMockBookingsApi } from '../api/mock-bookings-api';
import { UserSessionsTab } from './user-sessions-tab';

let api: BookingsApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadBookingsApi: () => Promise.resolve(api),
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  api = createMockBookingsApi({ latencyMs: 0 });
  signInWith(['bookings.view']);
});

describe('UserSessionsTab', () => {
  it('shows the record, the restriction and recent sessions linking to them', async () => {
    renderWithQueries(<UserSessionsTab userId={MOCK_CANDIDATES.ben.id} />);
    expect(await screen.findByText(/Booking restricted until/)).toBeTruthy();
    expect(screen.getByText('Strikes now')).toBeTruthy();
    const links = screen.getAllByRole('link');
    expect(links.length).toBeGreaterThan(0);
    expect(links[0]).toHaveAttribute('href', expect.stringMatching(/^\/bookings\/ses_/));
  });

  it('offers a retry when it cannot load', async () => {
    vi.spyOn(api, 'getUserSessions').mockRejectedValue(new Error('offline'));
    renderWithQueries(<UserSessionsTab userId="usr_x" />);
    expect(await screen.findByText('We couldn’t load their sessions')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
