import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { NotificationPreferences, NotificationsApi } from '@/features/notifications/api';
import { NotificationPreferences as PreferencesSection } from '@/features/notifications/components/notification-preferences';
import { keyBytes, subscriptionBody } from '@/features/notifications/lib/web-push';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/settings/notifications',
}));

const api = {
  list: vi.fn<NotificationsApi['list']>(),
  unreadCount: vi.fn<NotificationsApi['unreadCount']>(),
  markRead: vi.fn<NotificationsApi['markRead']>(),
  remove: vi.fn<NotificationsApi['remove']>(),
  clear: vi.fn<NotificationsApi['clear']>(),
  preferences: vi.fn<NotificationsApi['preferences']>(),
  updatePreferences: vi.fn<NotificationsApi['updatePreferences']>(),
  subscribePush: vi.fn<NotificationsApi['subscribePush']>(),
  unsubscribePush: vi.fn<NotificationsApi['unsubscribePush']>(),
  sendTestPush: vi.fn<NotificationsApi['sendTestPush']>(),
} satisfies NotificationsApi;

vi.mock('@/features/notifications/api', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  notificationsSource: () => 'http',
  loadNotificationsApi: () => Promise.resolve(api),
}));

const PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

function preferences(overrides: Partial<NotificationPreferences> = {}): NotificationPreferences {
  return {
    groups: [
      { group: 'messages', email: false, push: true, canChange: true },
      { group: 'sessions', email: true, push: true, canChange: true },
      { group: 'reminders', email: true, push: true, canChange: true },
      { group: 'account', email: true, push: true, canChange: false },
    ],
    quietHours: { start: '22:00', end: '07:00' },
    push: { isAvailable: true, publicKey: PUBLIC_KEY },
    ...overrides,
  };
}

/** A browser with a service worker, the Push API and notifications. */
function stubPushBrowser(permission: NotificationPermission, answer: NotificationPermission) {
  const subscription = {
    endpoint: 'https://push.example.com/abc',
    toJSON: () => ({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    }),
    unsubscribe: vi.fn(async () => true),
  };
  let current: typeof subscription | null = null;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      current = subscription;
      return subscription;
    }),
  };
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      notification.permission = answer;
      return answer;
    }),
  };
  vi.stubGlobal('Notification', notification);
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: vi.fn(async () => ({ pushManager })) },
  });
  return { pushManager, notification, subscription };
}

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

