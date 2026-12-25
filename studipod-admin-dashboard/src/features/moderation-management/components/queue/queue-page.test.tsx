import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueries, signInWith } from '@tests/support/examination-management/test-utils';

import type * as ApiModule from '../../api';
import type { ModerationApi } from '../../api/contract';
import { createMockModerationApi } from '@tests/fixtures/moderation-management/mock-moderation-api';
import { QueuePage } from './queue-page';

let api: ModerationApi;
vi.mock('../../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiModule>()),
  loadModerationApi: () => Promise.resolve(api),
}));

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/moderation',
  useSearchParams: () => new URLSearchParams(),
}));

vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  push.mockReset();
  api = createMockModerationApi({ latencyMs: 0 });
  signInWith(['moderation.view', 'moderation.manage']);
});

describe('QueuePage', () => {
  it('lists open reports, most serious first, with the overdue badge', async () => {
    renderWithQueries(<QueuePage />);
    const table = await screen.findByRole('table', { name: 'Open reports' });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(within(rows[0]!).getByText('RPT-2047')).toBeTruthy();
    expect(within(rows[0]!).getByText('Overdue')).toBeTruthy();
    expect(within(rows[0]!).getByText('Super Admins')).toBeTruthy();
    expect(screen.getByText('1 overdue')).toBeTruthy();
    expect(screen.getByText(/Showing 10 of 10 open reports/)).toBeTruthy();

    fireEvent.click(within(rows[0]!).getByText('Overdue'));
    expect(push).toHaveBeenCalledWith('/moderation/case_rpt-2047');
  });

  it('filters by tab and search, and offers to clear a search that matches nothing', async () => {
    renderWithQueries(<QueuePage />);
    await screen.findByRole('table', { name: 'Open reports' });
    fireEvent.click(screen.getByRole('tab', { name: /^Users/ }));
    await waitFor(() => expect(screen.queryAllByText('RPT-2059')).toHaveLength(0));

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search reports' }), {
      target: { value: 'nobody at all' },
    });
    expect(await screen.findByText('No open reports match “nobody at all”')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await screen.findAllByText('RPT-2055')).not.toHaveLength(0);
  });

  it('shows block alerts with how many people blocked, and flags repeated blocks', async () => {
    renderWithQueries(<QueuePage />);
    const table = await screen.findByRole('table', { name: 'Open reports' });
    const repeated = within(table).getByText('RPT-2061').closest('tr')!;
    expect(within(repeated).getByText('Blocked by 3 people')).toBeTruthy();
    expect(within(repeated).getByText('Repeated blocks')).toBeTruthy();
    expect(within(repeated).getByText('High')).toBeTruthy();
    const single = within(table).getByText('RPT-2062').closest('tr')!;
    expect(within(single).getByText('Blocked by 1 person')).toBeTruthy();
    expect(within(single).queryByText('Repeated blocks')).toBeNull();
    const withReport = within(table).getByText('RPT-2060').closest('tr')!;
    expect(within(withReport).getByText('Offensive or rude · 1 block')).toBeTruthy();
  });

  it('explains the page needs moderation.view', () => {
    signInWith(['users.view']);
    renderWithQueries(<QueuePage />);
    expect(screen.getByText(/moderation.view permission/)).toBeTruthy();
  });
});
