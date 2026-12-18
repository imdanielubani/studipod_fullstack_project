import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  NotificationPreferences,
  NotificationsApi,
  NotificationView,
} from '@/features/notifications/api';
import { createHttpNotificationsApi } from '@/features/notifications/api/http-notifications-api';
import {
  NotificationsLive,
  PUSH_RENEWED_MESSAGE,
  PUSH_RESYNC_DELAY_MS,
  resetPushResync,
} from '@/features/notifications/components/notifications-live';
import { PushChannelCard } from '@/features/notifications/components/push-channel';
import { useBrowserPush } from '@/features/notifications/hooks/use-browser-push';
import { appBadgeCount, canBadgeApp, showAppBadge } from '@/features/notifications/lib/app-badge';
import { leaveThisDevice } from '@/features/notifications/lib/leave-device';
import { useNotificationsBadge } from '@/features/notifications/lib/notifications-badge';
import { isAlreadyShown, popupFor } from '@/features/notifications/lib/popup';
import {
  isPushRestorePending,
  resetPushRestore,
  usePushRestore,
} from '@/features/notifications/lib/push-restore';
import {
  forgetThisBrowserPush,
  NoPushSubscriptionError,
  PUSH_KEY_CACHE,
  PUSH_KEY_PATH,
  rememberPushKey,
  restorePush,
  resyncPush,
  sendTestPush,
} from '@/features/notifications/lib/web-push';
import { messages } from '@/i18n/messages';
import { ApiError } from '@/lib/api/api-error';
import { dispatchRealtime } from '@/lib/realtime/realtime-hub';
import { useSessionStore } from '@/stores/session-store';

const notifySuccess = vi.fn();
const notifyError = vi.fn();
const notifyInfo = vi.fn();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: unknown) => notifySuccess(content),
    error: (content: unknown) => notifyError(content),
    info: (content: unknown) => notifyInfo(content),
    dismiss: vi.fn(),
  },
}));

const routerPush = vi.fn();
let pathname = '/home';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn(), back: vi.fn() }),
  usePathname: () => pathname,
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
  loadNotificationsApi: () => Promise.resolve(api),
}));

const PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const ENDPOINT = 'https://push.example.com/abc';

const PREFERENCES: NotificationPreferences = {
  groups: [],
  quietHours: null,
  push: { isAvailable: true, publicKey: PUBLIC_KEY },
  reminderTimes: [1440, 60, 10],
  availableReminderTimes: [1440, 60, 10],
  groupDigest: 'instant',
};

function notification(overrides: Partial<NotificationView> = {}): NotificationView {
  return {
    id: 'n-1',
    type: 'session.reminder',
    title: 'Your session is coming up',
    body: 'Pharmacology with Daniel Ubani starts at 18:00.',
    href: '/sessions',
    isUnread: true,
    createdAt: '2026-12-16T10:00:00.000Z',
    actor: null,
    ...overrides,
  };
}

/** A browser with a service worker, the Push API and notifications. */
function stubPushBrowser({
  permission = 'granted' as NotificationPermission,
  isSubscribed = true,
} = {}) {
  const subscription = {
    endpoint: ENDPOINT,
    toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }),
    unsubscribe: vi.fn(async () => true),
  };
  const pushManager = {
    getSubscription: vi.fn(async () => (isSubscribed ? subscription : null)),
    subscribe: vi.fn(async () => subscription),
  };
  const worker = new EventTarget();
  Object.assign(worker, { getRegistration: vi.fn(async () => ({ pushManager })) });
  vi.stubGlobal('Notification', { permission, requestPermission: vi.fn() });
  vi.stubGlobal('PushManager', function PushManager() {});
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: worker });
  return { subscription, pushManager, worker };
}

