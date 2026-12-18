import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TopBar } from '@/features/app-shell/components/top-bar';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import type { NotificationsApi, NotificationView } from '@/features/notifications/api';
import { createHttpNotificationsApi } from '@/features/notifications/api/http-notifications-api';
import { NotificationsSync } from '@/features/notifications/components/notification-actions';
import {
  deletedToastId,
  flushPendingDeletes,
  useFlushDeletesOnLeave,
} from '@/features/notifications/hooks/use-delete-notifications';
import { unreadWithoutPending } from '@/features/notifications/lib/feed';
import { useNotificationsBadge } from '@/features/notifications/lib/notifications-badge';
import { usePendingDeletes } from '@/features/notifications/lib/pending-deletes';
import { messages } from '@/i18n/messages';
import { useSessionStore } from '@/stores/session-store';

type ToastContent = {
  id?: string;
  title: string;
  action?: { label: string; onClick: () => void };
  onClose?: () => void;
};
const notifySuccess = vi.fn<(content: ToastContent) => void>();
const notifyError = vi.fn<(content: ToastContent) => void>();
const notifyDismiss = vi.fn<(id?: string | number) => void>();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: ToastContent) => notifySuccess(content),
    error: (content: ToastContent) => notifyError(content),
    dismiss: (id?: string | number) => notifyDismiss(id),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/home',
}));

