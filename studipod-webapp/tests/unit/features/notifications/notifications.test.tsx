import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TopBar } from '@/features/app-shell/components/top-bar';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import type { NotificationsApi, NotificationView } from '@/features/notifications/api';
import { NotificationsSync } from '@/features/notifications/components/notification-actions';
import { NotificationsPage } from '@/features/notifications/components/notifications-page';
import {
  NOTIFICATIONS_POLL_MS,
  notificationsPollMs,
} from '@/features/notifications/hooks/use-notifications';
import { feedItems, markFeedRead } from '@/features/notifications/lib/feed';
import { useNotificationsBadge } from '@/features/notifications/lib/notifications-badge';
import { matchesFilter, safeHref } from '@/features/notifications/lib/notification-kinds';
import { groupByDay, timeAgo } from '@/features/notifications/lib/notification-time';
import { messages } from '@/i18n/messages';
import { dispatchRealtime } from '@/lib/realtime';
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
const minutesAgo = (minutes: number, from = NOW) => new Date(from - minutes * 60_000).toISOString();
/** A fixed midday, so "3 h" ago is still today wherever the tests run. */
const MIDDAY = Date.parse('2026-12-10T12:00:00Z');

function notification(overrides: Partial<NotificationView> = {}): NotificationView {
  return {
    id: 'n-1',
    type: 'message.received',
    title: 'New message from Sarah Kelly',
    body: '“See you at 19:00!”',
    href: '/messages/c-1',
    isUnread: true,
    createdAt: minutesAgo(12),
    actor: { id: 'u-1', name: 'Sarah Kelly', initials: 'SK', avatarUrl: null },
    ...overrides,
  };
}

const FIRST_PAGE = [
  notification(),
  notification({
    id: 'n-2',
    type: 'session.requested',
    title: 'Maya Thompson wants to practise Physiology',
    body: 'Sun 29 Nov, 14:00',
    href: '/sessions?tab=requests',
    createdAt: minutesAgo(90),
    actor: { id: 'u-2', name: 'Maya Thompson', initials: 'MT', avatarUrl: null },
  }),
  notification({
    id: 'n-3',
    type: 'session.reminder',
    title: 'Tomorrow: Pharmacology practice',
    body: 'Thu 11 Dec, 19:00',
    href: '/sessions',
    isUnread: false,
    createdAt: minutesAgo(60 * 30),
    actor: null,
  }),
];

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

function Bell() {
  const data = useShellData();
  return (
    <>
      <NotificationsSync />
      <TopBar data={data} onOpenSearch={vi.fn()} onLogOut={vi.fn()} />
    </>
  );
}

beforeEach(() => {
  for (const fn of Object.values(api)) fn.mockReset();
  notifySuccess.mockClear();
  notifyError.mockClear();
  useNotificationsBadge.setState({ unreadCount: null });
  useSessionStore.setState({ session: null });
  api.list.mockImplementation(({ cursor } = {}) =>
    Promise.resolve(
      cursor
        ? {
            items: [
              notification({
                id: 'n-4',
                type: 'session.cancelled',
                title: 'Rahul Patel cancelled Pharmacology',
                isUnread: false,
                createdAt: minutesAgo(60 * 24 * 20),
                actor: null,
              }),
            ],
            nextCursor: null,
            unreadCount: 2,
          }
        : { items: FIRST_PAGE, nextCursor: 'n-3', unreadCount: 2 },
    ),
  );
  api.unreadCount.mockResolvedValue(2);
  api.markRead.mockResolvedValue(undefined);
  api.preferences.mockResolvedValue({
    groups: [],
    quietHours: null,
    push: { isAvailable: false, publicKey: null },
    reminderTimes: [],
    availableReminderTimes: [],
    groupDigest: 'instant',
  });
});

const bellButton = () => screen.getByRole('button', { name: /^Notifications/ });

