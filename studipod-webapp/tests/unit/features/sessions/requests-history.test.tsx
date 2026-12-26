import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  filterHistory,
  historyCounts,
  pageCount,
} from '@/features/sessions/components/history/history-filter';
import { HistoryView } from '@/features/sessions/components/history/history-view';
import { RequestsView } from '@/features/sessions/components/requests/requests-view';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { messages } from '@/i18n/messages';
import { seedSampleSessions } from '../../../support/fixtures/sessions';

const notifySuccess = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: { success: (content: unknown) => notifySuccess(content), dismiss: vi.fn() },
}));

function renderWith(ui: ReactElement) {
  // The app always has a query client; here it never fetches (the store is seeded).
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, enabled: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const lastToast = () =>
  notifySuccess.mock.calls.at(-1)?.[0] as { title: string; description: string };

/** Opens a row's ⋯ menu (tablet and desktop) and picks an action. */
function chooseAction(menuLabel: string, action: string) {
  fireEvent.click(screen.getByRole('button', { name: menuLabel }));
  fireEvent.click(screen.getByRole('menuitem', { name: action }));
}

afterEach(() => {
  vi.useRealTimers();
});

const SAMPLE_NOW = new Date(2026, 10, 26, 16, 45);

beforeEach(() => {
  // The sample is written for Thursday 26 November at 16:45; Sessions follows the device clock.
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] });
  vi.setSystemTime(SAMPLE_NOW);
  useSessionsStore.getState().reset();
  seedSampleSessions();
  notifySuccess.mockClear();
});

describe('Requests', () => {
  it('lists requests waiting for an answer and the ones you sent, with full names', () => {
    renderWith(<RequestsView />);
    expect(screen.getByRole('heading', { name: 'Waiting for your answer' })).toBeTruthy();
    expect(screen.getByText('Maya Thompson · Physiology')).toBeTruthy();
    expect(screen.getByText('Fits your Monday 6:00 PM–10:00 PM')).toBeTruthy();
    expect(screen.getAllByText('Sent Wed 25 Nov · expires Wed 2 Dec')).toHaveLength(2);
    expect(screen.getByText('Rahul Patel · Physics & clinical measurement')).toBeTruthy();
    expect(screen.getAllByText('Waiting for Rahul').length).toBeGreaterThan(0);
    expect(
      screen.getByText(
        'Requests expire after 7 days. Accepting adds the session to both calendars.',
      ),
    ).toBeTruthy();
  });

  it('accepting moves the request into Upcoming and confirms with a toast', async () => {
    renderWith(<RequestsView />);
    chooseAction('Actions for request from Maya Thompson', 'Accept');
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Accept Maya Thompson’s request?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Accept' }));

    await waitFor(() => expect(screen.queryByText('Maya Thompson · Physiology')).toBeNull());
    const state = useSessionsStore.getState();
    expect(state.requests.map((entry) => entry.id)).toEqual(['joseph-clinical-anaesthesia']);
    expect(state.upcoming.some((entry) => entry.id === 'session-maya-physiology')).toBe(true);
    expect(lastToast()).toMatchObject({
      title: 'Session confirmed',
      description: 'Physiology with Maya Thompson · Sun 29 Nov, 2:00 PM. Added to your calendar.',
    });
  });

  it('declining removes the request, adds it to History and tells you', async () => {
    renderWith(<RequestsView />);
    chooseAction('Actions for request from Joseph Adeyemi', 'Decline');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Decline' }));

    await waitFor(() =>
      expect(screen.queryByText('Joseph Adeyemi · Clinical anaesthesia')).toBeNull(),
    );
    expect(useSessionsStore.getState().history[0]).toMatchObject({
      outcome: 'declined',
      by: 'you',
    });
    expect(lastToast()).toMatchObject({
      title: 'Request declined',
      description: 'Joseph Adeyemi has been told.',
    });
  });

  it('keeping a request leaves it where it was', async () => {
    renderWith(<RequestsView />);
    chooseAction('Actions for request from Joseph Adeyemi', 'Decline');
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Keep request' }));
    expect(useSessionsStore.getState().requests).toHaveLength(2);
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('suggesting another time shows the suggestion on the request', async () => {
    renderWith(<RequestsView />);
    chooseAction('Actions for request from Maya Thompson', 'Suggest another time');
    const dialog = await screen.findByRole('dialog');
    const times = within(dialog).getByRole('radiogroup', { name: 'Times you’re both free' });
    expect(within(times).getByRole('radio', { name: 'Thu 3 Dec · 7:00 PM' })).toHaveProperty(
      'ariaChecked',
      'true',
    );
    fireEvent.click(within(times).getByRole('radio', { name: 'Sat 5 Dec · 10:00 AM' }));
    const message = within(dialog).getByRole('textbox', { name: 'Message' }) as HTMLTextAreaElement;
    expect(message.value).not.toContain('—');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Send suggestion' }));

    expect(
      await screen.findByText('You suggested Sat 5 Dec, 10:00 AM · waiting for Maya'),
    ).toBeTruthy();
    expect(lastToast()).toMatchObject({
      title: 'New time suggested',
      description: 'Maya Thompson can pick Sat 5 Dec, 10:00 AM or keep the original time.',
    });
  });

  it('withdrawing removes the request you sent', async () => {
    renderWith(<RequestsView />);
    chooseAction('Actions for your request to Rahul Patel', 'Withdraw request');
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Withdraw your request to Rahul Patel?')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Withdraw' }));

    await waitFor(() =>
      expect(screen.queryByText('Rahul Patel · Physics & clinical measurement')).toBeNull(),
    );
    expect(
      useSessionsStore
        .getState()
        .upcoming.some((entry) => entry.id === 'physics-clinical-measurement'),
    ).toBe(false);
    expect(lastToast()).toMatchObject({
      title: 'Request withdrawn',
      description: 'Rahul Patel has been told.',
    });
  });

  it('shows an empty state once there are no requests at all', () => {
    useSessionsStore.setState({ requests: [], upcoming: [] });
    renderWith(<RequestsView />);
    expect(screen.getByRole('heading', { name: 'No requests right now' })).toBeTruthy();
  });

  it('uses the phone popup for the actions on phones', async () => {
    globalThis.__mediaMatches = false;
    renderWith(<RequestsView />);
    fireEvent.click(screen.getByRole('button', { name: 'Actions for request from Maya Thompson' }));
    const popup = await screen.findByRole('dialog');
    expect(within(popup).getByRole('button', { name: 'Accept' })).toBeTruthy();
  });
});

