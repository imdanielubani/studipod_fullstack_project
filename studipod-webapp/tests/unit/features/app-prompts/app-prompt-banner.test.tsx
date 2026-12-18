import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppPromptBanner } from '@/features/app-prompts/components/app-prompt-banner';
import {
  captureInstallPrompt,
  resetInstallCapture,
} from '@/features/app-prompts/lib/install-state';
import {
  dismissedKey,
  legacyMemoryKey,
  parseDismissed,
  type Dismissed,
} from '@/features/app-prompts/lib/prompt-memory';
import { resetPromptStore } from '@/features/app-prompts/lib/prompt-store';
import type { NotificationPreferences, NotificationsApi } from '@/features/notifications/api';
import {
  NotificationsLive,
  resetPushResync,
} from '@/features/notifications/components/notifications-live';
import type { UpcomingSession } from '@/features/sessions/lib/sample-sessions';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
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

let pathname = '/home';
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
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
  notificationsSource: () => 'http',
  loadNotificationsApi: () => Promise.resolve(api),
}));

const conversations = vi.fn(async () => ({ items: [] as unknown[] }));
vi.mock('@/features/messaging/hooks/use-messages', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  messagesApi: async () => ({ conversations }),
}));

const PUBLIC_KEY =
  'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';

const UA = {
  desktopChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iPhoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
};

function preferences(isAvailable = true): NotificationPreferences {
  return {
    groups: [],
    quietHours: null,
    push: { isAvailable, publicKey: isAvailable ? PUBLIC_KEY : null },
    reminderTimes: [],
    availableReminderTimes: [],
    groupDigest: 'instant',
  };
}

type PushSetup = {
  permission: NotificationPermission;
  answer?: NotificationPermission;
  isSubscribed?: boolean;
  failSubscribe?: boolean;
};

/** A browser with a service worker, the Push API and notifications. */
function stubPushBrowser({
  permission,
  answer = permission,
  isSubscribed,
  failSubscribe,
}: PushSetup) {
  const subscription = {
    endpoint: 'https://push.example.com/abc',
    toJSON: () => ({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    }),
    unsubscribe: vi.fn(async () => true),
  };
  let current: typeof subscription | null = isSubscribed ? subscription : null;
  const pushManager = {
    getSubscription: vi.fn(async () => current),
    subscribe: vi.fn(async () => {
      if (failSubscribe) throw new Error('push service down');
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
    value: Object.assign(new EventTarget(), {
      getRegistration: vi.fn(async () => ({ pushManager })),
    }),
  });
  return { notification, pushManager };
}

let isInstalled = false;
const realMatchMedia = window.matchMedia;

function setUserAgent(userAgent: string, maxTouchPoints = 0) {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: maxTouchPoints });
}

/** What Not now put away earlier in this visit (session storage). */
function seedDismissed(dismissed: Dismissed) {
  window.sessionStorage.setItem(dismissedKey('c1'), JSON.stringify(dismissed));
}

function storedDismissed(): Dismissed {
  return parseDismissed(window.sessionStorage.getItem(dismissedKey('c1')));
}

/** Opening the app again: a new tab or launch starts with empty session storage. */
function reopenApp() {
  window.sessionStorage.clear();
  resetPromptStore();
}

function setBookedSession(hasOne: boolean) {
  const upcoming = hasOne ? [{ id: 's1', status: 'confirmed' } as unknown as UpcomingSession] : [];
  useSessionsStore.setState({ upcoming, history: [] });
}

function setCandidate(onboardingCompleted = true) {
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
        onboardingCompleted,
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

const renderBanner = (isHeld = false) =>
  render(<AppPromptBanner isHeld={isHeld} />, { wrapper: Providers });

/** Lets the preference request and the browser checks settle, then looks. */
async function settle() {
  await waitFor(() => expect(api.preferences).toHaveBeenCalled());
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
}

const pushRegion = () => screen.queryByRole('region', { name: 'Turn on notifications' });

function dispatchInstallPrompt(outcome: 'accepted' | 'dismissed') {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome, platform: 'web' }) });
  act(() => {
    window.dispatchEvent(event);
  });
  return prompt;
}

beforeEach(() => {
  pathname = '/home';
  isInstalled = false;
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetPromptStore();
  resetInstallCapture();
  captureInstallPrompt();
  for (const fn of Object.values(api)) fn.mockReset();
  api.preferences.mockResolvedValue(preferences());
  api.subscribePush.mockResolvedValue({ id: 'push-1' });
  conversations.mockReset();
  conversations.mockResolvedValue({ items: [] });
  notifySuccess.mockClear();
  notifyError.mockClear();
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('display-mode') ? isInstalled : false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }) as unknown as MediaQueryList;
  setUserAgent(UA.desktopChrome);
  setCandidate();
  setBookedSession(true);
  stubPushBrowser({ permission: 'default', answer: 'granted' });
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
  Reflect.deleteProperty(navigator, 'userAgent');
  Reflect.deleteProperty(navigator, 'maxTouchPoints');
  resetInstallCapture();
});