describe('notifications bell', () => {
  it('shows the unread dot from the API and lists notifications when opened', async () => {
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new'));

    fireEvent.click(bellButton());
    const panel = screen.getByRole('dialog', { name: 'Notifications' });
    expect(await within(panel).findByText('New message from Sarah Kelly')).toBeTruthy();
    expect(within(panel).getByRole('tab', { name: 'Unread · 2' })).toBeTruthy();
    expect(within(panel).getByText('Maya Thompson wants to practise Physiology')).toBeTruthy();

    fireEvent.click(within(panel).getByRole('tab', { name: 'Requests' }));
    expect(within(panel).queryByText('New message from Sarah Kelly')).toBeNull();
    expect(within(panel).getByText('Maya Thompson wants to practise Physiology')).toBeTruthy();
  });

  it('marks a notification read when it is opened', async () => {
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new'));
    fireEvent.click(bellButton());
    const row = await screen.findByRole('link', { name: /New message from Sarah Kelly, unread/ });
    expect(row.getAttribute('href')).toBe('/messages/c-1');
    fireEvent.click(row);
    await waitFor(() => expect(api.markRead).toHaveBeenCalledWith(['n-1']));
    // The panel closes once a notification is opened.
    expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull();
  });

  it('marks everything read, and the dot goes', async () => {
    let unreadOnServer = 2;
    api.unreadCount.mockImplementation(() => Promise.resolve(unreadOnServer));
    api.list.mockImplementation(() =>
      Promise.resolve({ items: FIRST_PAGE, nextCursor: null, unreadCount: unreadOnServer }),
    );
    api.markRead.mockImplementation(() => {
      unreadOnServer = 0;
      return Promise.resolve();
    });
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new'));
    fireEvent.click(bellButton());
    await screen.findByText('New message from Sarah Kelly');
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(api.markRead).toHaveBeenCalledWith(undefined));
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications'));
    expect(notifySuccess).toHaveBeenCalledWith(expect.objectContaining({ title: 'All caught up' }));
  });

  it('puts the dot back and explains when marking everything read fails', async () => {
    api.markRead.mockRejectedValue(new Error('offline'));
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new'));
    fireEvent.click(bellButton());
    await screen.findByText('New message from Sarah Kelly');
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() =>
      expect(notifyError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'We couldn’t mark them as read' }),
      ),
    );
    expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new');
  });

  it('updates live on notification:created and notification:read', async () => {
    let unreadOnServer = 0;
    let items: NotificationView[] = [];
    api.unreadCount.mockImplementation(() => Promise.resolve(unreadOnServer));
    api.list.mockImplementation(() =>
      Promise.resolve({ items, nextCursor: null, unreadCount: unreadOnServer }),
    );
    render(<Bell />, { wrapper: Providers });
    await waitFor(() => expect(api.unreadCount).toHaveBeenCalled());
    expect(bellButton().getAttribute('aria-label')).toBe('Notifications');

    fireEvent.click(bellButton());
    await screen.findByText('You’re all caught up');
    unreadOnServer = 1;
    items = [notification()];
    act(() => dispatchRealtime('notification:created', { id: 'n-1', unreadCount: 1 }));

    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications, new'));
    expect(await screen.findByText('New message from Sarah Kelly')).toBeTruthy();

    unreadOnServer = 0;
    items = [notification({ isUnread: false })];
    act(() => dispatchRealtime('notification:read', { unreadCount: 0 }));
    await waitFor(() => expect(bellButton().getAttribute('aria-label')).toBe('Notifications'));
  });
});

