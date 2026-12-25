import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_ACCOUNT_PREFERENCES,
  type AccountApi,
  type AccountPreferences,
  type ConsentSource,
} from '@/features/settings/api/account';
import { accountPreferencesSchema } from '@/features/settings/api/account/http-account-api';
import { createMockAccountApi } from '@/features/settings/api/account/mock-account-api';
import { CookieBanner } from '@/features/settings/components/cookie-banner';
import { CookieSettingsDialog } from '@/features/settings/components/dialogs/cookie-settings-dialog';
import { resetCookieAdoption } from '@/features/settings/hooks/use-cookie-choices';
import {
  COOKIE_CHOICES_KEY,
  readCookieChoices,
  type CookieChoices,
} from '@/features/settings/lib/cookie-choices';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: vi.fn(),
    error: (content: unknown) => notifyError(content),
    info: vi.fn(),
    dismiss: vi.fn(),
  },
}));

vi.mock('@/features/sessions/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  sessionsSource: () => 'http',
}));

/** The account on "the server", kept across renders like a database. */
let server: AccountPreferences;
let api: AccountApi;
let failSaves = false;
const saves: { choices: CookieChoices; source: ConsentSource }[] = [];

vi.mock('@/features/settings/api/account', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  loadAccountApi: () => Promise.resolve(api),
}));

function signIn() {
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00.000Z',
      candidate: {
        id: 'c1',
        email: 'amara.okafor@example.com',
        firstName: 'Amara',
        lastName: 'Okafor',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  } as never);
}

function renderApp(children = <CookieBanner />) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages}>
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>,
  );
}

const banner = () => screen.queryByRole('region', { name: 'Cookies on StudiPod' });
const deviceChoice = (choices: CookieChoices) =>
  window.localStorage.setItem(COOKIE_CHOICES_KEY, JSON.stringify(choices));

beforeEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
  resetCookieAdoption();
  server = { ...DEFAULT_ACCOUNT_PREFERENCES };
  failSaves = false;
  saves.length = 0;
  notifyError.mockClear();
  api = {
    ...createMockAccountApi({ latencyMs: 0, popupMs: 0 }),
    preferences: () => Promise.resolve(server),
    saveCookieChoices: (choices, source) => {
      saves.push({ choices, source });
      if (failSaves) return Promise.reject(new Error('offline'));
      server = { ...server, cookies: choices, consentUpdatedAt: '2026-12-19T10:00:00.000Z' };
      return Promise.resolve(server);
    },
  };
});

afterEach(() => {
  window.localStorage.clear();
  useSettingsStore.getState().reset();
  useSessionStore.setState({ session: null } as never);
});

describe('cookie choices signed out', () => {
  it('asks once, keeps the choice in this browser and never calls the API', async () => {
    const first = renderApp();
    expect(await screen.findByRole('region', { name: 'Cookies on StudiPod' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
    expect(readCookieChoices()).toEqual({ preferences: true, analytics: true });
    expect(saves).toEqual([]);
    await waitFor(() => expect(banner()).toBeNull());

    // Reload: the choice is remembered.
    first.unmount();
    useSettingsStore.getState().reset();
    renderApp();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(banner()).toBeNull();
  });
});

describe('cookie choices saved to the account', () => {
  beforeEach(signIn);

  it('loads the account’s choice: no banner, and this browser follows the account', async () => {
    deviceChoice({ preferences: true, analytics: true });
    server = { ...server, cookies: { preferences: false, analytics: false } };
    renderApp();
    await waitFor(() =>
      expect(useSettingsStore.getState().cookies).toEqual({ preferences: false, analytics: false }),
    );
    expect(readCookieChoices()).toEqual({ preferences: false, analytics: false });
    expect(banner()).toBeNull();
    expect(saves).toEqual([]);
  });

  it('saves this device’s choice to an account that has none, once', async () => {
    deviceChoice({ preferences: true, analytics: false });
    const first = renderApp();
    await waitFor(() =>
      expect(saves).toEqual([
        { choices: { preferences: true, analytics: false }, source: 'sign-in' },
      ]),
    );
    expect(banner()).toBeNull();
    first.unmount();
    renderApp();
    await waitFor(() => expect(useSettingsStore.getState().hasCookieChoice).toBe(true));
    expect(saves).toHaveLength(1);
  });

  it('shows the banner only when neither has a choice, and saves the answer to the account', async () => {
    renderApp();
    const region = await screen.findByRole('region', { name: 'Cookies on StudiPod' });
    fireEvent.click(within(region).getByRole('button', { name: 'Essential only' }));
    await waitFor(() =>
      expect(saves).toEqual([
        { choices: { preferences: false, analytics: false }, source: 'banner' },
      ]),
    );
    expect(server.cookies).toEqual({ preferences: false, analytics: false });
    await waitFor(() => expect(banner()).toBeNull());
  });

  it('waits for the account before asking', () => {
    api = { ...api, preferences: () => new Promise(() => undefined) };
    renderApp();
    expect(banner()).toBeNull();
  });

  it('brings the banner back and says so when the answer can’t be saved', async () => {
    failSaves = true;
    renderApp();
    const region = await screen.findByRole('region', { name: 'Cookies on StudiPod' });
    fireEvent.click(within(region).getByRole('button', { name: 'Accept all' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(readCookieChoices()).toBeNull();
    expect(await screen.findByRole('region', { name: 'Cookies on StudiPod' })).toBeTruthy();
  });

  it('Cookie settings saves to the account at once (no pretend wait), as Settings', async () => {
    const onSaved = vi.fn();
    renderApp(<CookieSettingsDialog open onCancel={() => undefined} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('switch', { name: /Analytics/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save choices' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(saves).toEqual([
      { choices: { preferences: true, analytics: true }, source: 'settings' },
    ]);
    // Privacy › analytics reads the same choice.
    expect(useSettingsStore.getState().cookies.analytics).toBe(true);
  });

  it('Cookie settings stays open and goes back when saving fails', async () => {
    failSaves = true;
    const onSaved = vi.fn();
    renderApp(<CookieSettingsDialog open onCancel={() => undefined} onSaved={onSaved} />);
    fireEvent.click(screen.getByRole('switch', { name: /Analytics/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save choices' }));
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    expect(onSaved).not.toHaveBeenCalled();
    expect(useSettingsStore.getState().cookies.analytics).toBe(false);
    expect(screen.getByRole('button', { name: 'Save choices' })).toBeTruthy();
  });

  it('reads older API answers without cookie choices as not chosen', () => {
    const { cookies: _cookies, consentUpdatedAt: _at, ...older } = DEFAULT_ACCOUNT_PREFERENCES;
    expect(accountPreferencesSchema.parse(older)).toMatchObject({ cookies: null });
  });
});