function setCandidate() {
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

const badgeNavigator = () => ({
  setAppBadge: vi.fn(async () => undefined),
  clearAppBadge: vi.fn(async () => undefined),
});

beforeEach(() => {
  pathname = '/home';
  for (const fn of Object.values(api)) fn.mockReset();
  api.subscribePush.mockResolvedValue({ id: 'push-1' });
  api.unsubscribePush.mockResolvedValue(undefined);
  api.preferences.mockResolvedValue(PREFERENCES);
  notifySuccess.mockClear();
  notifyError.mockClear();
  notifyInfo.mockClear();
  routerPush.mockClear();
  resetPushResync();
  useNotificationsBadge.setState({ unreadCount: null });
  setCandidate();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(navigator, 'setAppBadge');
  Reflect.deleteProperty(navigator, 'clearAppBadge');
});

describe('app icon badge', () => {
  it('shows the unread count, capped, and clears at zero or unknown', async () => {
    expect(appBadgeCount(3)).toBe(3);
    expect(appBadgeCount(250)).toBe(99);
    expect(appBadgeCount(0)).toBeNull();
    expect(appBadgeCount(null)).toBeNull();
    const nav = badgeNavigator();
    await showAppBadge(4, nav);
    expect(nav.setAppBadge).toHaveBeenCalledWith(4);
    await showAppBadge(0, nav);
    expect(nav.clearAppBadge).toHaveBeenCalledTimes(1);
  });

  it('does nothing where the browser has no Badging API, and never throws', async () => {
    expect(canBadgeApp({})).toBe(false);
    await expect(showAppBadge(2, {})).resolves.toBeUndefined();
    const refusing = {
      setAppBadge: vi.fn(async () => Promise.reject(new Error('not allowed'))),
      clearAppBadge: vi.fn(async () => undefined),
    };
    await expect(showAppBadge(2, refusing)).resolves.toBeUndefined();
  });
});

describe('in-app pop-up rules', () => {
  it('shows a new unread notification with its title, text and link', () => {
    expect(popupFor(notification(), { pathname: '/home', isVisible: true })).toEqual({
      id: 'n-1',
      title: 'Your session is coming up',
      body: 'Pharmacology with Daniel Ubani starts at 18:00.',
      href: '/sessions',
    });
  });

  it('stays quiet in a hidden tab, for read ones, and for links off this site', () => {
    expect(popupFor(notification(), { pathname: '/home', isVisible: false })).toBeNull();
    expect(
      popupFor(notification({ isUnread: false }), { pathname: '/home', isVisible: true }),
    ).toBeNull();
    expect(
      popupFor(notification({ href: 'https://evil.example' }), {
        pathname: '/home',
        isVisible: true,
      }),
    ).toBeNull();
    expect(popupFor(undefined, { pathname: '/home', isVisible: true })).toBeNull();
  });

  it('skips a message in the conversation already open, and the Notifications page', () => {
    expect(isAlreadyShown('/messages/c1', '/messages/c1')).toBe(true);
    expect(isAlreadyShown('/messages/c2', '/messages/c1')).toBe(false);
    expect(isAlreadyShown('/notifications', '/sessions')).toBe(true);
    expect(isAlreadyShown('/home', '/messages/c1')).toBe(false);
  });
});

describe('web push on this device', () => {
  it('forgets this browser on log out: the API and the browser both drop it', async () => {
    const { subscription } = stubPushBrowser();
    await forgetThisBrowserPush(api);
    expect(api.unsubscribePush).toHaveBeenCalledWith(ENDPOINT);
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it('still drops it in the browser when the API call fails, and never throws', async () => {
    const { subscription } = stubPushBrowser();
    api.unsubscribePush.mockRejectedValue(new Error('offline'));
    await expect(forgetThisBrowserPush(api)).resolves.toBeUndefined();
    expect(subscription.unsubscribe).toHaveBeenCalled();
  });

  it('does nothing without a subscription or push', async () => {
    stubPushBrowser({ isSubscribed: false });
    await forgetThisBrowserPush(api);
    expect(api.unsubscribePush).not.toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    await expect(forgetThisBrowserPush(api)).resolves.toBeUndefined();
  });

  it('sends the test notification to this browser only', async () => {
    stubPushBrowser();
    api.sendTestPush.mockResolvedValue({ sent: 1 });
    await expect(sendTestPush(api)).resolves.toEqual({ sent: 1 });
    expect(api.sendTestPush).toHaveBeenCalledWith(ENDPOINT);
    stubPushBrowser({ isSubscribed: false });
    await expect(sendTestPush(api)).rejects.toBeInstanceOf(NoPushSubscriptionError);
  });

  it('sends the subscription again only when permission is granted', async () => {
    stubPushBrowser();
    await expect(resyncPush(api)).resolves.toBe(true);
    expect(api.subscribePush).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    stubPushBrowser({ permission: 'default' });
    await expect(resyncPush(api)).resolves.toBe(false);
  });

  it('keeps the public key where the service worker can renew the subscription', async () => {
    const put = vi.fn(async () => undefined);
    vi.stubGlobal('caches', { open: vi.fn(async () => ({ put })) });
    await rememberPushKey(PUBLIC_KEY);
    expect(put).toHaveBeenCalledWith(PUSH_KEY_PATH, expect.any(Response));
    const response = (put.mock.calls[0] as unknown as [string, Response])[1];
    expect(await response.text()).toBe(PUBLIC_KEY);
    expect(PUSH_KEY_CACHE).toBe('studipod-push');
  });

  it('sends POST /notifications/push-subscriptions/test with the endpoint', async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ data: { sent: 1 } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const http = createHttpNotificationsApi('https://api.example.test/v1');
    await expect(http.sendTestPush(ENDPOINT)).resolves.toEqual({ sent: 1 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.test/v1/notifications/push-subscriptions/test');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ endpoint: ENDPOINT });
  });
});

describe('leaving this device on log out', () => {
  it('removes push and the app badge first', async () => {
    const { subscription } = stubPushBrowser();
    const nav = badgeNavigator();
    Object.assign(navigator, nav);
    await leaveThisDevice();
    expect(api.unsubscribePush).toHaveBeenCalledWith(ENDPOINT);
    expect(subscription.unsubscribe).toHaveBeenCalled();
    expect(nav.clearAppBadge).toHaveBeenCalled();
  });

  it('never waits longer than its limit', async () => {
    stubPushBrowser();
    api.unsubscribePush.mockImplementation(() => new Promise(() => undefined));
    const { subscription } = stubPushBrowser();
    subscription.unsubscribe.mockImplementation(() => new Promise(() => undefined));
    const started = Date.now();
    await leaveThisDevice(50);
    expect(Date.now() - started).toBeLessThan(1_000);
  });
});

describe('Send a test notification (Settings › Notifications)', () => {
  function Card() {
    const push = useBrowserPush();
    return <PushChannelCard preferences={PREFERENCES} push={push} />;
  }

  it('sends it and confirms', async () => {
    stubPushBrowser();
    api.sendTestPush.mockResolvedValue({ sent: 1 });
    render(<Card />, { wrapper: Providers });
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test notification' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Test notification sent' }),
      ),
    );
    expect(api.sendTestPush).toHaveBeenCalledWith(ENDPOINT);
  });

  it('sends this browser again when the API forgot it, then tests', async () => {
    stubPushBrowser();
    api.sendTestPush
      .mockRejectedValueOnce(
        new ApiError({ status: 404, code: 'notifications.push_no_device', message: 'gone' }),
      )
      .mockResolvedValueOnce({ sent: 1 });
    render(<Card />, { wrapper: Providers });
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test notification' }));
    await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
    expect(api.subscribePush).toHaveBeenCalled();
    expect(api.sendTestPush).toHaveBeenCalledTimes(2);
  });

  it('explains when it fails', async () => {
    stubPushBrowser();
    api.sendTestPush.mockRejectedValue(
      new ApiError({ status: 502, code: 'notifications.push_test_failed', message: 'down' }),
    );
    render(<Card />, { wrapper: Providers });
    fireEvent.click(await screen.findByRole('button', { name: 'Send a test notification' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'We couldn’t send a test notification',
          description: 'Try again in a moment.',
        }),
      ),
    );
  });

  it('is only offered while push is on in this browser', async () => {
    stubPushBrowser({ isSubscribed: false });
    render(<Card />, { wrapper: Providers });
    expect(await screen.findByRole('button', { name: 'Turn on' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send a test notification' })).toBeNull();
  });
});

describe('NotificationsLive', () => {
  const renderLive = () => render(<NotificationsLive />, { wrapper: Providers });

  it('pops up a notification that arrives while the app is on screen; Open goes to it', async () => {
    api.list.mockResolvedValue({
      items: [notification()],
      nextCursor: null,
      unreadCount: 1,
    });
    renderLive();
    act(() => dispatchRealtime('notification:created', { id: 'n-1', unreadCount: 1 }));
    await waitFor(() =>
      expect(notifyInfo).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'notification-n-1',
          title: 'Your session is coming up',
          description: 'Pharmacology with Daniel Ubani starts at 18:00.',
          action: expect.objectContaining({ label: 'Open' }),
        }),
      ),
    );
    const [content] = notifyInfo.mock.calls[0] as unknown as [{ action: { onClick: () => void } }];
    content.action.onClick();
    expect(routerPush).toHaveBeenCalledWith('/sessions');
  });

  it('stays quiet for a message in the conversation already open', async () => {
    pathname = '/messages/c1';
    api.list.mockResolvedValue({
      items: [notification({ type: 'message.received', href: '/messages/c1' })],
      nextCursor: null,
      unreadCount: 1,
    });
    renderLive();
    act(() => dispatchRealtime('notification:created', { id: 'n-1', unreadCount: 1 }));
    await waitFor(() => expect(api.list).toHaveBeenCalled());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(notifyInfo).not.toHaveBeenCalled();
  });

  it('stays quiet while the tab is hidden', async () => {
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    renderLive();
    act(() => dispatchRealtime('notification:created', { id: 'n-1', unreadCount: 1 }));
    expect(api.list).not.toHaveBeenCalled();
    visibility.mockRestore();
  });

  it('puts the unread count on the app icon as it changes', async () => {
    const nav = badgeNavigator();
    Object.assign(navigator, nav);
    renderLive();
    act(() => useNotificationsBadge.setState({ unreadCount: 3 }));
    await waitFor(() => expect(nav.setAppBadge).toHaveBeenCalledWith(3));
    act(() => useNotificationsBadge.setState({ unreadCount: 0 }));
    await waitFor(() => expect(nav.clearAppBadge).toHaveBeenCalled());
  });

  it('sends this browser’s subscription again shortly after the app opens, once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    stubPushBrowser();
    const put = vi.fn(async () => undefined);
    vi.stubGlobal('caches', { open: vi.fn(async () => ({ put })) });
    const first = renderLive();
    expect(api.subscribePush).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUSH_RESYNC_DELAY_MS + 10);
    });
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(put).toHaveBeenCalledWith(PUSH_KEY_PATH, expect.any(Response)));
    first.unmount();

    // Opening again soon after (a reload, another tab) doesn't send it again.
    renderLive();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PUSH_RESYNC_DELAY_MS + 10);
    });
    expect(api.subscribePush).toHaveBeenCalledTimes(1);
  });

  it('sends it straight away when the service worker renewed it', async () => {
    const { worker } = stubPushBrowser();
    vi.stubGlobal('caches', { open: vi.fn(async () => ({ put: vi.fn() })) });
    renderLive();
    act(() => {
      worker.dispatchEvent(
        Object.assign(new Event('message'), { data: { type: PUSH_RENEWED_MESSAGE } }),
      );
    });
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalledTimes(1));
  });
});