// Links render as plain anchors that never leave the page.
vi.mock('next/link', () => ({
  default: ({
    href,
    onClick,
    children,
    ...props
  }: {
    href: string;
    onClick?: () => void;
    children: ReactNode;
  }) => (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        event.preventDefault();
        onClick?.();
      }}
    >
      {children}
    </a>
  ),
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

const NOW = Date.now();
const minutesAgo = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const ITEMS: NotificationView[] = [
  {
    id: 'n-1',
    type: 'partner.request-received',
    title: 'New partner request',
    body: 'Amara Nwosu wants to be your study partner.',
    href: '/partners?tab=requests',
    isUnread: true,
    createdAt: minutesAgo(5),
    actor: { id: 'u-amara', name: 'Amara Nwosu', initials: 'AN', avatarUrl: null },
  },
  {
    id: 'n-2',
    type: 'account.announcement',
    title: 'Study groups are here',
    body: 'Create a group for your exam, plan sessions together and chat in one place.',
    href: '/notifications',
    isUnread: false,
    createdAt: minutesAgo(60),
    actor: null,
  },
];

let onServer: NotificationView[] = ITEMS;

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return (
    <QueryClientProvider client={client}>
      <NextIntlClientProvider locale="en-GB" messages={messages} timeZone="Europe/London">
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

/** The top bar's bell, with the frame's sync and the flush on leaving mounted as in the app. */
function Bell() {
  const data = useShellData();
  useFlushDeletesOnLeave();
  return (
    <>
      <NotificationsSync />
      <TopBar data={data} onOpenSearch={vi.fn()} onLogOut={vi.fn()} />
    </>
  );
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  notifySuccess.mockReset();
  notifyError.mockReset();
  notifyDismiss.mockReset();
  usePendingDeletes.setState({ pending: {} });
  useNotificationsBadge.setState({ unreadCount: null });
  useSessionStore.setState({ session: null });
  onServer = ITEMS;
  const unread = () => onServer.filter((item) => item.isUnread).length;
  api.list.mockImplementation(() =>
    Promise.resolve({ items: onServer, nextCursor: null, unreadCount: unread() }),
  );
  api.unreadCount.mockImplementation(() => Promise.resolve(unread()));
  api.markRead.mockResolvedValue(undefined);
  api.remove.mockImplementation((id) => {
    onServer = onServer.filter((item) => item.id !== id);
    return Promise.resolve();
  });
  api.clear.mockImplementation(() => {
    const deleted = onServer.length;
    onServer = [];
    return Promise.resolve({ deleted, unreadCount: 0 });
  });
  api.preferences.mockResolvedValue({
    groups: [],
    quietHours: null,
    push: { isAvailable: false, publicKey: null },
    reminderTimes: [],
    availableReminderTimes: [],
    groupDigest: 'instant',
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const bellButton = () => screen.getByRole('button', { name: /^Notifications/ });
const badge = () => useNotificationsBadge.getState().unreadCount;

async function openBell() {
  render(<Bell />, { wrapper: Providers });
  await waitFor(() => expect(badge()).toBe(1));
  fireEvent.click(bellButton());
  const panel = screen.getByRole('dialog', { name: 'Notifications' });
  await within(panel).findByText('New partner request');
  return panel;
}

async function deleteFromPanel(panel: HTMLElement, title: string): Promise<ToastContent> {
  fireEvent.click(within(panel).getByRole('button', { name: `Options for ${title}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
  return notifySuccess.mock.calls.at(-1)?.[0] as ToastContent;
}

describe('Clear all in the bell panel', () => {
  it('asks first with the same popup as the page; Cancel keeps everything', async () => {
    const panel = await openBell();
    fireEvent.click(within(panel).getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    expect(
      within(dialog).getByText(
        'This removes every notification, read and unread. You can’t undo this.',
      ),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.clear).not.toHaveBeenCalled();
    // The panel stays open behind the popup.
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
  });

  it('clears up to the newest one on screen; the panel shows the empty state and the dot goes', async () => {
    const panel = await openBell();
    fireEvent.click(within(panel).getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(api.clear).toHaveBeenCalledWith({ upTo: ITEMS[0]?.createdAt }));
    const stillOpen = screen.getByRole('dialog', { name: 'Notifications' });
    expect(await within(stillOpen).findByText('You’re all caught up')).toBeTruthy();
    await waitFor(() => expect(badge()).toBe(0));
    expect(
      within(stillOpen).getByRole('button', { name: 'Clear all' }).getAttribute('aria-disabled'),
    ).toBe('true');
  });

  it('brings the list back and explains when clearing fails', async () => {
    api.clear.mockRejectedValue(new Error('offline'));
    const panel = await openBell();
    fireEvent.click(within(panel).getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t clear your notifications' }),
      ),
    );
    expect(await screen.findByText('New partner request')).toBeTruthy();
  });
});

describe('Escape in a row menu inside the bell panel', () => {
  it('closes only the menu and puts focus back on its button', async () => {
    const panel = await openBell();
    const options = within(panel).getByRole('button', { name: 'Options for New partner request' });
    fireEvent.click(options);
    const item = screen.getByRole('menuitem', { name: 'Delete' });
    expect(document.activeElement).toBe(item);

    fireEvent.keyDown(item, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    expect(document.activeElement).toBe(options);

    // A second Escape, with the menu gone, closes the panel as before.
    fireEvent.keyDown(options, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
    expect(document.activeElement).toBe(bellButton());
  });

  it('also closes only the menu when focus is still on the ⋯ button', async () => {
    const panel = await openBell();
    const options = within(panel).getByRole('button', { name: 'Options for New partner request' });
    fireEvent.click(options);
    expect(screen.getByRole('menu')).toBeTruthy();
    options.focus();
    fireEvent.keyDown(options, { key: 'Escape' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toBeTruthy();
    expect(document.activeElement).toBe(options);
  });
});

describe('unread count while a delete waits for Undo', () => {
  it('drops at once on delete and comes back on Undo', async () => {
    const panel = await openBell();
    const toast = await deleteFromPanel(panel, 'New partner request');
    await waitFor(() => expect(badge()).toBe(0));
    expect(bellButton().getAttribute('aria-label')).toBe('Notifications');

    act(() => toast.action?.onClick());
    await waitFor(() => expect(badge()).toBe(1));
    expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new');
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('stays down once the delete is sent, and never counts it twice', async () => {
    const panel = await openBell();
    const toast = await deleteFromPanel(panel, 'New partner request');
    await waitFor(() => expect(badge()).toBe(0));
    act(() => toast.onClose?.());
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('n-1'));
    await waitFor(() => expect(usePendingDeletes.getState().pending).toEqual({}));
    expect(badge()).toBe(0);
  });

  it('comes back when the delete fails', async () => {
    api.remove.mockRejectedValue(new Error('offline'));
    const panel = await openBell();
    const toast = await deleteFromPanel(panel, 'New partner request');
    await waitFor(() => expect(badge()).toBe(0));
    act(() => toast.onClose?.());
    await waitFor(() => expect(notifyError).toHaveBeenCalled());
    await waitFor(() => expect(badge()).toBe(1));
  });

  it('does not move for a read notification', async () => {
    const panel = await openBell();
    await deleteFromPanel(panel, 'Study groups are here');
    expect(badge()).toBe(1);
  });

  it('is the API count less the unread ones still listed and waiting', () => {
    const feed = {
      pages: [{ items: ITEMS, nextCursor: null, unreadCount: 1 }],
      pageParams: [null],
    };
    expect(unreadWithoutPending(null, feed, ['n-1'])).toBeNull();
    expect(unreadWithoutPending(3, feed, [])).toBe(3);
    expect(unreadWithoutPending(3, feed, ['n-1', 'n-2'])).toBe(2);
    // Already gone from the list (deleted elsewhere): the API's count has left it out.
    expect(unreadWithoutPending(0, undefined, ['n-1'])).toBe(0);
  });
});

describe('a delete is never lost when the tab goes', () => {
  it('sends waiting deletes with keepalive when the page is hidden, and drops their Undo', async () => {
    const panel = await openBell();
    const toast = await deleteFromPanel(panel, 'New partner request');
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibility.mockRestore();
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('n-1', { keepalive: true }));
    expect(notifyDismiss).toHaveBeenCalledWith(deletedToastId('n-1'));
    // The toast closing afterwards (or Undo, too late) sends nothing more.
    act(() => {
      toast.onClose?.();
      toast.action?.onClick();
    });
    await act(async () => Promise.resolve());
    expect(api.remove).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(usePendingDeletes.getState().pending).toEqual({}));
  });

  it('sends them on pagehide too', async () => {
    const panel = await openBell();
    await deleteFromPanel(panel, 'Study groups are here');
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('n-2', { keepalive: true }));
  });

  it('leaves the page alone while it stays visible, and with nothing waiting', async () => {
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(badge()).toBe(1));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('pagehide'));
    });
    await act(async () => Promise.resolve());
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('only flushes deletes still waiting, never one already being sent', () => {
    usePendingDeletes.setState({ pending: { 'n-1': 'waiting', 'n-2': 'deleting' } });
    const sent = flushPendingDeletes(new QueryClient(), vi.fn());
    expect(sent).toEqual(['n-1']);
    expect(usePendingDeletes.getState().pending).toEqual({ 'n-1': 'deleting', 'n-2': 'deleting' });
  });

  it('asks fetch for keepalive with the in-memory access token', async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    useSessionStore.setState({
      session: {
        accessToken: 'in-memory-token',
        accessTokenExpiresAt: '2099-01-01T00:00:00Z',
        candidate: {
          id: 'c1',
          email: 'daniel.ubani@nhs.net',
          firstName: 'Daniel',
          lastName: 'Ubani',
          emailVerified: true,
          onboardingCompleted: true,
          homeIntroSeen: true,
          plan: 'free',
        },
      },
    });
    const http = createHttpNotificationsApi('https://api.example.com/v1');
    await http.remove('n-7', { keepalive: true });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://api.example.com/v1/notifications/n-7');
    expect(init?.method).toBe('DELETE');
    expect(init?.keepalive).toBe(true);
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer in-memory-token');

    // An ordinary delete doesn't ask for it.
    await http.remove('n-8');
    expect(fetchMock.mock.calls[1]?.[1]?.keepalive).toBeUndefined();
  });
});
