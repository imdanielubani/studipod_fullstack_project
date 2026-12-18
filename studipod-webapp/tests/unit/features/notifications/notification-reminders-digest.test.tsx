import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  PREFERENCE_GROUPS,
  type NotificationPreferences,
  type NotificationsApi,
  type PreferenceGroup,
} from '@/features/notifications/api';
import { createMockNotificationsApi } from '@/features/notifications/api/mock-notifications-api';
import { NotificationPreferences as PreferencesSection } from '@/features/notifications/components/notification-preferences';
import { reminderChange, reminderLead } from '@/features/notifications/lib/notification-rows';
import { isApiError } from '@/lib/api/api-error';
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
    reminderTimes: [1440, 60],
    availableReminderTimes: [1440, 60, 10],
    groupDigest: 'daily',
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
      reminderTimes: change.reminderTimes ?? base.reminderTimes,
      groupDigest: change.groupDigest ?? base.groupDigest,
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

/** The groups as the API sent them, with one group's email or push changed. */
function withGroup(group: PreferenceGroup, patch: { email?: boolean; push?: boolean }) {
  const base = preferences();
  return {
    ...base,
    groups: base.groups.map((entry) => (entry.group === group ? { ...entry, ...patch } : entry)),
  };
}

/** The next save never answers until `fail` is called, so the screen shows it first. */
function refusedSave() {
  let fail: () => void = () => undefined;
  api.updatePreferences.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        fail = () => reject(new Error('offline'));
      }),
  );
  return () => fail();
}

const pressed = (name: string) => screen.getByRole('button', { name }).getAttribute('aria-pressed');

describe('reminder helpers', () => {
  it('names a lead time in hours where it is whole hours', () => {
    expect(reminderLead(1440)).toEqual({ unit: 'hours', count: 24 });
    expect(reminderLead(60)).toEqual({ unit: 'hours', count: 1 });
    expect(reminderLead(30)).toEqual({ unit: 'minutes', count: 30 });
    expect(reminderLead(10)).toEqual({ unit: 'minutes', count: 10 });
  });

  it('toggles one lead time and keeps the set largest first', () => {
    const saved = { reminderTimes: [1440], availableReminderTimes: [1440, 60, 10] };
    expect(reminderChange(saved, 10)).toEqual({ reminderTimes: [1440, 10] });
    expect(reminderChange(saved, 1440)).toEqual({ reminderTimes: [] });
  });
});

describe('mock notifications API: reminders and digest', () => {
  it('starts with the default reminder rules and saves both choices', async () => {
    const mock = createMockNotificationsApi([]);
    const start = await mock.preferences();
    expect(start.availableReminderTimes).toEqual([1440, 60, 10]);
    expect(start.reminderTimes).toEqual([1440, 60, 10]);
    expect(start.groupDigest).toBe('instant');
    const saved = await mock.updatePreferences({
      reminderTimes: [10, 1440],
      groupDigest: 'weekly',
    });
    expect(saved.reminderTimes).toEqual([1440, 10]);
    expect(saved.groupDigest).toBe('weekly');
    expect((await mock.updatePreferences({ reminderTimes: [] })).reminderTimes).toEqual([]);
  });

  it('refuses a lead time it does not offer', async () => {
    const mock = createMockNotificationsApi([]);
    const error = await mock.updatePreferences({ reminderTimes: [30] }).catch((e: unknown) => e);
    expect(isApiError(error) && error.fieldErrors[0]?.field).toBe('reminderTimes');
    expect((await mock.preferences()).reminderTimes).toEqual([1440, 60, 10]);
  });
});

