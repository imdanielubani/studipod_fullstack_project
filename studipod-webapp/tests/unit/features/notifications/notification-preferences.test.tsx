import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PREFERENCE_GROUPS,
  type NotificationPreferences,
  type NotificationsApi,
  type PreferenceGroup,
} from '@/features/notifications/api';
import { NotificationPreferences as PreferencesSection } from '@/features/notifications/components/notification-preferences';
import { nextReminder } from '@/features/notifications/components/notification-table';
import { useNotificationRows } from '@/features/notifications/lib/notification-rows';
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

let searchParams = '';
vi.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(searchParams),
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

/** Every group as the API sends it: all on, messages not emailed, account locked. */
function preferences(overrides: Partial<NotificationPreferences> = {}): NotificationPreferences {
  return {
    groups: PREFERENCE_GROUPS.map((group) => ({
      group,
      email: group !== 'messages',
      push: true,
      canChange: group !== 'account',
    })),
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
  useNotificationRows.setState({ owner: null });
  searchParams = '';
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
  it('shows in-app, email and push for each kind, grouped as the design does', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    const table = await screen.findByRole('region', { name: 'What' });
    for (const name of ['Sessions', 'Partners', 'Messages & groups', 'Feed', 'Account & billing']) {
      expect(within(table).getByRole('group', { name })).toBeTruthy();
    }
    expect(screen.getByText('daniel.ubani@nhs.net · verified')).toBeTruthy();
    // Each kind starts from what's saved for its group.
    expect(
      screen.getByRole('switch', { name: 'Email for New messages' }).getAttribute('aria-checked'),
    ).toBe('false');
    expect(
      screen
        .getByRole('switch', { name: 'Email for Booking requests' })
        .getAttribute('aria-checked'),
    ).toBe('true');
    // Security notices are always in the app and by email, and never pushed.
    const security = screen.getByText('Security').closest('li') as HTMLElement;
    expect(within(security).getAllByText('Always')).toHaveLength(2);
    expect(within(security).queryAllByRole('switch')).toHaveLength(0);
    expect(within(security).getByText('Security: never sent by push')).toBeTruthy();
    // Report outcomes come in the app only.
    const reports = screen.getByText('Reports you made').closest('li') as HTMLElement;
    expect(within(reports).getAllByText('Always')).toHaveLength(1);
    expect(within(reports).getByText('Reports you made: never sent by email')).toBeTruthy();
    expect(within(reports).getByText('Reports you made: never sent by push')).toBeTruthy();
    // In-app can't be turned off: every kind shows it as always on.
    expect(screen.queryByRole('switch', { name: /^In-app for / })).toBeNull();
    const kinds = within(table).getAllByRole('listitem');
    for (const kind of kinds) expect(within(kind).getAllByText('Always').length).toBeGreaterThan(0);
    // Likes, comments and replies have their own row, never emailed.
    const feed = within(table).getByRole('group', { name: 'Feed' });
    expect(within(feed).getByText('Likes, comments & replies')).toBeTruthy();
    expect(
      screen.queryByRole('switch', { name: 'Email for Likes, comments & replies' }),
    ).toBeNull();
    expect(within(feed).getByText('Likes, comments & replies: never sent by email')).toBeTruthy();
  });

  /** The preferences with one group changed, as the API answers a saved change. */
  const changed = (group: PreferenceGroup, patch: { email?: boolean; push?: boolean }) =>
    preferences({
      groups: preferences().groups.map((entry) =>
        entry.group === group ? { ...entry, ...patch } : entry,
      ),
    });

  /** A save that waits, so the switch can be seen moving; call the result to refuse it. */
  const refusedSave = () => {
    let refuse: (error: Error) => void = () => undefined;
    api.updatePreferences.mockImplementation(
      () =>
        new Promise((_, reject) => {
          refuse = reject;
        }),
    );
    return () => refuse(new Error('offline'));
  };

  const checked = (name: string) =>
    screen.getByRole('switch', { name }).getAttribute('aria-checked');

  describe('saving each kind (desktop table)', () => {
    it('saves email to the kind’s group, and kinds sharing it move together', async () => {
      stubPushBrowser('granted', 'granted');
      api.updatePreferences.mockResolvedValue(changed('sessions', { email: false }));
      renderSection();
      const booking = await screen.findByRole('switch', { name: 'Email for Booking requests' });
      expect(booking.getAttribute('aria-checked')).toBe('true');
      fireEvent.click(booking);
      // Moves before the API answers.
      await waitFor(() => expect(booking.getAttribute('aria-checked')).toBe('false'));
      await waitFor(() =>
        expect(api.updatePreferences).toHaveBeenCalledWith({
          groups: [{ group: 'sessions', email: false }],
        }),
      );
      await waitFor(() =>
        expect(notifySuccess).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Changes saved' }),
        ),
      );
      // Rescheduled & cancelled is the same saved group; reminders are their own.
      expect(checked('Email for Rescheduled & cancelled')).toBe('false');
      expect(checked('Email for Session reminders')).toBe('true');
    });

    it('saves push for group invitations, video minutes and Feed activity', async () => {
      stubPushBrowser('granted', 'granted');
      renderSection();
      fireEvent.click(await screen.findByRole('switch', { name: 'Push for Group invitations' }));
      fireEvent.click(screen.getByRole('switch', { name: 'Email for Video minutes & plan' }));
      fireEvent.click(screen.getByRole('switch', { name: 'Push for Likes, comments & replies' }));
      fireEvent.click(screen.getByRole('switch', { name: 'Push for Exam & profession requests' }));
      await waitFor(() => expect(api.updatePreferences).toHaveBeenCalledTimes(4));
      expect(api.updatePreferences.mock.calls.map(([change]) => change)).toEqual([
        { groups: [{ group: 'groups', push: false }] },
        { groups: [{ group: 'billing', email: false }] },
        { groups: [{ group: 'feed', push: false }] },
        { groups: [{ group: 'updates', push: false }] },
      ]);
      // Group invitations and receipts: no email switch (never emailed, always emailed).
      expect(screen.queryByRole('switch', { name: 'Email for Group invitations' })).toBeNull();
      expect(screen.queryByRole('switch', { name: 'Email for Payments & receipts' })).toBeNull();
      expect(screen.getByRole('switch', { name: 'Push for Payments & receipts' })).toBeTruthy();
    });

    it('puts the switch back and says so when saving fails', async () => {
      stubPushBrowser('granted', 'granted');
      const failSave = refusedSave();
      renderSection();
      const email = await screen.findByRole('switch', { name: 'Email for New messages' });
      expect(email.getAttribute('aria-checked')).toBe('false');
      fireEvent.click(email);
      // Moves at once, then back when the API refuses.
      await waitFor(() => expect(email.getAttribute('aria-checked')).toBe('true'));
      failSave();
      await waitFor(() =>
        expect(notifyError).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'We couldn’t save that' }),
        ),
      );
      expect(email.getAttribute('aria-checked')).toBe('false');
      expect(api.updatePreferences).toHaveBeenCalledWith({
        groups: [{ group: 'messages', email: true }],
      });

      api.updatePreferences.mockRejectedValue(new Error('offline'));
      const partners = screen.getByRole('switch', { name: 'Push for Partner requests' });
      fireEvent.click(partners);
      await waitFor(() => expect(notifyError).toHaveBeenCalledTimes(2));
      expect(partners.getAttribute('aria-checked')).toBe('true');
      expect(notifySuccess).not.toHaveBeenCalled();
    });

    it('shows what the API has saved', async () => {
      stubPushBrowser('granted', 'granted');
      api.preferences.mockResolvedValue(changed('partners', { email: false, push: false }));
      renderSection();
      await screen.findByRole('switch', { name: 'Email for Partner requests' });
      expect(checked('Email for Partner requests')).toBe('false');
      expect(checked('Push for Partner requests')).toBe('false');
      expect(checked('Push for Booking requests')).toBe('true');
    });
  });

  describe('saving each kind (phones)', () => {
    beforeEach(() => {
      globalThis.__mediaMatches = false;
    });

    it('saves email and push from a kind’s own page', async () => {
      stubPushBrowser('granted', 'granted');
      searchParams = 'row=partnerRequests';
      api.updatePreferences.mockResolvedValue(changed('partners', { email: false }));
      renderSection();
      const email = await screen.findByRole('switch', { name: 'Email' });
      expect(screen.getByRole('switch', { name: 'In-app' }).getAttribute('aria-checked')).toBe(
        'true',
      );
      expect((screen.getByRole('switch', { name: 'In-app' }) as HTMLButtonElement).disabled).toBe(
        true,
      );
      fireEvent.click(email);
      await waitFor(() =>
        expect(api.updatePreferences).toHaveBeenCalledWith({
          groups: [{ group: 'partners', email: false }],
        }),
      );
      await waitFor(() =>
        expect(notifySuccess).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'Changes saved' }),
        ),
      );
      expect(screen.getByRole('switch', { name: 'Email' }).getAttribute('aria-checked')).toBe(
        'false',
      );
    });

    it('puts a phone switch back when saving fails', async () => {
      stubPushBrowser('granted', 'granted');
      searchParams = 'row=videoMinutes';
      const failSave = refusedSave();
      renderSection();
      const email = await screen.findByRole('switch', { name: 'Email' });
      expect(email.getAttribute('aria-checked')).toBe('true');
      fireEvent.click(email);
      await waitFor(() => expect(email.getAttribute('aria-checked')).toBe('false'));
      failSave();
      await waitFor(() =>
        expect(notifyError).toHaveBeenCalledWith(
          expect.objectContaining({ title: 'We couldn’t save that' }),
        ),
      );
      expect(api.updatePreferences).toHaveBeenCalledWith({
        groups: [{ group: 'billing', email: false }],
      });
      expect(screen.getByRole('switch', { name: 'Email' }).getAttribute('aria-checked')).toBe(
        'true',
      );
    });

    it('shows account notices as always sent, and never pushed', async () => {
      stubPushBrowser('granted', 'granted');
      searchParams = 'row=security';
      renderSection();
      const email = await screen.findByRole('switch', { name: 'Email' });
      expect((email as HTMLButtonElement).disabled).toBe(true);
      expect(email.getAttribute('aria-checked')).toBe('true');
      expect(screen.getByText('Never sent by push')).toBeTruthy();
      expect(screen.queryByRole('switch', { name: 'Push' })).toBeNull();
    });

    it('never shows an email switch for Feed activity, and sums up the saved push', async () => {
      stubPushBrowser('granted', 'granted');
      api.preferences.mockResolvedValue(changed('feed', { push: false }));
      const view = renderSection();
      const link = await screen.findByRole('link', { name: /^Likes, comments & replies/ });
      expect(link.textContent).toContain('In-app');
      expect(link.textContent).not.toContain('push');
      view.unmount();

      searchParams = 'row=feedActivity';
      renderSection();
      expect(await screen.findByText('Never sent by email')).toBeTruthy();
      expect(screen.queryByRole('switch', { name: 'Email' })).toBeNull();
      expect(screen.getByRole('switch', { name: 'Push' })).toBeTruthy();
    });
  });

  it('chooses when session reminders arrive and how group updates are emailed', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    const tenMinutes = await screen.findByRole('button', { name: '10 minutes before' });
    expect(tenMinutes.getAttribute('aria-pressed')).toBe('false');
    expect(
      screen.getByRole('button', { name: '24 hours before' }).getAttribute('aria-pressed'),
    ).toBe('true');
    fireEvent.click(tenMinutes);
    expect(tenMinutes.getAttribute('aria-pressed')).toBe('true');
    const digest = screen.getByLabelText('Email digest') as HTMLSelectElement;
    expect(digest.value).toBe('daily');
    expect(screen.getByRole('option', { name: 'Daily at 8:00 AM' })).toBeTruthy();
    fireEvent.change(digest, { target: { value: 'weekly' } });
    expect(digest.value).toBe('weekly');
  });

  it('lists each kind on phones, and opens one on its own page', async () => {
    stubPushBrowser('default', 'granted');
    globalThis.__mediaMatches = false;
    const view = renderSection();
    const reminders = await screen.findByRole('link', { name: /^Session reminders/ });
    expect(reminders.getAttribute('href')).toBe('/settings/notifications?row=sessionReminders');
    expect(reminders.textContent).toContain('24 h and 1 h before · all channels');
    expect(screen.getByRole('link', { name: /^New messages/ }).textContent).toContain(
      'In-app, push',
    );
    expect(screen.getByRole('link', { name: /^Group updates/ }).textContent).toContain(
      'In-app, push · daily email digest',
    );
    expect(screen.queryByRole('region', { name: 'What' })).toBeNull();
    view.unmount();

    searchParams = 'row=sessionReminders';
    renderSection();
    expect(await screen.findByText('Before each confirmed session.')).toBeTruthy();
    const tenMinutes = screen.getByLabelText('10 minutes before') as HTMLInputElement;
    expect(tenMinutes.checked).toBe(false);
    fireEvent.click(tenMinutes);
    expect(tenMinutes.checked).toBe(true);
    expect(screen.getByText('Turn on push on this phone first')).toBeTruthy();
  });

  it('names the next reminder before today’s session, if one is left', () => {
    const at = (hours: number, minutes = 0) => new Date(2026, 11, 17, hours, minutes);
    expect(nextReminder(['day', 'hour'], at(9))).toBe('18:00');
    expect(nextReminder(['hour', 'tenMinutes'], at(18, 30))).toBe('18:50');
    expect(nextReminder(['hour'], at(18, 30))).toBeNull();
    expect(nextReminder([], at(9))).toBeNull();
  });

  /** Opens a quiet hours select ("From" or "To") and picks the option read as `label`. */
  function chooseQuietTime(field: 'From' | 'To', label: string) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${field} `) }));
    fireEvent.click(screen.getByRole('option', { name: label }));
  }

  it('changes quiet hours and turns them off', async () => {
    stubPushBrowser('default', 'granted');
    renderSection();
    const quiet = await screen.findByRole('switch', { name: /^Quiet hours/ });
    expect(screen.getByText('Quiet hours').closest('label')?.textContent).toBe(
      'Quiet hours · 10:00 PM to 7:00 AM',
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit times' })[0]!);
    expect(screen.getByText('Europe/London (from your region)')).toBeTruthy();
    chooseQuietTime('From', '11:00 PM');
    chooseQuietTime('To', '11:00 PM');
    expect(screen.getByRole('alert').textContent).toBe('Choose two different times.');
    expect((screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true);
    chooseQuietTime('To', '6:30 AM');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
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
    fireEvent.click((await screen.findAllByRole('button', { name: 'Edit times' }))[0]!);
    expect(screen.getByRole('button', { name: 'From 10:00 PM' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'To 7:00 AM' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'From 10:00 PM' }));
    const labels = within(screen.getByRole('listbox'))
      .getAllByRole('option')
      .map((option) => option.textContent);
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
    await screen.findByRole('switch', { name: /^Quiet hours/ });
    expect(screen.getByText('Quiet hours').closest('label')?.textContent).toBe(
      'Quiet hours · 10:15 PM to 6:45 AM',
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Edit times' })[0]!);
    expect(screen.getByRole('button', { name: 'From 10:15 PM' })).toBeTruthy();
    chooseQuietTime('To', '7:00 AM');
    chooseQuietTime('To', '6:45 AM');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({
        quietHours: { start: '22:15', end: '06:45' },
      }),
    );
  });

  it('turns on push in this browser with the public key', async () => {
    const { pushManager, notification } = stubPushBrowser('default', 'granted');
    renderSection();
    const card = await screen.findByRole('region', { name: 'Push' });
    expect(await within(card).findByText('Off in this browser')).toBeTruthy();
    fireEvent.click(within(card).getByRole('button', { name: 'Turn on' }));
    // The design's popup comes first; the browser asks only after its Turn on.
    expect(notification.requestPermission).not.toHaveBeenCalled();
    expect(screen.getByText('Get reminders on this computer')).toBeTruthy();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn on' }));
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
    expect(await within(card).findByText(/^On · /)).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Send a test notification' })).toBeTruthy();
    expect(notifySuccess).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Push notifications are on' }),
    );
  });

  it('explains when the browser blocks push', async () => {
    stubPushBrowser('default', 'denied');
    renderSection();
    const card = await screen.findByRole('region', { name: 'Push' });
    fireEvent.click(await within(card).findByRole('button', { name: 'Turn on' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Turn on' }));
    expect(await screen.findByText('Push notifications are blocked in this browser')).toBeTruthy();
    expect(within(card).getByText('Blocked in this browser')).toBeTruthy();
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
    const card = await screen.findByRole('region', { name: 'Push' });
    expect(await within(card).findByText('Not available yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Turn on' })).toBeNull();
    expect(
      (screen.getByRole('switch', { name: 'Push for New messages' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('says push is not available in a browser without the Push API', async () => {
    renderSection();
    const card = await screen.findByRole('region', { name: 'Push' });
    expect(await within(card).findByText('Not available in this browser')).toBeTruthy();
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
    expect(await screen.findByRole('switch', { name: 'Email for New messages' })).toBeTruthy();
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
