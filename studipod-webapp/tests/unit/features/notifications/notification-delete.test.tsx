import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { NotificationsApi, NotificationView } from '@/features/notifications/api';
import { LONG_PRESS_MS } from '@/features/messaging/hooks/use-long-press';
import { NotificationsSync } from '@/features/notifications/components/notification-actions';
import { NotificationsPage } from '@/features/notifications/components/notifications-page';
import { useNotificationsBadge } from '@/features/notifications/lib/notifications-badge';
import { usePendingDeletes } from '@/features/notifications/lib/pending-deletes';
import { messages } from '@/i18n/messages';
import { dispatchRealtime } from '@/lib/realtime';

type ToastContent = {
  title: string;
  action?: { label: string; onClick: () => void };
  onClose?: () => void;
};
const notifySuccess = vi.fn<(content: ToastContent) => void>();
const notifyError = vi.fn<(content: ToastContent) => void>();
vi.mock('@/components/ui/toast', () => ({
  notify: {
    success: (content: ToastContent) => notifySuccess(content),
    error: (content: ToastContent) => notifyError(content),
    dismiss: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => '/notifications',
}));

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
        <NotificationsSync />
        {children}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  notifySuccess.mockReset();
  notifyError.mockReset();
  usePendingDeletes.setState({ pending: {} });
  useNotificationsBadge.setState({ unreadCount: null });
  onServer = ITEMS;
  const unread = () => onServer.filter((item) => item.isUnread).length;
  api.list.mockImplementation(() =>
    Promise.resolve({ items: onServer, nextCursor: null, unreadCount: unread() }),
  );
  api.unreadCount.mockImplementation(() => Promise.resolve(unread()));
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

const rowLink = (title: string) => screen.queryByRole('link', { name: new RegExp(title) });

async function deleteRow(title: string): Promise<ToastContent> {
  fireEvent.click(await screen.findByRole('button', { name: `Options for ${title}` }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
  await waitFor(() => expect(notifySuccess).toHaveBeenCalled());
  return notifySuccess.mock.calls.at(-1)?.[0] as ToastContent;
}

describe('deleting one notification', () => {
  it('hides the row with an Undo toast, and Undo brings it back without a request', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    expect(screen.getByRole('tab', { name: /Unread/ }).textContent).toContain('1');

    const toast = await deleteRow('New partner request');
    expect(toast.title).toBe('Notification deleted');
    expect(rowLink('New partner request')).toBeNull();
    // The hidden unread row no longer counts.
    expect(screen.getByRole('tab', { name: /Unread/ }).textContent).not.toContain('1');

    act(() => toast.action?.onClick());
    expect(rowLink('New partner request')).toBeTruthy();
    act(() => toast.onClose?.());
    await act(async () => Promise.resolve());
    expect(api.remove).not.toHaveBeenCalled();
  });

  it('sends the delete once the toast goes, then the row is gone for good', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('Study groups are here');
    const toast = await deleteRow('Study groups are here');
    act(() => {
      toast.onClose?.();
      // Closing twice (timed out and dismissed) still sends one request.
      toast.onClose?.();
    });
    await waitFor(() => expect(api.remove).toHaveBeenCalledWith('n-2'));
    expect(api.remove).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByText('Study groups are here')).toBeNull());
    expect(usePendingDeletes.getState().pending).toEqual({});
    expect(screen.getByText('New partner request')).toBeTruthy();
  });

  it('puts the row back and explains when the delete fails', async () => {
    api.remove.mockRejectedValue(new Error('offline'));
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    const toast = await deleteRow('New partner request');
    act(() => toast.onClose?.());
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t delete that notification' }),
      ),
    );
    expect(rowLink('New partner request')).toBeTruthy();
  });

  it('shows the empty state once the last row is deleted', async () => {
    onServer = [ITEMS[1] as NotificationView];
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('Study groups are here');
    await deleteRow('Study groups are here');
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
    expect(screen.getByText('New messages, requests and reminders will show here.')).toBeTruthy();
  });
});

describe('press and hold on touch screens', () => {
  it('opens the row actions in a popup, and Delete hides the row', async () => {
    globalThis.__mediaMatches = false;
    globalThis.__touchScreen = true;
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    const target = document.querySelector<HTMLElement>('[data-notification-id="n-1"]');
    if (!target) throw new Error('row missing');

    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(target, { pointerType: 'touch', isPrimary: true, clientX: 10 });
      act(() => {
        vi.advanceTimersByTime(LONG_PRESS_MS);
      });
      fireEvent.pointerUp(target, { pointerType: 'touch', isPrimary: true, clientX: 10 });
      // The click the browser sends where the finger lifts is swallowed: the link stays put.
      fireEvent.click(target);
    } finally {
      vi.useRealTimers();
    }
    const dialog = screen.getByRole('dialog', { name: 'New partner request' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() =>
      expect(notifySuccess).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Notification deleted' }),
      ),
    );
    expect(rowLink('New partner request')).toBeNull();
  });
});

describe('clear all', () => {
  it('asks first; Cancel keeps everything', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    expect(
      within(dialog).getByText(
        'This removes every notification, read and unread. You can’t undo this.',
      ),
    ).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.clear).not.toHaveBeenCalled();
    expect(screen.getByText('New partner request')).toBeTruthy();
  });

  it('clears up to the newest one on screen, then shows the empty state', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await waitFor(() => expect(api.clear).toHaveBeenCalledWith({ upTo: ITEMS[0]?.createdAt }));
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear all' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
  });

  it('brings the list back and explains when clearing fails', async () => {
    api.clear.mockRejectedValue(new Error('offline'));
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Clear all notifications?' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t clear your notifications' }),
      ),
    );
    expect(await screen.findByText('New partner request')).toBeTruthy();
  });

  it('is off while there is nothing to clear', async () => {
    onServer = [];
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('You’re all caught up');
    const button = screen.getByRole('button', { name: 'Clear all' });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(button);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('deleted in another tab', () => {
  it('removes those rows and updates the unread count', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    onServer = [ITEMS[1] as NotificationView];
    act(() => dispatchRealtime('notification:deleted', { ids: ['n-1'], unreadCount: 0 }));
    await waitFor(() => expect(screen.queryByText('New partner request')).toBeNull());
    await waitFor(() => expect(useNotificationsBadge.getState().unreadCount).toBe(0));
  });

  it('loads the list again after Clear all elsewhere', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    await screen.findByText('New partner request');
    onServer = [];
    act(() => dispatchRealtime('notification:deleted', { ids: null, unreadCount: 0 }));
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
  });
});
