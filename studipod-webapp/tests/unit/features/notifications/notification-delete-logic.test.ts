import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  NOTIFICATION_TYPES,
  PREFERENCE_GROUPS,
  type NotificationView,
} from '@/features/notifications/api';
import {
  clearPath,
  clearResultSchema,
  createHttpNotificationsApi,
  isAlreadyGone,
  notificationPath,
  notificationSchema,
  preferencesSchema,
} from '@/features/notifications/api/http-notifications-api';
import {
  createMockNotificationsApi,
  sampleNotifications,
} from '../../../support/mocks/notifications/mock-notifications-api';
import {
  clearFeedUpTo,
  feedItems,
  newestCreatedAt,
  removeFromFeed,
} from '@/features/notifications/lib/feed';
import { kindOf, matchesFilter } from '@/features/notifications/lib/notification-kinds';
import {
  isPendingDelete,
  pendingDeletesReducer,
} from '@/features/notifications/lib/pending-deletes';
import { ApiError } from '@/lib/api/api-error';
import { parseRealtimePayload } from '@/lib/realtime/events';

const BASE = 'https://api.example.test/v1';

function notification(overrides: Partial<NotificationView> = {}): NotificationView {
  return {
    id: 'n-1',
    type: 'partner.request-received',
    title: 'New partner request',
    body: 'Amara Nwosu wants to be your study partner.',
    href: '/partners?tab=requests',
    isUnread: true,
    createdAt: '2026-12-16T10:00:00.000Z',
    actor: { id: 'u-amara', name: 'Amara Nwosu', initials: 'AN', avatarUrl: null },
    ...overrides,
  };
}

describe('new notification kinds', () => {
  it('knows the partner and announcement types', () => {
    expect(NOTIFICATION_TYPES).toEqual(
      expect.arrayContaining([
        'partner.request-received',
        'partner.request-accepted',
        'account.announcement',
      ]),
    );
  });

  it('shows a partner request as a request and an accepted one as a partner update', () => {
    const received = notification();
    const accepted = notification({ id: 'n-2', type: 'partner.request-accepted' });
    expect(kindOf(received.type)).toMatchObject({ category: 'partners', icon: 'user' });
    expect(kindOf(accepted.type)).toMatchObject({ category: 'partners', icon: 'check' });
    expect(matchesFilter(received, 'requests')).toBe(true);
    expect(matchesFilter(accepted, 'requests')).toBe(false);
    expect(matchesFilter(received, 'sessions')).toBe(false);
  });

  it('shows announcements with the brand megaphone and keeps session requests as requests', () => {
    expect(kindOf('account.announcement')).toMatchObject({
      category: 'announcements',
      icon: 'megaphone',
      tile: 'bg-brand-soft',
    });
    const announcement = notification({ type: 'account.announcement', actor: null });
    expect(matchesFilter(announcement, 'account')).toBe(false);
    expect(matchesFilter(announcement, 'requests')).toBe(false);
    expect(matchesFilter(notification({ type: 'session.requested' }), 'requests')).toBe(true);
    expect(matchesFilter(notification({ type: 'group.invited' }), 'requests')).toBe(true);
    expect(kindOf('something.new').category).toBe('other');
  });
});

describe('contract parsing', () => {
  it('parses the new types, the clear result and the new preference groups', () => {
    expect(
      notificationSchema.parse(notification({ type: 'account.announcement', actor: null })),
    ).toBeTruthy();
    expect(clearResultSchema.parse({ deleted: 12, unreadCount: 1 })).toEqual({
      deleted: 12,
      unreadCount: 1,
    });
    expect(clearResultSchema.safeParse({ deleted: -1, unreadCount: 0 }).success).toBe(false);
    expect(PREFERENCE_GROUPS).toEqual([
      'messages',
      'groups',
      'sessions',
      'partners',
      'reminders',
      'announcements',
      'account',
      'updates',
      'feed',
      'resources',
      'billing',
    ]);
    const groups = PREFERENCE_GROUPS.map((group) => ({
      group,
      email: true,
      push: true,
      canChange: group !== 'account',
    }));
    expect(
      preferencesSchema.safeParse({
        groups,
        quietHours: null,
        push: { isAvailable: true, publicKey: 'key' },
      }).success,
    ).toBe(true);
    // A group the API adds later is left out, not a reason to fail.
    const parsed = preferencesSchema.parse({
      groups: [...groups, { group: 'marketing', email: true, push: true, canChange: true }],
      quietHours: null,
      push: { isAvailable: true, publicKey: 'key' },
    });
    expect(parsed.groups.map((entry) => entry.group)).toEqual([...PREFERENCE_GROUPS]);
    // An API without reminder and digest choices: nothing to offer, emails one by one.
    expect(parsed.reminderTimes).toEqual([]);
    expect(parsed.availableReminderTimes).toEqual([]);
    expect(parsed.groupDigest).toBe('instant');
  });

  it('builds the delete paths', () => {
    expect(notificationPath('n-1')).toBe('/notifications/n-1');
    expect(notificationPath('a/b')).toBe('/notifications/a%2Fb');
    expect(clearPath()).toBe('/notifications');
    expect(clearPath('2026-12-16T10:00:00.000Z')).toBe(
      '/notifications?upTo=2026-12-16T10%3A00%3A00.000Z',
    );
  });

  it('treats only notifications.not_found 404s as already gone', () => {
    const gone = new ApiError({ status: 404, code: 'notifications.not_found', message: 'x' });
    const other = new ApiError({ status: 404, code: 'common.not_found', message: 'x' });
    expect(isAlreadyGone(gone)).toBe(true);
    expect(isAlreadyGone(other)).toBe(false);
    expect(isAlreadyGone(new Error('offline'))).toBe(false);
  });
});