describe('session reminders and the group digest (desktop)', () => {
  it('shows a chip for each lead time the API offers, on as saved', async () => {
    stubPushBrowser('granted', 'granted');
    api.preferences.mockResolvedValue(
      preferences({ availableReminderTimes: [2880, 30, 10], reminderTimes: [2880] }),
    );
    renderSection();
    await screen.findByRole('button', { name: '48 hours before' });
    expect(pressed('48 hours before')).toBe('true');
    expect(pressed('30 minutes before')).toBe('false');
    expect(pressed('10 minutes before')).toBe('false');
    expect(screen.queryByRole('button', { name: '24 hours before' })).toBeNull();
  });

  it('saves a chip to the account and says so', async () => {
    stubPushBrowser('granted', 'granted');
    renderSection();
    const tenMinutes = await screen.findByRole('button', { name: '10 minutes before' });
    expect(tenMinutes.getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(tenMinutes);
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({ reminderTimes: [1440, 60, 10] }),
    );
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Changes saved' }),
      ),
    );
    expect(pressed('10 minutes before')).toBe('true');
  });

  it('puts a chip back when saving fails', async () => {
    stubPushBrowser('granted', 'granted');
    const fail = refusedSave();
    renderSection();
    const day = await screen.findByRole('button', { name: '24 hours before' });
    fireEvent.click(day);
    await waitFor(() => expect(pressed('24 hours before')).toBe('false'));
    fail();
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t save that' }),
      ),
    );
    expect(pressed('24 hours before')).toBe('true');
    expect(notifySuccess).not.toHaveBeenCalled();
  });

  it('allows turning every reminder off, and says what that means', async () => {
    stubPushBrowser('granted', 'granted');
    api.preferences.mockResolvedValue(preferences({ reminderTimes: [60] }));
    renderSection();
    fireEvent.click(await screen.findByRole('button', { name: '1 hour before' }));
    await waitFor(() => expect(api.updatePreferences).toHaveBeenCalledWith({ reminderTimes: [] }));
    expect(
      await screen.findByText('No session reminders. You won’t be reminded before your sessions.'),
    ).toBeTruthy();
  });

  it('shows no chips when StudiPod sends no session reminders', async () => {
    stubPushBrowser('granted', 'granted');
    api.preferences.mockResolvedValue(
      preferences({ availableReminderTimes: [], reminderTimes: [] }),
    );
    renderSection();
    expect(
      await screen.findByText('StudiPod isn’t sending session reminders right now.'),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: /before$/ })).toBeNull();
  });

  it('saves the email digest to the account', async () => {
    stubPushBrowser('granted', 'granted');
    renderSection();
    await screen.findByRole('button', { name: '24 hours before' });
    const digest = screen.getByLabelText('Email digest') as HTMLSelectElement;
    expect(digest.value).toBe('daily');
    expect(digest.disabled).toBe(false);
    expect(screen.getByRole('option', { name: 'Daily at 8:00 AM' })).toBeTruthy();
    fireEvent.change(digest, { target: { value: 'weekly' } });
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({ groupDigest: 'weekly' }),
    );
    await waitFor(() => expect(digest.value).toBe('weekly'));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Changes saved' }),
      ),
    );
  });

  it('turns the digest off, with the reason, while group emails are off', async () => {
    stubPushBrowser('granted', 'granted');
    api.preferences.mockResolvedValue(withGroup('groups', { email: false }));
    renderSection();
    await screen.findByRole('button', { name: '24 hours before' });
    const digest = screen.getByLabelText('Email digest') as HTMLSelectElement;
    expect(digest.disabled).toBe(true);
    const note = screen.getByText('Turn on email for group updates to choose a digest.');
    expect(digest.getAttribute('aria-describedby')).toBe(note.id);
  });
});

describe('session reminders and the group digest (phones, 390px)', () => {
  beforeEach(() => {
    globalThis.__mediaMatches = false;
    window.innerWidth = 390;
  });

  afterEach(() => {
    window.innerWidth = 1024;
  });

  it('sums up the saved reminders and digest in the list', async () => {
    stubPushBrowser('granted', 'granted');
    api.preferences.mockResolvedValue(
      preferences({ reminderTimes: [1440, 10], groupDigest: 'weekly' }),
    );
    const view = renderSection();
    const reminders = await screen.findByRole('link', { name: /^Session reminders/ });
    expect(reminders.textContent).toContain('24 h and 10 min before · all channels');
    expect(screen.getByRole('link', { name: /^Group updates/ }).textContent).toContain(
      'In-app, push · weekly email digest',
    );
    view.unmount();

    api.preferences.mockResolvedValue(preferences({ reminderTimes: [] }));
    renderSection();
    const none = await screen.findByRole('link', { name: /^Session reminders/ });
    expect(none.textContent).toContain('No reminders');
  });

  it('saves a lead time from the reminders page', async () => {
    stubPushBrowser('granted', 'granted');
    searchParams = 'row=sessionReminders';
    renderSection();
    const tenMinutes = (await screen.findByLabelText('10 minutes before')) as HTMLInputElement;
    expect(tenMinutes.checked).toBe(false);
    fireEvent.click(tenMinutes);
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({ reminderTimes: [1440, 60, 10] }),
    );
    await waitFor(() =>
      expect((screen.getByLabelText('10 minutes before') as HTMLInputElement).checked).toBe(true),
    );
  });

  it('shows the none-chosen line on the reminders page', async () => {
    stubPushBrowser('granted', 'granted');
    searchParams = 'row=sessionReminders';
    api.preferences.mockResolvedValue(preferences({ reminderTimes: [] }));
    renderSection();
    expect(
      await screen.findByText('No session reminders. You won’t be reminded before your sessions.'),
    ).toBeTruthy();
  });

  it('saves the digest from the group updates page, and turns it off without email', async () => {
    stubPushBrowser('granted', 'granted');
    searchParams = 'row=groupUpdates';
    const view = renderSection();
    const digest = (await screen.findByLabelText('Email digest')) as HTMLSelectElement;
    fireEvent.change(digest, { target: { value: 'instant' } });
    await waitFor(() =>
      expect(api.updatePreferences).toHaveBeenCalledWith({ groupDigest: 'instant' }),
    );
    view.unmount();

    api.preferences.mockResolvedValue(withGroup('groups', { email: false }));
    renderSection();
    const off = (await screen.findByLabelText('Email digest')) as HTMLSelectElement;
    expect(off.disabled).toBe(true);
    expect(screen.getByText('Turn on email for group updates to choose a digest.')).toBeTruthy();
  });
});