const renderSection = () =>
  render(<PreferencesSection preview="default" />, { wrapper: Providers });

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  notifySuccess.mockClear();
  notifyError.mockClear();
  api.preferences.mockResolvedValue(preferences());
  api.updatePreferences.mockImplementation(async (change) => {
    const base = preferences();
    return {
      ...base,
      groups: base.groups.map((entry) => ({
        ...entry,
        ...(change.groups?.find((item) => item.group === entry.group) ?? {}),
      })),
      quietHours: change.quietHours === undefined ? base.quietHours : change.quietHours,
    };
  });
  api.subscribePush.mockResolvedValue({ id: 'push-1' });
  api.unsubscribePush.mockResolvedValue(undefined);
  useSessionStore.setState({
    session: {
      accessToken: 't',
      accessTokenExpiresAt: '2099-01-01T00:00:00Z',
      candidate: {
        id: 'c1',
        email: 'daniel.ubani@nhs.net',
        firstName: 'Daniel',
        lastName: 'Ubani',
        emailVerified: true,
        onboardingCompleted: true,
        homeIntroSeen: true,
      },
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('notification preferences', () => {
  it('toggles email and push for a group and confirms it', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    const email = await screen.findByRole('switch', { name: 'Email for Messages' });
    expect(email.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('daniel.ubani@nhs.net')).toBeTruthy();

    fireEvent.click(email);
    await waitFor(() => expect(email.getAttribute('aria-checked')).toBe('true'));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({
        groups: [{ group: 'messages', email: true }],
      }),
    );
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Changes saved' }),
      ),
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Push for Reminders' }));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenLastCalledWith({
        groups: [{ group: 'reminders', push: false }],
      }),
    );
  });

  it('lets the updates group be turned off by email and push', async () => {
    stubPushBrowser('default', 'granted');
    api.preferences.mockResolvedValue(
      preferences({
        groups: [
          ...preferences().groups,
          { group: 'updates', email: true, push: true, canChange: true },
        ],
      }),
    );
    renderSection();
    const email = await screen.findByRole('switch', { name: 'Email for Updates for you' });
    expect(
      screen.getByText('New people on your exam, new exams, your weekly summary and exam requests'),
    ).toBeTruthy();
    fireEvent.click(email);
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenLastCalledWith({
        groups: [{ group: 'updates', email: false }],
      }),
    );
  });

  it('keeps account messages always on', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    await screen.findByRole('switch', { name: 'Email for Messages' });
    const row = screen.getByText('Your account').closest('li') as HTMLElement;
    expect(within(row).queryByRole('switch')).toBeNull();
    expect(within(row).getAllByText('Always')).toHaveLength(2);
  });

  it('puts a switch back and explains when saving fails', async () => {
    stubPushBrowser('default', 'granted');
    api.updatePreferences.mockRejectedValue(new Error('offline'));
    renderSection();
    const email = await screen.findByRole('switch', { name: 'Email for Sessions' });
    fireEvent.click(email);
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t save that' }),
      ),
    );
    expect(email.getAttribute('aria-checked')).toBe('true');
  });

  /** Opens a quiet hours select ("From" or "Until") and picks the option read as `label`. */
  function chooseQuietTime(field: 'From' | 'Until', label: string) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${field} `) }));
    fireEvent.click(screen.getByRole('option', { name: label }));
  }

  it('changes quiet hours and turns them off', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    const quiet = await screen.findByRole('switch', {
      name: 'Quiet hours · 10:00 PM to 7:00 AM',
    });
    fireEvent.click(screen.getByRole('button', { name: 'Edit times' }));
    chooseQuietTime('From', '11:00 PM');
    chooseQuietTime('Until', '11:00 PM');
    expect(screen.getByRole('alert').textContent).toBe('Choose two different times.');
    expect((screen.getByRole('button', { name: 'Save times' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    chooseQuietTime('Until', '6:30 AM');
    fireEvent.click(screen.getByRole('button', { name: 'Save times' }));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({
        quietHours: { start: '23:00', end: '06:30' },
      }),
    );

    fireEvent.click(await screen.findByRole('switch', { name: /^Quiet hours/ }));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenLastCalledWith({ quietHours: null }),
    );
    expect(quiet).toBeTruthy();
  });

  it('lists quiet hours every half hour with 12-hour labels', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Edit times' }));
    expect(screen.getByRole('button', { name: 'From 10:00 PM' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Until 7:00 AM' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'From 10:00 PM' }));
    const labels = screen.getAllByRole('option').map((option) => option.textContent);
    expect(labels).toHaveLength(48);
    expect(labels.slice(0, 3)).toEqual(['12:00 AM', '12:30 AM', '1:00 AM']);
    expect(labels).toContain('12:00 PM');
    expect(labels.at(-1)).toBe('11:30 PM');
    expect(labels.some((label) => /\b(1[3-9]|2[0-3]):/.test(label ?? ''))).toBe(false);
  });

  it('keeps a saved time that isn’t on the half hour', async () => {
    stubPushBrowser('default', 'granted');
    api.preferences.mockResolvedValue(
      preferences({ quietHours: { start: '22:15', end: '06:45' } }),
    );
    renderSection();
    expect(
      await screen.findByRole('switch', { name: 'Quiet hours · 10:15 PM to 6:45 AM' }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit times' }));
    expect(screen.getByRole('button', { name: 'From 10:15 PM' })).toBeTruthy();
    chooseQuietTime('Until', '7:00 AM');
    chooseQuietTime('Until', '6:45 AM');
    fireEvent.click(screen.getByRole('button', { name: 'Save times' }));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({
        quietHours: { start: '22:15', end: '06:45' },
      }),
    );
  });

  it('turns on push in this browser with the public key', async () => {
    const { pushManager, notification } = stubPushBrowser('default', 'granted');
    renderSection();
    expect(await screen.findByText('Off in this browser')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Turn on' }));
    await waitFor(() =>
      expect(api.subscribePush).toHaveBeenCalledWith({
        endpoint: 'https://push.example.com/abc',
        keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
      }),
    );
    expect(notification.requestPermission).toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(await screen.findByText('On in this browser')).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Push notifications are on' }),
    );
  });

  it('explains when the browser blocks push', async () => {
    stubPushBrowser('default', 'denied');
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText('Push notifications are blocked in this browser')).toBeTruthy();
    expect(screen.getByText('Blocked in this browser')).toBeTruthy();
    expect(api.subscribePush).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'I’ve allowed it' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(expect.objectContaining({ title: 'Still blocked' })),
    );
  });

  it('says push is not available when the API has no keys', async () => {
    stubPushBrowser('default', 'granted');
    api.preferences.mockResolvedValue(
      preferences({ push: { isAvailable: false, publicKey: null } }),
    );
    renderSection();
    expect(await screen.findByText('Not available yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull();
    expect(
      (screen.getByRole('switch', { name: 'Push for Messages' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('says push is not available in a browser without the Push API', async () => {
    renderSection();
    expect(await screen.findByText('Not available in this browser')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull();
  });

  it('shows Try again when the settings can’t be loaded', async () => {
    api.preferences.mockRejectedValue(new Error('offline'));
    renderSection();
    expect(
      await screen.findByText(
        'We couldn’t load your notification settings',
        {},
        { timeout: 4_000 },
      ),
    ).toBeTruthy();
    api.preferences.mockResolvedValue(preferences());
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('switch', { name: 'Email for Messages' })).toBeTruthy();
  });
});

describe('web push helpers', () => {
  it('turns the base64url public key into bytes', () => {
    const bytes = keyBytes(PUBLIC_KEY);
    expect(bytes).toHaveLength(65);
    expect(bytes[0]).toBe(4);
  });

  it('reads the endpoint and keys from a subscription', () => {
    const subscription = {
      toJSON: () => ({ endpoint: 'https://push.example.com/x', keys: { p256dh: 'a', auth: 'b' } }),
    } as unknown as PushSubscription;
    expect(subscriptionBody(subscription)).toEqual({
      endpoint: 'https://push.example.com/x',
      keys: { p256dh: 'a', auth: 'b' },
    });
    const incomplete = {
      toJSON: () => ({ endpoint: 'x', keys: {} }),
    } as unknown as PushSubscription;
    expect(subscriptionBody(incomplete)).toBeNull();
  });
});
