import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { AccountApi, CalendarConnection } from '@/features/settings/api/account';
import { createMockAccountApi } from '@/features/settings/api/account/mock-account-api';
import { ConnectedAccounts } from '@/features/settings/components/sections/connected-accounts';
import { providerPage } from '@/features/settings/hooks/use-account';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

// Settings › Connected accounts › Calendar: Google Calendar only, on the same API as the
// Calendar page. Connecting leaves for Google; the API sends the browser back with
// `?calendar=…&status=…`.

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock('next/navigation', () => ({
  useSearchParams: () => search,
  useRouter: () => ({ push: vi.fn(), replace, back: vi.fn() }),
  usePathname: () => '/settings/connected-accounts',
}));

let api: AccountApi;
vi.mock('@/features/settings/api/account', async (importOriginal) => {
  const actual = await importOriginal<object>();
  return { ...actual, loadAccountApi: () => Promise.resolve(api) };
});

const GOOGLE_OFF: CalendarConnection = {
  provider: 'google',
  available: true,
  status: 'not_connected',
  accountEmail: null,
  connectedAt: null,
  lastSyncedAt: null,
  problem: null,
};

/** The sample account with these calendars, and every calendar call recorded. */
function withCalendars(connections: CalendarConnection[]) {
  const sample = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
  const calls = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  api = {
    ...sample,
    calendarConnections: () => Promise.resolve(connections),
    connectCalendar: (provider, returnTo) => {
      calls.connect(provider, returnTo);
      return Promise.resolve({
        kind: 'redirect',
        authorizeUrl: `https://accounts.example.test/authorize?for=${provider}`,
      });
    },
    disconnectCalendar: (provider, removeEvents) => {
      calls.disconnect(provider, removeEvents);
      return Promise.resolve({ ...GOOGLE_OFF, provider });
    },
  };
  return calls;
}

function renderPage(ui: ReactNode = <ConnectedAccounts />) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const rowOf = async (name: string) => (await screen.findByText(name)).closest('li') as HTMLElement;

beforeEach(() => {
  search = new URLSearchParams();
  replace.mockClear();
  notifySuccess.mockClear();
  notifyError.mockClear();
  useSessionStore.getState().clearSession();
});