describe('notifications page', () => {
  it('groups by day and loads older notifications', async () => {
    render(<NotificationsPage />, { wrapper: Providers });
    expect(await screen.findByText('New message from Sarah Kelly')).toBeTruthy();
    expect(
      screen.getByText('2 unread. Choose how you’re told in Notification settings.'),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Settings' }).getAttribute('href')).toBe(
      '/settings/notifications',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show older notifications' }));
    expect(await screen.findByText('Rahul Patel cancelled Pharmacology')).toBeTruthy();
    expect(api.list).toHaveBeenLastCalledWith({ cursor: 'n-3', limit: 20 });
    expect(screen.getByRole('region', { name: 'Older' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Show older notifications' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Sessions' }));
    expect(screen.queryByText('New message from Sarah Kelly')).toBeNull();
    expect(screen.getByText('Rahul Patel cancelled Pharmacology')).toBeTruthy();
  });

  it('shows the empty state', async () => {
    api.list.mockResolvedValue({ items: [], nextCursor: null, unreadCount: 0 });
    render(<NotificationsPage />, { wrapper: Providers });
    expect(await screen.findByText('You’re all caught up')).toBeTruthy();
  });

  it('shows the error state with Try again', async () => {
    api.list
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'));
    render(<NotificationsPage />, { wrapper: Providers });
    // The list tries once more before it gives up.
    expect(
      await screen.findByText('We couldn’t load your notifications', {}, { timeout: 4_000 }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('New message from Sarah Kelly')).toBeTruthy();
  });

  it('shows the loading state while the first page loads', () => {
    api.list.mockReturnValue(new Promise(() => undefined));
    render(<NotificationsPage />, { wrapper: Providers });
    expect(screen.getByRole('status').textContent).toContain('Loading notifications');
  });
});

describe('notification helpers', () => {
  const words = {
    now: 'Just now',
    minutes: (count: number) => `${count} min`,
    hours: (count: number) => `${count} h`,
    yesterday: 'Yesterday',
  };

  it('says how long ago, then the day', () => {
    expect(timeAgo(minutesAgo(0, MIDDAY), MIDDAY, words)).toBe('Just now');
    expect(timeAgo(minutesAgo(12, MIDDAY), MIDDAY, words)).toBe('12 min');
    expect(timeAgo(minutesAgo(180, MIDDAY), MIDDAY, words)).toBe('3 h');
    expect(timeAgo(minutesAgo(60 * 24, MIDDAY), MIDDAY, words)).toBe('Yesterday');
    expect(timeAgo('2026-11-04T10:00:00Z', MIDDAY, words)).toBe('4 Nov');
  });

  it('groups by day in order', () => {
    const groups = groupByDay(
      [
        { createdAt: minutesAgo(5, MIDDAY) },
        { createdAt: minutesAgo(60 * 24, MIDDAY) },
        { createdAt: minutesAgo(60 * 24 * 3, MIDDAY) },
        { createdAt: minutesAgo(60 * 24 * 30, MIDDAY) },
      ],
      MIDDAY,
    );
    expect(groups.map((group) => group.group)).toEqual(['today', 'yesterday', 'week', 'older']);
  });

  it('marks pages read without changing the originals and drops repeats', () => {
    const feed = {
      pages: [
        { items: FIRST_PAGE, nextCursor: 'n-3', unreadCount: 2 },
        { items: [FIRST_PAGE[0] as NotificationView], nextCursor: null, unreadCount: 2 },
      ],
      pageParams: [null, 'n-3'],
    };
    expect(feedItems(feed)).toHaveLength(3);
    const read = markFeedRead(feed, ['n-1']);
    expect(feedItems(read).find((item) => item.id === 'n-1')?.isUnread).toBe(false);
    expect(feedItems(read).find((item) => item.id === 'n-2')?.isUnread).toBe(true);
    expect(FIRST_PAGE[0]?.isUnread).toBe(true);
    expect(feedItems(markFeedRead(feed)).every((item) => !item.isUnread)).toBe(true);
  });

  it('filters by kind and only follows links inside the app', () => {
    const request = FIRST_PAGE[1] as NotificationView;
    expect(matchesFilter(request, 'requests')).toBe(true);
    expect(matchesFilter(request, 'sessions')).toBe(true);
    expect(matchesFilter(request, 'messages')).toBe(false);
    expect(safeHref('/sessions?tab=requests')).toBe('/sessions?tab=requests');
    expect(safeHref('https://example.com')).toBe('/notifications');
    expect(safeHref('//example.com')).toBe('/notifications');
  });

  it('polls every minute without a socket and only as a safety net with one', () => {
    expect(notificationsPollMs(false)).toBe(NOTIFICATIONS_POLL_MS.polling);
    expect(notificationsPollMs(true)).toBe(NOTIFICATIONS_POLL_MS.live);
  });
});
