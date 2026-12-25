import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useSessionStore } from '@/features/authentication/session/session-store';
import { ApiError } from '@/services/http/api-error';

import type { DashboardOverview } from '../api/contract';
import { sampleOverview } from '@tests/fixtures/dashboard-overview/sample-overview';
import { DashboardOverviewPage } from './dashboard-overview-page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

const getOverview = vi.fn<() => Promise<DashboardOverview>>();
vi.mock('../api/index', () => ({
  loadDashboardApi: () => Promise.resolve({ getOverview }),
}));

function signInAs(permissions: string[]) {
  useSessionStore.getState().setSession({
    accessToken: 'token',
    accessTokenExpiresAt: new Date(Date.now() + 600_000).toISOString(),
    administrator: {
      id: 'adm_1',
      email: 'daniel.ubani@studipod.com',
      firstName: 'Daniel',
      lastName: 'Ubani',
      roles: ['finance-manager'],
      permissions,
    },
    currentSignIn: null,
  });
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <DashboardOverviewPage />
    </QueryClientProvider>,
  );
}

const ALL = ['dashboard.view', 'users.view', 'tickets.view', 'billing.view', 'bookings.view'];

beforeEach(() => {
  getOverview.mockReset();
});

describe('DashboardOverviewPage', () => {
  it('explains when the role has no dashboard.view', () => {
    signInAs(['users.view']);
    renderPage();
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
    expect(getOverview).not.toHaveBeenCalled();
  });

  it('shows real numbers, untracked figures and pending tickets', async () => {
    signInAs([...ALL, 'video.view', 'audit.view']);
    getOverview.mockResolvedValue(sampleOverview());
    renderPage();

    expect(screen.getByText('Loading')).toBeInTheDocument();
    expect(await screen.findByText('12,480')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening), Daniel$/ }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Live · updated/)).toBeInTheDocument();
    expect(screen.getByText('1,148 new in 30 days')).toBeInTheDocument();
    expect(screen.getByText('Last 30 days, 9% more')).toBeInTheDocument();
    expect(screen.getByText('3 are overdue')).toBeInTheDocument();
    expect(screen.getAllByText('Not tracked yet').length).toBeGreaterThanOrEqual(4);

    const tickets = screen.getByRole('region', { name: 'Pending tickets' });
    expect(within(tickets).getByText('TCK-8819, partner was unprofessional')).toBeInTheDocument();
    expect(within(tickets).getByText('High')).toBeInTheDocument();
    expect(within(tickets).getByRole('link', { name: 'See all 7' })).toHaveAttribute(
      'href',
      '/support',
    );
    const activity = screen.getByRole('region', { name: 'Activity log' });
    expect(within(activity).getByText('Kemi Adeyemi')).toBeInTheDocument();
  });

  it('hides what the role can’t open', async () => {
    signInAs(['dashboard.view', 'tickets.view']);
    const full = sampleOverview();
    getOverview.mockResolvedValue({
      generatedAt: full.generatedAt,
      now: { openTickets: full.now.openTickets },
      kpis: { openTickets: full.kpis.openTickets },
      pendingTickets: full.pendingTickets,
    });
    renderPage();
    expect(await screen.findByText('3 are overdue')).toBeInTheDocument();
    expect(screen.queryByText('Total users')).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Activity log' })).not.toBeInTheDocument();
    expect(screen.queryByText('Not tracked yet')).not.toBeInTheDocument();
  });

  it('says so on a new platform', async () => {
    signInAs(ALL);
    getOverview.mockResolvedValue({
      generatedAt: new Date().toISOString(),
      now: { activeNow: { tracked: true, value: 0 }, openTickets: { tracked: true, value: 0 } },
      kpis: {
        totalUsers: { tracked: true, value: 0, newLast30Days: 0 },
        openTickets: { tracked: true, value: 0, overdue: 0 },
      },
      pendingTickets: { tracked: true, total: 0, items: [] },
    });
    renderPage();
    expect(await screen.findByText('Nothing to show yet')).toBeInTheDocument();
    expect(screen.getByText('No data yet')).toBeInTheDocument();
    expect(screen.getAllByText('Nothing yet')).toHaveLength(2);
  });

  it('shows the reference when loading fails and tries again', async () => {
    signInAs(ALL);
    getOverview.mockRejectedValueOnce(
      new ApiError({ status: 500, code: 'INTERNAL', message: 'boom', requestId: 'err_o20b8' }),
    );
    renderPage();
    expect(await screen.findByText('We couldn’t load the dashboard')).toBeInTheDocument();
    expect(screen.getByText(/quote reference err_o20b8/)).toBeInTheDocument();

    getOverview.mockResolvedValue(sampleOverview());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByText('12,480')).toBeInTheDocument());
  });
});