describe('Calendars', () => {
  it('lists Google Calendar only, under a Calendar heading', async () => {
    withCalendars([GOOGLE_OFF]);
    renderPage();
    expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeTruthy();
    expect(
      screen.getByText('Add your confirmed StudiPod sessions to Google Calendar.'),
    ).toBeTruthy();
    expect(screen.queryByText(/Outlook|Microsoft/)).toBeNull();
  });

  it('connects by going to Google’s page, never asking for a token', async () => {
    const calls = withCalendars([GOOGLE_OFF]);
    const open = vi.spyOn(providerPage, 'open').mockImplementation(() => undefined);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    await waitFor(() =>
      expect(open).toHaveBeenCalledWith('https://accounts.example.test/authorize?for=google'),
    );
    expect(calls.connect).toHaveBeenCalledWith('google', 'settings');
    // Busy until the page goes.
    expect(
      screen.getByRole('button', { name: 'Connect Google Calendar' }).matches(':disabled'),
    ).toBe(true);
    open.mockRestore();
  });

  it('shows a connected calendar with its account and last sync', async () => {
    withCalendars([
      {
        ...GOOGLE_OFF,
        status: 'connected',
        accountEmail: 'daniel.ubani@gmail.com',
        connectedAt: '2026-11-01T09:00:00.000Z',
        lastSyncedAt: null,
      },
    ]);
    renderPage();
    const row = await rowOf('Google Calendar');
    expect(within(row).getByText('daniel.ubani@gmail.com · Not synced yet')).toBeTruthy();
    expect(within(row).getByText('Connected')).toBeTruthy();
    expect(within(row).getByRole('button', { name: 'Disconnect Google Calendar' })).toBeTruthy();
  });

  it('disconnects with “also remove StudiPod sessions” ticked unless unticked', async () => {
    const calls = withCalendars([
      { ...GOOGLE_OFF, status: 'connected', accountEmail: 'daniel.ubani@gmail.com' },
    ]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Disconnect Google Calendar?' });
    const box = within(dialog).getByRole('checkbox', {
      name: 'Also remove StudiPod sessions from this calendar',
    });
    expect((box as HTMLInputElement).checked).toBe(true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(calls.disconnect).toHaveBeenCalledWith('google', true));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Google Calendar disconnected' }),
      ),
    );
    expect(await screen.findByRole('button', { name: 'Connect Google Calendar' })).toBeTruthy();
  });

  it('keeps the sessions in the calendar when the box is unticked', async () => {
    const calls = withCalendars([
      { ...GOOGLE_OFF, status: 'connected', accountEmail: 'daniel.ubani@gmail.com' },
    ]);
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Disconnect Google Calendar' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Disconnect Google Calendar?' });
    fireEvent.click(
      within(dialog).getByRole('checkbox', {
        name: 'Also remove StudiPod sessions from this calendar',
      }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(calls.disconnect).toHaveBeenCalledWith('google', false));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenLastCalledWith(
        expect.objectContaining({ description: 'Sessions already added stay in your calendar.' }),
      ),
    );
  });

  it('offers Reconnect when sync stopped', async () => {
    const calls = withCalendars([
      { ...GOOGLE_OFF, status: 'broken', problem: 'revoked', accountEmail: 'd@gmail.com' },
    ]);
    const open = vi.spyOn(providerPage, 'open').mockImplementation(() => undefined);
    renderPage();
    const row = await rowOf('Google Calendar');
    expect(
      within(row).getByText(
        'StudiPod can’t reach this calendar any more. Reconnect to keep your sessions in it.',
      ),
    ).toBeTruthy();
    expect(within(row).getByText('Sync stopped')).toBeTruthy();
    fireEvent.click(within(row).getByRole('button', { name: 'Reconnect Google Calendar' }));
    await waitFor(() => expect(calls.connect).toHaveBeenCalledWith('google', 'settings'));
    open.mockRestore();
  });

  it('says Not available yet, with no button, when StudiPod can’t connect a calendar', async () => {
    withCalendars([{ ...GOOGLE_OFF, available: false }]);
    renderPage();
    const row = await rowOf('Google Calendar');
    expect(within(row).getByText('Not available yet')).toBeTruthy();
    expect(within(row).queryByRole('button')).toBeNull();
  });

  it('connects at once in the sample', async () => {
    api = createMockAccountApi({ latencyMs: 0, popupMs: 0 });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Connect Google Calendar' }));
    expect(await screen.findByRole('button', { name: 'Disconnect Google Calendar' })).toBeTruthy();
    expect(notifySuccess).toHaveBeenLastCalledWith(
      expect.objectContaining({ title: 'Google Calendar connected' }),
    );
  });
});

describe('Back from the provider', () => {
  it('says the calendar is connected and clears the address', async () => {
    withCalendars([GOOGLE_OFF]);
    search = new URLSearchParams('calendar=google&status=connected');
    renderPage();
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Google Calendar connected',
          description: 'Your confirmed sessions will appear in it shortly.',
        }),
      ),
    );
    expect(replace).toHaveBeenCalledWith('/settings/connected-accounts', { scroll: false });
  });

  it('says why it didn’t connect', async () => {
    withCalendars([GOOGLE_OFF]);
    search = new URLSearchParams('calendar=google&status=error&reason=denied');
    renderPage();
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Google Calendar isn’t connected',
          description:
            'You didn’t allow StudiPod to add sessions. Connect again whenever you like.',
        }),
      ),
    );
    expect(replace).toHaveBeenCalledTimes(1);
  });
});