describe('log out hook', () => {
  it('removes push from this device before the session ends', async () => {
    const order: string[] = [];
    vi.resetModules();
    vi.doMock('@/features/notifications/lib/leave-device', () => ({
      leaveThisDevice: vi.fn(async () => {
        order.push('leave');
      }),
    }));
    vi.doMock('@/features/authentication/api', () => ({
      loadAuthApi: async () => ({
        logOut: async () => {
          order.push('log-out');
        },
      }),
    }));
    const { useLogOut } = await import('@/features/authentication/hooks/use-log-out');
    const { result } = renderHook(() => useLogOut());
    await act(async () => {
      await result.current.logOut({ allDevices: false });
    });
    expect(order).toEqual(['leave', 'log-out']);
    vi.doUnmock('@/features/notifications/lib/leave-device');
    vi.doUnmock('@/features/authentication/api');
  });
});

describe('logging out other devices keeps push here', () => {
  it('sends this browser’s subscription again afterwards', async () => {
    stubPushBrowser();
    vi.resetModules();
    vi.doMock('@/features/settings/api/account', async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      loadAccountApi: async () => ({ logOutOtherDevices: async () => ({ ended: 2 }) }),
    }));
    vi.doMock('@/features/notifications/api', async (importOriginal) => ({
      ...(await importOriginal<Record<string, unknown>>()),
      loadNotificationsApi: () => Promise.resolve(api),
    }));
    const { useLogOutOtherDevices } = await import('@/features/settings/hooks/use-account');
    const { result } = renderHook(() => useLogOutOtherDevices(), { wrapper: Providers });
    await act(async () => {
      await result.current.mutateAsync();
    });
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalledTimes(1));
    vi.doUnmock('@/features/settings/api/account');
    vi.doUnmock('@/features/notifications/api');
  });
});

