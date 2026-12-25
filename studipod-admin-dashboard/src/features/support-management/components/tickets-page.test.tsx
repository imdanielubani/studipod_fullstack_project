import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { signInWith } from '@tests/support/examination-management/test-utils';

import type * as SupportApiModule from '../api';
import type { SupportApi } from '../api/contract';
import { createMockSupportApi } from '@tests/fixtures/support-management/mock-support-api';
import { AgentsPage } from './agents/agents-page';
import { TicketsPage } from './list/tickets-page';
import { polyfillDialog, renderPage } from '@tests/support/support-management/test-utils';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/support',
}));

let api: SupportApi;
vi.mock('../api/index', async (importOriginal) => ({
  ...(await importOriginal<typeof SupportApiModule>()),
  loadSupportApi: () => Promise.resolve(api),
}));

beforeEach(() => {
  api = createMockSupportApi({ latencyMs: 0 });
  push.mockReset();
  signInWith(['tickets.view', 'tickets.reply', 'tickets.assign']);
  polyfillDialog();
});

describe('TicketsPage', () => {
  it('lists tickets with status counts, candidates, priority and waiting time', async () => {
    renderPage(<TicketsPage />);
    const table = await screen.findByRole('table', { name: 'Support tickets' });
    expect(
      within(table).getByRole('link', { name: 'Video froze in my mock exam session' }),
    ).toHaveAttribute('href', expect.stringMatching(/^\/support\//));
    expect(within(table).getAllByText('Chiamaka Eze').length).toBeGreaterThan(0);
    expect(within(table).getAllByText(/^Overdue · /).length).toBe(3);
    expect(screen.getByRole('tab', { name: 'All · 12' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Open · 7' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Pending on candidate · 2' })).toBeInTheDocument();
    expect(screen.getByText('Showing 12 of 12 tickets')).toBeInTheDocument();
  });

  it('filters by status tab and explains an empty search', async () => {
    renderPage(<TicketsPage />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Closed · 1' }));
    expect(await screen.findByText('Showing 1 of 1 ticket')).toBeInTheDocument();
    expect(screen.getAllByText('Feature idea: flashcards').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('tab', { name: 'All · 12' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tickets' }), {
      target: { value: 'nobody here' },
    });
    expect(await screen.findByText('No tickets match “nobody here”')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(await screen.findByText('Showing 12 of 12 tickets')).toBeInTheDocument();
  });

  it('searches by TCK number', async () => {
    renderPage(<TicketsPage />);
    await screen.findByText('Showing 12 of 12 tickets');
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search tickets' }), {
      target: { value: 'TCK-1045' },
    });
    expect(await screen.findByText('Showing 1 of 1 ticket')).toBeInTheDocument();
    expect(screen.getAllByText('Cannot change my exam date').length).toBeGreaterThan(0);
  });

  it('filters by priority and assignee from the filters dialog', async () => {
    renderPage(<TicketsPage />);
    await screen.findByText('Showing 12 of 12 tickets');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = await screen.findByRole('dialog', { name: 'Filter tickets' });
    fireEvent.change(within(dialog).getByLabelText('Priority'), { target: { value: 'urgent' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show tickets' }));
    expect(await screen.findByText('Showing 2 of 2 tickets · Urgent')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters · 1' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Filters · 1' }));
    const again = await screen.findByRole('dialog', { name: 'Filter tickets' });
    fireEvent.change(within(again).getByLabelText('Assignee'), { target: { value: 'me' } });
    fireEvent.click(within(again).getByRole('button', { name: 'Show tickets' }));
    expect(await screen.findByText('No tickets match these filters')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('Showing 12 of 12 tickets')).toBeInTheDocument();
  });

  it('rejects a backwards date range', async () => {
    renderPage(<TicketsPage />);
    await screen.findByText('Showing 12 of 12 tickets');
    fireEvent.click(screen.getByRole('button', { name: 'Filters' }));
    const dialog = await screen.findByRole('dialog', { name: 'Filter tickets' });
    fireEvent.change(within(dialog).getByLabelText('Created from'), {
      target: { value: '2026-12-10' },
    });
    fireEvent.change(within(dialog).getByLabelText('Created to'), {
      target: { value: '2026-12-01' },
    });
    expect(
      within(dialog).getByText('The end date must be on or after the start date.'),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Show tickets' })).toBeDisabled();
  });

  it('pages through the tickets', async () => {
    api = createMockSupportApi({ latencyMs: 0, pageSize: 5 });
    renderPage(<TicketsPage />);
    expect(await screen.findByText('Showing 1–5 of 12 tickets')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    expect(await screen.findByText('Showing 6–10 of 12 tickets')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Showing 11–12 of 12 tickets')).toBeInTheDocument();
  });

  it('opens a ticket from its row', async () => {
    renderPage(<TicketsPage />);
    const table = await screen.findByRole('table', { name: 'Support tickets' });
    fireEvent.click(within(table).getAllByText('Chiamaka Eze')[0]!);
    await waitFor(() => expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/support\//)));
  });

  it('asks for tickets.view', () => {
    signInWith(['dashboard.view']);
    renderPage(<TicketsPage />);
    expect(screen.getByText('You don’t have access to this page')).toBeInTheDocument();
    expect(screen.getByText(/tickets\.view permission/)).toBeInTheDocument();
  });
});

describe('AgentsPage', () => {
  it('lists agents with their load against capacity and the unassigned count', async () => {
    renderPage(<AgentsPage />);
    const table = await screen.findByRole('table', { name: 'Support agents' });
    expect(within(table).getByText('Kemi Adeyemi')).toBeInTheDocument();
    expect(within(table).getByText('You')).toBeInTheDocument();
    expect(within(table).getAllByText(/ of 8$/).length).toBe(3);
    expect(screen.getByText('4 tickets unassigned')).toBeInTheDocument();
    expect(screen.getByText('Showing 3 agents')).toBeInTheDocument();
  });

  it('links to the administration pages for admins.view holders', async () => {
    signInWith(['tickets.view', 'tickets.assign', 'admins.view']);
    renderPage(<AgentsPage />);
    expect(await screen.findByRole('link', { name: 'Admin users' })).toHaveAttribute(
      'href',
      '/administrators',
    );
    expect(screen.getByRole('link', { name: 'Roles and permissions' })).toHaveAttribute(
      'href',
      '/roles-permissions',
    );
  });

  it('needs tickets.assign', () => {
    signInWith(['tickets.view']);
    renderPage(<AgentsPage />);
    expect(screen.getByText(/tickets\.assign permission/)).toBeInTheDocument();
  });
});
