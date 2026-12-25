import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { MatchingApi } from '../../api/contract';
import { createMockMatchingApi } from '@tests/fixtures/matching-management/mock-matching-api';
import { MatchingActivityPage } from './activity-page';

const replace = vi.fn();
let search = '';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/matching/activity',
  useSearchParams: () => new URLSearchParams(search),
}));

let api: MatchingApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadMatchingApi: () => Promise.resolve(api),
}));

const download = vi.hoisted(() => vi.fn());
vi.mock('@/features/examination-management/lib/csv', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  downloadCsv: download,
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  search = '';
  replace.mockReset();
  download.mockReset();
  api = createMockMatchingApi({ latencyMs: 0 });
  signInWith(['matching.view']);
});

describe('MatchingActivityPage', () => {
  it('shows the headline numbers, charts and supply for 30 days', async () => {
    renderWithQueries(<MatchingActivityPage />);

    expect(await screen.findByText('Requests sent')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Last 30 days' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.getByRole('region', { name: 'Requests each day' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'From Discover to a partner' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Accepted by match rating' })).toBeTruthy();
    const supply = screen.getByRole('region', { name: 'Candidates per exam' });
    expect(within(supply).getByText('NMC OSCE')).toBeTruthy();
    expect(within(supply).getByText('61% unmatched')).toBeTruthy();
  });

  it('keeps the period in the address', async () => {
    renderWithQueries(<MatchingActivityPage />);
    await screen.findByText('Requests sent');
    fireEvent.click(screen.getByRole('tab', { name: 'Last 7 days' }));
    expect(replace).toHaveBeenCalledWith('/matching/activity?period=7d', { scroll: false });
  });

  it('shows today by hour', async () => {
    search = 'period=today';
    renderWithQueries(<MatchingActivityPage />);
    expect(await screen.findByRole('region', { name: 'Requests each hour' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Today' })).toHaveAttribute('aria-selected', 'true');
  });

  it('asks for dates on Custom range, checks them and puts them in the address', async () => {
    search = 'period=custom';
    renderWithQueries(<MatchingActivityPage />);
    expect(screen.getByText('Choose a date range')).toBeTruthy();
    const form = screen.getByRole('form', { name: 'Custom date range' });

    fireEvent.change(within(form).getByLabelText('From'), { target: { value: '2026-11-20' } });
    fireEvent.change(within(form).getByLabelText('To'), { target: { value: '2026-11-10' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Apply' }));
    expect(
      await within(form).findByText('The start date must be on or before the end date.'),
    ).toBeTruthy();
    expect(replace).not.toHaveBeenCalled();

    fireEvent.change(within(form).getByLabelText('To'), { target: { value: '2026-11-30' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Apply' }));
    expect(replace).toHaveBeenCalledWith(
      '/matching/activity?period=custom&from=2026-11-20&to=2026-11-30',
      { scroll: false },
    );
  });

  it('loads an applied custom range', async () => {
    search = 'period=custom&from=2026-11-01&to=2026-11-30';
    renderWithQueries(<MatchingActivityPage />);
    expect(await screen.findByText('Requests sent')).toBeTruthy();
    expect(screen.getByText(/Showing 1 Nov 2026 to 30 Nov 2026/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Applied' })).toBeDisabled();
  });

  it('filters the requests log and exports it as CSV', async () => {
    renderWithQueries(<MatchingActivityPage />);
    const log = await screen.findByRole('region', { name: 'Requests log' });
    expect(await within(log).findByText(/Showing 1 to 10 of 46 requests/)).toBeTruthy();

    fireEvent.change(within(log).getByRole('searchbox', { name: 'Search requests' }), {
      target: { value: 'Sarah Okafor' },
    });
    await waitFor(() =>
      expect(within(log).getByText(/Showing 1 to \d+ of \d+ requests/).textContent).not.toContain(
        'of 46',
      ),
    );

    fireEvent.click(within(log).getByRole('button', { name: 'Export CSV' }));
    await waitFor(() => expect(download).toHaveBeenCalled());
    const [name, csv] = download.mock.calls[0] as [string, string];
    expect(name).toMatch(/^matching-requests-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(
      csv
        .split('\r\n')
        .slice(1)
        .every((line) => line.includes('Sarah Okafor')),
    ).toBe(true);
    expect(
      within(log).getByText('Notes sent with requests are private and never shown here.'),
    ).toBeTruthy();
  });

  it('asks for access without matching.view', () => {
    signInWith([]);
    renderWithQueries(<MatchingActivityPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeTruthy();
  });
});