describe('push banner: when it shows', () => {
  it('shows in a browser tab straight away, without taking focus', async () => {
    renderBanner();
    const region = await screen.findByRole('region', { name: 'Turn on notifications' });
    expect(region.textContent).toContain(
      'Get told when a partner messages you or a session is about to start.',
    );
    expect(screen.getByRole('button', { name: 'Turn on' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
    expect(region.textContent).not.toContain('—');
  });

  it('shows on the very first open, with no conversation or session yet', async () => {
    reopenApp();
    setBookedSession(false);
    renderBanner();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(conversations).not.toHaveBeenCalled();
  });

  it('shows in the installed app from the first open', async () => {
    isInstalled = true;
    setBookedSession(false);
    renderBanner();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(conversations).not.toHaveBeenCalled();
  });

  it.each([
    ['on', () => stubPushBrowser({ permission: 'granted', isSubscribed: true })],
    ['blocked', () => stubPushBrowser({ permission: 'denied' })],
    ['unsupported', () => Reflect.deleteProperty(navigator, 'serviceWorker')],
    ['not set up', () => api.preferences.mockResolvedValue(preferences(false))],
  ])('never shows when push is %s', async (_state, arrange) => {
    arrange();
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
  });

  it('never shows in Settings › Notifications (Turn on is right there)', async () => {
    pathname = '/settings/notifications';
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
  });

  it('never shows on onboarding, or before onboarding is finished', async () => {
    pathname = '/onboarding';
    const first = renderBanner();
    await settle();
    expect(screen.queryByRole('region')).toBeNull();
    first.unmount();

    pathname = '/help';
    setCandidate(false);
    renderBanner();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.queryByRole('region')).toBeNull();
    expect(api.preferences).toHaveBeenCalledTimes(1);
  });

  it('shows alongside the other shell banners, and waits only while offline', async () => {
    renderBanner(true);
    await settle();
    expect(pushRegion()).toBeNull();
  });

  it('waits while a popup is open', async () => {
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    document.body.append(dialog);
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
    act(() => dialog.removeAttribute('open'));
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    dialog.remove();
  });

  it('ignores the day-based Not now memory of older versions, and removes it', async () => {
    window.localStorage.setItem(
      legacyMemoryKey('c1'),
      JSON.stringify({ firstSeenAt: 1, push: { count: 3, lastAt: Date.now() }, install: {} }),
    );
    renderBanner();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(window.localStorage.getItem(legacyMemoryKey('c1'))).toBeNull();
  });
});

describe('push banner: Not now and close', () => {
  it('hides it for the rest of this visit, even after a reload', async () => {
    const view = renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    expect(storedDismissed()).toEqual({ push: true, install: false });
    view.unmount();

    // A reload keeps this visit's session storage.
    resetPromptStore();
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
  });

  it('comes back the next time the app opens, however often it was put away', async () => {
    for (let visit = 0; visit < 4; visit += 1) {
      reopenApp();
      const view = renderBanner();
      fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
      await waitFor(() => expect(pushRegion()).toBeNull());
      view.unmount();
    }
    reopenApp();
    renderBanner();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
  });

  it('has a close button that works like Not now', async () => {
    renderBanner();
    const region = await screen.findByRole('region', { name: 'Turn on notifications' });
    const close = within(region).getByRole('button', { name: 'Close' });
    expect(close.getAttribute('aria-describedby')).toBe('app-prompt-push-title');
    fireEvent.click(close);
    await waitFor(() => expect(pushRegion()).toBeNull());
    expect(storedDismissed().push).toBe(true);
  });
});

describe('push banner: Turn on', () => {
  it('turns push on: a success toast, the banner goes', async () => {
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalled());
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Notifications are on' }),
      ),
    );
    await waitFor(() => expect(pushRegion()).toBeNull());
  });

  it('explains how to allow notifications when the browser blocks them', async () => {
    stubPushBrowser({ permission: 'default', answer: 'denied' });
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    const help = await screen.findByRole('region', { name: 'Notifications are blocked' });
    // Desktop Chrome's own steps.
    expect(help.querySelector('[data-blocked-help="desktopChromium"]')).not.toBeNull();
    expect(help.textContent).toContain('Select the icon beside the address, then Site settings.');
    expect(help.textContent).toContain('Then choose Turn on in Settings › Notifications.');
    expect(help.textContent).not.toContain('—');
    expect(screen.getByRole('link', { name: 'Notification settings' }).getAttribute('href')).toBe(
      '/settings/notifications',
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Got it' })),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  it.each([
    [UA.androidChrome, 0, 'Tap the icon beside the address, then Permissions.'],
    [UA.firefox, 0, 'Next to Send notifications, remove Blocked'],
    [UA.macSafari, 0, 'Safari › Settings › Websites › Notifications'],
  ])('gives the steps for this browser (%s)', async (userAgent, touchPoints, step) => {
    setUserAgent(userAgent, touchPoints);
    stubPushBrowser({ permission: 'default', answer: 'denied' });
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    const help = await screen.findByRole('region', { name: 'Notifications are blocked' });
    expect(help.textContent).toContain(step);
    fireEvent.click(within(help).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  it('treats a closed browser prompt like Not now', async () => {
    stubPushBrowser({ permission: 'default', answer: 'default' });
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    expect(storedDismissed().push).toBe(true);
    expect(notifyError).not.toHaveBeenCalled();
  });

  it('shows an error toast and stays when subscribing fails', async () => {
    stubPushBrowser({ permission: 'default', answer: 'granted', failSubscribe: true });
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t turn on notifications' }),
      ),
    );
    expect(pushRegion()).toBeTruthy();
  });
});

describe('install banner', () => {
  it('shows together with the push banner, then Install shows the browser prompt', async () => {
    renderBanner();
    await screen.findByRole('region', { name: 'Turn on notifications' });
    const prompt = dispatchInstallPrompt('dismissed');
    const region = await screen.findByRole('region', { name: 'Install StudiPod' });
    expect(region.textContent).toContain(
      'Open StudiPod from your home screen and get notifications.',
    );
    expect(pushRegion()).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    // Dismissing the browser prompt counts as Not now for install only; push stays.
    await waitFor(() => expect(storedDismissed()).toEqual({ push: false, install: true }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull(),
    );
    expect(pushRegion()).toBeTruthy();
  });

  it('asks for notifications straight away once installed, even after Not now', async () => {
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    dispatchInstallPrompt('accepted');
    fireEvent.click(await screen.findByRole('button', { name: 'Install' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull(),
    );
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(storedDismissed().push).toBe(false);
  });

  it('thanks the candidate once installed', async () => {
    renderBanner();
    await settle();
    dispatchInstallPrompt('accepted');
    fireEvent.click(await screen.findByRole('button', { name: 'Install' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'StudiPod is installed' }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull(),
    );
  });

  it('is not offered once installed', async () => {
    isInstalled = true;
    renderBanner();
    dispatchInstallPrompt('accepted');
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull();
  });

  it('stays away for this visit after Not now or close, and comes back on the next open', async () => {
    seedDismissed({ push: false, install: true });
    const view = renderBanner();
    dispatchInstallPrompt('dismissed');
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull();
    view.unmount();

    reopenApp();
    renderBanner();
    const region = await screen.findByRole('region', { name: 'Install StudiPod' });
    fireEvent.click(within(region).getByRole('button', { name: 'Close' }));
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull(),
    );
    expect(storedDismissed().install).toBe(true);
  });

  it('shows the Home Screen steps in Safari on iPhone, and no push banner there', async () => {
    setUserAgent(UA.iPhoneSafari, 5);
    renderBanner();
    const region = await screen.findByRole('region', { name: 'Add StudiPod to your Home Screen' });
    expect(region.textContent).toContain(
      'notifications only work once StudiPod is on your Home Screen',
    );
    expect(region.textContent).toContain('Tap the Share button');
    expect(region.textContent).toContain('Choose Add to Home Screen');
    expect(region.querySelector('[data-icon="share"]')).not.toBeNull();
    expect(pushRegion()).toBeNull();
    expect(api.preferences).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
    expect(storedDismissed().install).toBe(true);
  });

  it('shows nothing in browsers that cannot install when push is not set up', async () => {
    api.preferences.mockResolvedValue(preferences(false));
    renderBanner();
    await settle();
    expect(screen.queryByRole('region')).toBeNull();
  });
});

describe('push banner after signing in where notifications are already allowed', () => {
  beforeEach(() => {
    resetPushResync();
  });

  const renderShell = () =>
    render(
      <>
        <NotificationsLive />
        <AppPromptBanner isHeld={false} />
      </>,
      { wrapper: Providers },
    );

  it('turns push back on without asking, and the banner never flashes up', async () => {
    const { notification, pushManager } = stubPushBrowser({ permission: 'granted' });
    // The API takes its time: the banner must still wait meanwhile.
    let answer: (value: { id: string }) => void = () => undefined;
    api.subscribePush.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    renderShell();
    expect(pushRegion()).toBeNull();
    await waitFor(() => expect(api.subscribePush).toHaveBeenCalledTimes(1));
    await settle();
    expect(pushRegion()).toBeNull();
    await act(async () => answer({ id: 'push-1' }));
    expect(api.subscribePush).toHaveBeenCalledWith({
      endpoint: 'https://push.example.com/abc',
      keys: { p256dh: 'p256dh-key', auth: 'auth-key' },
    });
    expect(pushManager.subscribe).toHaveBeenCalledWith(
      expect.objectContaining({ userVisibleOnly: true }),
    );
    expect(notification.requestPermission).not.toHaveBeenCalled();
    await settle();
    expect(pushRegion()).toBeNull();
  });

  it('shows the banner once the silent subscribe has failed, so Turn on is still offered', async () => {
    const { notification } = stubPushBrowser({ permission: 'granted', failSubscribe: true });
    renderShell();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(api.subscribePush).not.toHaveBeenCalled();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it('never subscribes or asks where permission is not granted yet: the banner shows as before', async () => {
    const { notification, pushManager } = stubPushBrowser({ permission: 'default' });
    renderShell();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    await settle();
    expect(pushManager.subscribe).not.toHaveBeenCalled();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });
});