describe('History', () => {
  it('counts each outcome in the sample data', () => {
    expect(historyCounts(useSessionsStore.getState().history)).toEqual({
      all: 23,
      completed: 19,
      cancelled: 1,
      noShow: 1,
      declined: 2,
    });
    expect(pageCount(23)).toBe(3);
  });

  it('searches subjects and partners’ full names', () => {
    const history = useSessionsStore.getState().history;
    expect(filterHistory(history, 'all', 'ben turner')).toHaveLength(3);
    expect(filterHistory(history, 'all', '  INTENSIVE ')).toHaveLength(2);
    expect(filterHistory(history, 'declined', 'maya')).toHaveLength(1);
  });

  it('shows the filter chips with counts and the first 8 sessions in a table', () => {
    renderWith(<HistoryView />);
    const chips = screen.getByRole('group', { name: 'Filter sessions by outcome' });
    expect(within(chips).getByRole('button', { name: /All · 23/ })).toHaveProperty(
      'ariaPressed',
      'true',
    );
    expect(within(chips).getByRole('button', { name: 'Completed · 19' })).toBeTruthy();
    expect(within(chips).getByRole('button', { name: 'Declined · 2' })).toBeTruthy();

    const table = screen.getByRole('table', { name: 'Past sessions' });
    expect(within(table).getAllByRole('row')).toHaveLength(9);
    expect(within(table).getByText('No-show · Ben Turner')).toBeTruthy();
    expect(within(table).getByText('Cancelled by Rahul')).toBeTruthy();
    expect(screen.getByText('Showing 8 of 23 sessions')).toBeTruthy();
    expect(document.body.textContent).not.toContain('—');
  });

  it('pages through the sessions', () => {
    renderWith(<HistoryView />);
    const previous = screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement;
    const next = screen.getByRole('button', { name: 'Next' }) as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    fireEvent.click(next);
    fireEvent.click(next);
    expect(screen.getByText('Showing 7 of 23 sessions')).toBeTruthy();
    expect(next.disabled).toBe(true);
    expect(previous.disabled).toBe(false);
  });

  it('filters by outcome and search, and offers a way back from no results', () => {
    renderWith(<HistoryView />);
    fireEvent.click(screen.getByRole('button', { name: 'Declined · 2' }));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
    expect(within(table).getByText('Declined by Maya')).toBeTruthy();
    expect(screen.getByText('Showing 2 of 2 sessions')).toBeTruthy();

    fireEvent.change(screen.getByRole('searchbox', { name: 'Search sessions' }), {
      target: { value: 'pharmacology' },
    });
    expect(screen.getByRole('heading', { name: 'No sessions match' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search and filter' }));
    expect(screen.getByText('Showing 8 of 23 sessions')).toBeTruthy();
  });

  it('goes back to the first page when the search changes', () => {
    renderWith(<HistoryView />);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search sessions' }), {
      target: { value: 'Sarah' },
    });
    expect(screen.getByText('Showing 7 of 7 sessions')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Previous' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});