describe('http notifications API: delete and clear', () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const json = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  it('sends DELETE /notifications/:id and accepts 204', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await createHttpNotificationsApi(BASE).remove('n-7');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/notifications/n-7`);
    expect(init?.method).toBe('DELETE');
  });

  it('counts a notification that is already gone as deleted, and fails on other errors', async () => {
    fetchMock.mockResolvedValueOnce(
      json(404, { error: { code: 'notifications.not_found', message: 'Not found' } }),
    );
    await expect(createHttpNotificationsApi(BASE).remove('n-7')).resolves.toBeUndefined();

    fetchMock.mockResolvedValueOnce(
      json(400, { error: { code: 'common.validation_failed', message: 'Bad id' } }),
    );
    await expect(createHttpNotificationsApi(BASE).remove('bad')).rejects.toMatchObject({
      status: 400,
    });
  });

  it('clears up to a time and reads what was deleted', async () => {
    fetchMock.mockResolvedValue(json(200, { data: { deleted: 4, unreadCount: 1 } }));
    const result = await createHttpNotificationsApi(BASE).clear({
      upTo: '2026-12-16T10:00:00.000Z',
    });
    expect(result).toEqual({ deleted: 4, unreadCount: 1 });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe(`${BASE}/notifications?upTo=2026-12-16T10%3A00%3A00.000Z`);
    expect(init?.method).toBe('DELETE');
  });
});

describe('mock notifications API', () => {
  it('has a partner request, an accepted request and an announcement, with full names', () => {
    const items = sampleNotifications(Date.parse('2026-12-16T12:00:00Z'));
    const received = items.find((item) => item.type === 'partner.request-received');
    const accepted = items.find((item) => item.type === 'partner.request-accepted');
    const announcement = items.find((item) => item.type === 'account.announcement');
    expect(received?.body).toBe('Amara Nwosu wants to be your study partner.');
    expect(received?.href).toBe('/partners?tab=requests');
    expect(accepted?.body).toContain('Daniel Mensah accepted your request');
    expect(accepted?.href).toBe('/partners?tab=partners');
    expect(announcement?.actor).toBeNull();
    expect(announcement?.title.length).toBeLessThanOrEqual(50);
    expect(announcement?.body.length).toBeLessThanOrEqual(120);
    // Newest first, and no abbreviated names such as "Sarah K."
    const times = items.map((item) => Date.parse(item.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    for (const item of items) expect(`${item.title} ${item.body}`).not.toMatch(/\b[A-Z]\.(\s|$)/);
  });

  it('deletes one notification, and one that is already gone quietly', async () => {
    const api = createMockNotificationsApi(sampleNotifications());
    const before = await api.list({ limit: 100 });
    const first = before.items[0] as NotificationView;
    await api.remove(first.id);
    await expect(api.remove(first.id)).resolves.toBeUndefined();
    const after = await api.list({ limit: 100 });
    expect(after.items).toHaveLength(before.items.length - 1);
    expect(after.items.some((item) => item.id === first.id)).toBe(false);
    expect(after.unreadCount).toBe(before.unreadCount - (first.isUnread ? 1 : 0));
  });

  it('clears up to a time, keeping newer ones, or everything', async () => {
    const items = [
      notification({ id: 'new', createdAt: '2026-12-16T11:00:00.000Z', isUnread: true }),
      notification({ id: 'mid', createdAt: '2026-12-16T10:00:00.000Z' }),
      notification({ id: 'old', createdAt: '2026-12-15T10:00:00.000Z', isUnread: false }),
    ];
    const api = createMockNotificationsApi(items);
    await expect(api.clear({ upTo: '2026-12-16T10:00:00.000Z' })).resolves.toEqual({
      deleted: 2,
      unreadCount: 1,
    });
    expect((await api.list()).items.map((item) => item.id)).toEqual(['new']);
    await expect(api.clear()).resolves.toEqual({ deleted: 1, unreadCount: 0 });
    expect((await api.list()).items).toEqual([]);
  });

  it('returns the partners and announcements groups, on by default and changeable', async () => {
    const preferences = await createMockNotificationsApi().preferences();
    expect(preferences.groups.map((entry) => entry.group)).toEqual([...PREFERENCE_GROUPS]);
    for (const group of ['partners', 'announcements'] as const) {
      expect(preferences.groups.find((entry) => entry.group === group)).toEqual({
        group,
        email: true,
        push: true,
        canChange: true,
      });
    }
  });
});

describe('feed helpers for delete and clear', () => {
  const feed = {
    pages: [
      {
        items: [
          notification({ id: 'a', createdAt: '2026-12-16T11:00:00.000Z' }),
          notification({ id: 'b', createdAt: '2026-12-16T09:00:00.000Z' }),
        ],
        nextCursor: 'b',
        unreadCount: 2,
      },
      {
        items: [notification({ id: 'c', createdAt: '2026-12-10T09:00:00.000Z' })],
        nextCursor: null,
        unreadCount: 2,
      },
    ],
    pageParams: [null, 'b'],
  };

  it('removes ids across pages without changing the original', () => {
    const next = removeFromFeed(feed, ['b', 'c']);
    expect(feedItems(next).map((item) => item.id)).toEqual(['a']);
    expect(feedItems(feed)).toHaveLength(3);
    expect(removeFromFeed(undefined, ['a'])).toBeUndefined();
  });

  it('clears everything up to a time (all without one)', () => {
    expect(
      feedItems(clearFeedUpTo(feed, '2026-12-16T09:00:00.000Z')).map((item) => item.id),
    ).toEqual(['a']);
    expect(feedItems(clearFeedUpTo(feed))).toEqual([]);
  });

  it('finds the newest loaded notification', () => {
    expect(newestCreatedAt(feed)).toBe('2026-12-16T11:00:00.000Z');
    expect(newestCreatedAt(undefined)).toBeUndefined();
  });
});

describe('pending deletes', () => {
  it('hides, then sends once, then settles', () => {
    let state = pendingDeletesReducer({}, { type: 'hide', id: 'n-1' });
    expect(state).toEqual({ 'n-1': 'waiting' });
    expect(isPendingDelete(state, 'n-1')).toBe(true);
    state = pendingDeletesReducer(state, { type: 'send', id: 'n-1' });
    expect(state).toEqual({ 'n-1': 'deleting' });
    // The toast may report closing twice: the second time changes nothing.
    expect(pendingDeletesReducer(state, { type: 'send', id: 'n-1' })).toBe(state);
    // Too late for Undo while the request runs.
    expect(pendingDeletesReducer(state, { type: 'undo', id: 'n-1' })).toBe(state);
    state = pendingDeletesReducer(state, { type: 'settle', id: 'n-1' });
    expect(state).toEqual({});
    expect(isPendingDelete(state, 'n-1')).toBe(false);
  });

  it('undo brings it back and nothing is sent afterwards', () => {
    let state = pendingDeletesReducer({}, { type: 'hide', id: 'n-1' });
    state = pendingDeletesReducer(state, { type: 'undo', id: 'n-1' });
    expect(state).toEqual({});
    expect(pendingDeletesReducer(state, { type: 'send', id: 'n-1' })).toBe(state);
    expect(pendingDeletesReducer(state, { type: 'settle', id: 'n-1' })).toBe(state);
  });

  it('ignores hiding one twice', () => {
    const state = pendingDeletesReducer({}, { type: 'hide', id: 'n-1' });
    expect(pendingDeletesReducer(state, { type: 'hide', id: 'n-1' })).toBe(state);
  });
});

describe('realtime notification:deleted', () => {
  it('accepts ids or null with the unread count', () => {
    expect(parseRealtimePayload('notification:deleted', { ids: ['n-1'], unreadCount: 2 })).toEqual({
      ids: ['n-1'],
      unreadCount: 2,
    });
    expect(parseRealtimePayload('notification:deleted', { ids: null, unreadCount: 0 })).toEqual({
      ids: null,
      unreadCount: 0,
    });
    expect(parseRealtimePayload('notification:deleted', { unreadCount: 0 })).toBeNull();
  });
});
