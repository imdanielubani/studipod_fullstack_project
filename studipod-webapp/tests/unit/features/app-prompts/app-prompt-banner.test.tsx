import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AppPromptBanner } from '@/features/app-prompts/components/app-prompt-banner';
import {
  captureInstallPrompt,
  resetInstallCapture,
} from '@/features/app-prompts/lib/install-state';
import {
  freshMemory,
  parseMemory,
  promptMemoryKey,
  type PromptMemory,
} from '@/features/app-prompts/lib/prompt-memory';
import { resetPromptStore } from '@/features/app-prompts/lib/prompt-store';
import type { NotificationPreferences, NotificationsApi } from '@/features/notifications/api';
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
  preferences: vi.fn<NotificationsApi['preferences']>(),
  updatePreferences: vi.fn<NotificationsApi['updatePreferences']>(),
  subscribePush: vi.fn<NotificationsApi['subscribePush']>(),
  unsubscribePush: vi.fn<NotificationsApi['unsubscribePush']>(),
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
const DAY = 24 * 60 * 60 * 1000;

const UA = {
  desktopChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iPhoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
};

function preferences(isAvailable = true): NotificationPreferences {
  return {
    groups: [],
    quietHours: null,
    push: { isAvailable, publicKey: isAvailable ? PUBLIC_KEY : null },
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
    value: { getRegistration: vi.fn(async () => ({ pushManager })) },
  });
  return { notification };
}

let isInstalled = false;
const realMatchMedia = window.matchMedia;

function setUserAgent(userAgent: string, maxTouchPoints = 0) {
  Object.defineProperty(navigator, 'userAgent', { configurable: true, value: userAgent });
  Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: maxTouchPoints });
}

function seedMemory(memory: PromptMemory) {
  window.localStorage.setItem(promptMemoryKey('c1'), JSON.stringify(memory));
}

function storedMemory(): PromptMemory | null {
  return parseMemory(window.localStorage.getItem(promptMemoryKey('c1')));
}

/** Someone who first opened StudiPod here a week ago. */
const settled = () => freshMemory(Date.now() - 7 * DAY);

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
  seedMemory(settled());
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
  it('shows in a browser tab after a booked session, without taking focus', async () => {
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

  it('waits in a browser tab until there is a conversation or a booked session', async () => {
    setBookedSession(false);
    renderBanner();
    await settle();
    await waitFor(() => expect(conversations).toHaveBeenCalled());
    expect(pushRegion()).toBeNull();
    expect(storedMemory()?.momentAt).toBeNull();
  });

  it('counts a conversation as the meaningful moment and remembers it', async () => {
    setBookedSession(false);
    conversations.mockResolvedValue({ items: [{ id: 'conv-1' }] });
    renderBanner();
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(storedMemory()?.momentAt).not.toBeNull();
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

  it('waits while another banner is showing', async () => {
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

  it('lets people look around for the first 30 seconds of the very first visit', async () => {
    seedMemory(freshMemory(Date.now() - 29_700));
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
    expect(
      await screen.findByRole('region', { name: 'Turn on notifications' }, { timeout: 2000 }),
    ).toBeTruthy();
  });
});

describe('push banner: Not now', () => {
  it('hides it for 14 days and counts the strike', async () => {
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    const memory = storedMemory();
    expect(memory?.push.count).toBe(1);
    expect(memory?.push.lastAt).toBeGreaterThan(Date.now() - 5_000);
  });

  it('comes back after 14 days, and stops after the third Not now', async () => {
    seedMemory({ ...settled(), push: { count: 2, lastAt: Date.now() - 15 * DAY } });
    const view = renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    expect(storedMemory()?.push.count).toBe(3);
    view.unmount();

    seedMemory({ ...settled(), push: { count: 3, lastAt: Date.now() - 365 * DAY } });
    resetPromptStore();
    renderBanner();
    await settle();
    expect(pushRegion()).toBeNull();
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
    expect(help.textContent).toContain('set Notifications to Allow');
    expect(screen.getByRole('link', { name: 'Notification settings' }).getAttribute('href')).toBe(
      '/settings/notifications',
    );
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Got it' })),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  it('treats a closed browser prompt like Not now', async () => {
    stubPushBrowser({ permission: 'default', answer: 'default' });
    renderBanner();
    fireEvent.click(await screen.findByRole('button', { name: 'Turn on' }));
    await waitFor(() => expect(pushRegion()).toBeNull());
    expect(storedMemory()?.push.count).toBe(1);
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
  it('takes priority over the push banner, then Install shows the browser prompt', async () => {
    renderBanner();
    await screen.findByRole('region', { name: 'Turn on notifications' });
    const prompt = dispatchInstallPrompt('dismissed');
    const region = await screen.findByRole('region', { name: 'Install StudiPod' });
    expect(region.textContent).toContain(
      'Open StudiPod from your home screen and get notifications.',
    );
    expect(pushRegion()).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Install' }));
    await waitFor(() => expect(prompt).toHaveBeenCalledTimes(1));
    // Dismissing the browser prompt counts as Not now; the push banner may follow.
    await waitFor(() => expect(storedMemory()?.install.count).toBe(1));
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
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

  it('stops after the second Not now', async () => {
    seedMemory({ ...settled(), install: { count: 2, lastAt: Date.now() - 365 * DAY } });
    renderBanner();
    dispatchInstallPrompt('accepted');
    expect(await screen.findByRole('region', { name: 'Turn on notifications' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Install StudiPod' })).toBeNull();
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
    expect(storedMemory()?.install.count).toBe(1);
  });

  it('shows nothing in browsers that cannot install, without a meaningful moment', async () => {
    setBookedSession(false);
    renderBanner();
    await settle();
    expect(screen.queryByRole('region')).toBeNull();
  });
});