describe('push comes back after signing in', () => {
  const key = vi.fn(async (): Promise<string | null> => PUBLIC_KEY);
  beforeEach(() => {
    key.mockClear();
    resetPushRestore();
  });

  it('subscribes without asking where notifications are already allowed', async () => {
    const { pushManager } = stubPushBrowser({ isSubscribed: false });
    await expect(restorePush(api, key)).resolves.toBe('subscribed');
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(api.subscribePush).toHaveBeenCalledWith({
      endpoint: ENDPOINT,
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
  });

  it('never asks or subscribes where permission is not granted', async () => {
    for (const permission of ['default', 'denied'] as const) {
      const { pushManager } = stubPushBrowser({ permission, isSubscribed: false });
      await expect(restorePush(api, key)).resolves.toBe('notAllowed');
      expect(pushManager.subscribe).not.toHaveBeenCalled();
      expect(Notification.requestPermission).not.toHaveBeenCalled();
    }
    expect(api.subscribePush).not.toHaveBeenCalled();
  });

  it('leaves an existing subscription to the start-up re-send', async () => {
    const { pushManager } = stubPushBrowser({ isSubscribed: true });
    await expect(restorePush(api, key)).resolves.toBe('hasSubscription');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(key).not.toHaveBeenCalled();
  });

  it('does nothing when push is off on the API, or without push in this browser', async () => {
    const { pushManager } = stubPushBrowser({ isSubscribed: false });
    key.mockResolvedValueOnce(null);
    await expect(restorePush(api, key)).resolves.toBe('unavailable');
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'serviceWorker');
    await expect(restorePush(api, key)).resolves.toBe('unsupported');
  });

  it('reports a failure from the browser or the API, never throwing', async () => {
    const { pushManager } = stubPushBrowser({ isSubscribed: false });
    pushManager.subscribe.mockRejectedValueOnce(new Error('push service down'));
    await expect(restorePush(api, key)).resolves.toBe('failed');
    api.subscribePush.mockRejectedValueOnce(new Error('offline'));
    await expect(restorePush(api, key)).resolves.toBe('failed');
  });

  it('holds the banner only while a restore is due where permission is granted', () => {
    expect(isPushRestorePending('c1', null, true)).toBe(true);
    expect(isPushRestorePending('c1', 'c1', true)).toBe(false);
    // Someone else signed in after the last restore: wait for theirs.
    expect(isPushRestorePending('c2', 'c1', true)).toBe(true);
    expect(isPushRestorePending('c1', null, false)).toBe(false);
    expect(isPushRestorePending(undefined, null, true)).toBe(false);
  });

  it('NotificationsLive subscribes straight away on sign-in, then settles for the banner', async () => {
    const { pushManager } = stubPushBrowser({ isSubscribed: false });
    vi.stubGlobal('caches', { open: vi.fn(async () => ({ put: vi.fn() })) });
    render(<NotificationsLive />, { wrapper: Providers });
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalledTimes(1));
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(Notification.requestPermission).not.toHaveBeenCalled();
    await waitFor(() => expect(usePushRestore.getState().settledFor).toBe('c1'));
  });

  it('runs again for the next sign-in after log out, for whoever signs in here', async () => {
    let isSubscribed = false;
    const { pushManager } = stubPushBrowser({ isSubscribed: false });
    pushManager.getSubscription.mockImplementation(async () =>
      isSubscribed ? ({ endpoint: ENDPOINT } as never) : null,
    );
    pushManager.subscribe.mockImplementation(async () => {
      isSubscribed = true;
      return {
        endpoint: ENDPOINT,
        toJSON: () => ({ endpoint: ENDPOINT, keys: { p256dh: 'p256dh-key', auth: 'auth-key' } }),
        unsubscribe: vi.fn(async () => true),
      };
    });
    vi.stubGlobal('caches', { open: vi.fn(async () => ({ put: vi.fn() })) });
    render(<NotificationsLive />, { wrapper: Providers });
    await waitFor(() => expect(usePushRestore.getState().settledFor).toBe('c1'));
    expect(api.subscribePush).toHaveBeenCalledTimes(1);

    // Log out removed the subscription; another candidate signs in on this browser.
    isSubscribed = false;
    act(() => useSessionStore.setState({ session: null }));
    expect(usePushRestore.getState().settledFor).toBeNull();
    act(() => {
      setCandidate();
      const session = useSessionStore.getState().session;
      if (!session) throw new Error('no session');
      useSessionStore.setState({
        session: { ...session, candidate: { ...session.candidate, id: 'c2' } },
      });
    });
    await waitFor(() => expect(usePushRestore.getState().settledFor).toBe('c2'));
    expect(api.subscribePush).toHaveBeenCalledTimes(2);
  });
});
