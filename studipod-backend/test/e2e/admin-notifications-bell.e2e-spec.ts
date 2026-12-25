import { AdminBell } from '../../src/modules/admin/bell/admin-bell.service';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import { adminWith, caller, data, errorOf, roleWith } from './support/admin-team-helpers';
import { createTestApp, resetState, type TestApp } from './support/test-app';

jest.setTimeout(120_000);

let t: TestApp;

interface Notice {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string | null;
  readAt: string | null;
}

interface NoticePage {
  items: Notice[];
  unreadCount: number;
  nextCursor: string | null;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  jest.restoreAllMocks();
});

describe('Admin header bell', () => {
  it('lists my notices newest first, pages them and counts the unread ones', async () => {
    const call = caller(t);
    const ada = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const grace = await adminWith(t, 'grace@studipod.com', 'Grace', 'Hopper');
    const bell = t.app.get(AdminBell);
    for (const title of ['First', 'Second', 'Third']) {
      await bell.notify([ada.id], { type: 'resource.added', title, link: '/resources' });
    }
    await bell.notify([grace.id], { type: 'resource.added', title: 'Only Grace' });

    const first = data<NoticePage>(await call('GET', '/admin/notifications?limit=2', ada.token));
    expect(first.items.map((item) => item.title)).toEqual(['Third', 'Second']);
    expect(first.unreadCount).toBe(3);
    expect(first.nextCursor).toBe(first.items[1]?.id);
    const second = data<NoticePage>(
      await call('GET', `/admin/notifications?limit=2&before=${first.nextCursor}`, ada.token),
    );
    expect(second.items.map((item) => item.title)).toEqual(['First']);
    expect(second.nextCursor).toBeNull();
    expect(
      data<NoticePage>(await call('GET', '/admin/notifications', grace.token)).items.map(
        (item) => item.title,
      ),
    ).toEqual(['Only Grace']);
  });

  it('marks one or all read, only my own, and sends the new count live', async () => {
    const call = caller(t);
    const ada = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const grace = await adminWith(t, 'grace@studipod.com', 'Grace', 'Hopper');
    const read = jest.spyOn(t.app.get(RealtimePublisher), 'adminNotificationRead');
    const bell = t.app.get(AdminBell);
    await bell.notify([ada.id], { type: 't', title: 'One' });
    await bell.notify([ada.id], { type: 't', title: 'Two' });
    await bell.notify([grace.id], { type: 't', title: 'Grace' });
    const [newest] = data<NoticePage>(await call('GET', '/admin/notifications', ada.token)).items;
    const graceNotice = data<NoticePage>(await call('GET', '/admin/notifications', grace.token))
      .items[0];

    const marked = await call('POST', `/admin/notifications/${newest?.id}/read`, ada.token);
    expect(marked.statusCode).toBe(200);
    expect(data<{ unreadCount: number }>(marked).unreadCount).toBe(1);
    expect(read).toHaveBeenCalledWith(ada.id, 1);
    // Marking it again changes nothing.
    expect(
      data<{ unreadCount: number }>(
        await call('POST', `/admin/notifications/${newest?.id}/read`, ada.token),
      ).unreadCount,
    ).toBe(1);

    const notMine = await call('POST', `/admin/notifications/${graceNotice?.id}/read`, ada.token);
    expect(notMine.statusCode).toBe(404);
    expect(errorOf(notMine).code).toBe('admin_notifications.not_found');
    const badId = await call('POST', '/admin/notifications/not-a-uuid/read', ada.token);
    expect(badId.statusCode).toBe(400);

    const all = await call('POST', '/admin/notifications/read-all', ada.token);
    expect(data<{ unreadCount: number }>(all).unreadCount).toBe(0);
    expect(read).toHaveBeenLastCalledWith(ada.id, 0);
    expect(
      data<NoticePage>(await call('GET', '/admin/notifications', grace.token)).unreadCount,
    ).toBe(1);
  });

  it('raises notices for holders of a permission with an admin-notifications:new event', async () => {
    await roleWith(t, 'resource-viewer', ['resources.view']);
    await roleWith(t, 'feed-only', ['feed.view']);
    const viewer = await adminWith(t, 'viewer@studipod.com', 'Grace', 'Hopper', [
      'resource-viewer',
    ]);
    const outsider = await adminWith(t, 'outsider@studipod.com', 'Alan', 'Turing', ['feed-only']);
    const superAdmin = await adminWith(t, 'ada@studipod.com', 'Ada', 'Lovelace');
    const created = jest.spyOn(t.app.get(RealtimePublisher), 'adminNotificationCreated');

    const sent = await t.app.get(AdminBell).notifyHolders('resources.view', {
      type: 'resource.added',
      title: 'New resource from Amara Nwosu',
      link: '/resources/abc',
    });
    expect(sent).toBe(2);
    const targets = created.mock.calls.map(([adminId]) => adminId).sort();
    expect(targets).toEqual([viewer.id, superAdmin.id].sort());
    expect(targets).not.toContain(outsider.id);
  });

  it('needs an administrator session', async () => {
    const call = caller(t);
    expect((await call('GET', '/admin/notifications')).statusCode).toBe(401);
    expect((await call('POST', '/admin/notifications/read-all')).statusCode).toBe(401);
  });
});
