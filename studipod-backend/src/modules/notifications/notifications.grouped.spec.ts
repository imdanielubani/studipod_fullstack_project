import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { RealtimePublisher } from '../../websocket/realtime-publisher';
import type { NotificationContentService } from './notification-content.service';
import type { NotificationDeliveryLog } from './notification-delivery-log';
import type { NotificationSettingsStore } from './notification-settings.store';
import { NotificationsService, mergeActors } from './notifications.service';

const NOW = new Date('2026-12-16T12:00:00.000Z');

function setup(unread: { id: string; data: Record<string, unknown> } | null, enabled = true) {
  const prisma = {
    notification: {
      findFirst: jest.fn(() => Promise.resolve(unread)),
      update: jest.fn(() => Promise.resolve({})),
      create: jest.fn(() => Promise.resolve({ id: 'new' })),
      count: jest.fn(() => Promise.resolve(4)),
      updateMany: jest.fn(() => Promise.resolve({ count: 2 })),
    },
  };
  const realtime = { notificationCreated: jest.fn(), notificationRead: jest.fn() };
  const log = { open: jest.fn(() => Promise.resolve('d1')) };
  const settings = { template: jest.fn(() => Promise.resolve({ isEnabled: enabled })) };
  const service = new NotificationsService(
    prisma as unknown as PrismaService,
    {} as NotificationContentService,
    settings as unknown as NotificationSettingsStore,
    log as unknown as NotificationDeliveryLog,
    realtime as unknown as RealtimePublisher,
    {} as ObjectStorage,
  );
  return { service, prisma, realtime, log };
}

const REF = { groupId: 'g1', actorId: 'b' };

describe('NotificationsService.grouped', () => {
  it('starts a notice for the thread with the first person', async () => {
    const { service, prisma, realtime } = setup(null);
    const notice = await service.grouped('lead', 'group.member-joined', 'g1', REF, NOW);
    expect(notice).toEqual({ id: 'new', unreadCount: 4, isNew: true, emailPlanned: false });
    expect(prisma.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'lead',
        type: 'group.member-joined',
        threadKey: 'g1',
        data: { ...REF, actorIds: 'b', count: 1, startedAt: NOW.toISOString() },
        createdAt: NOW,
      },
      select: { id: true },
    });
    expect(realtime.notificationCreated).toHaveBeenCalledWith('lead', 'new', 4);
  });

  it('adds people to an unread notice within the hour, without another push', async () => {
    const startedAt = new Date(NOW.getTime() - 20 * 60_000).toISOString();
    const { service, prisma } = setup({
      id: 'n1',
      data: { groupId: 'g1', actorId: 'a', actorIds: 'a', count: 1, startedAt },
    });
    const notice = await service.grouped('lead', 'group.member-joined', 'g1', REF, NOW);
    expect(notice?.isNew).toBe(false);
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'n1' },
      data: {
        data: { groupId: 'g1', actorId: 'b', actorIds: 'a,b', count: 2, startedAt },
        createdAt: NOW,
      },
    });
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('counts each person once and opens a new window (and push) after an hour', async () => {
    const startedAt = new Date(NOW.getTime() - 61 * 60_000).toISOString();
    const { service, prisma } = setup({
      id: 'n1',
      data: { actorIds: 'a,b', count: 2, startedAt },
    });
    const notice = await service.grouped('lead', 'message.reaction', 'm1', REF, NOW);
    expect(notice?.isNew).toBe(true);
    const [update] = (prisma.notification.update.mock.calls as unknown[][])[0] ?? [];
    expect(update).toMatchObject({
      data: { data: { actorIds: 'a,b', count: 2, startedAt: NOW.toISOString() } },
    });
  });

  it('writes nothing new when an administrator turned the in-app words off', async () => {
    const { service, prisma } = setup(null, false);
    await expect(service.grouped('lead', 'message.reaction', 'm1', REF, NOW)).resolves.toBeNull();
    expect(prisma.notification.create).not.toHaveBeenCalled();
  });

  it('keeps the newest 50 people, newest last', () => {
    expect(mergeActors('a,b,c', 'b')).toEqual(['a', 'c', 'b']);
    expect(mergeActors(undefined, 'a')).toEqual(['a']);
    const many = Array.from({ length: 50 }, (_, i) => `u${i}`).join(',');
    const merged = mergeActors(many, 'new');
    expect(merged).toHaveLength(50);
    expect(merged.at(-1)).toBe('new');
    expect(merged[0]).toBe('u1');
  });
});

describe('NotificationsService.readConversation', () => {
  it('reads message, group message and mention notices, and reactions in the chat', async () => {
    const { service, prisma, realtime } = setup(null);
    await service.readConversation('me', 'c1');
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: {
        userId: 'me',
        readAt: null,
        OR: [
          {
            type: { in: ['message.received', 'group.message', 'group.mention'] },
            threadKey: 'c1',
          },
          { type: 'message.reaction', data: { path: ['conversationId'], equals: 'c1' } },
        ],
      },
      data: { readAt: expect.any(Date) as Date },
    });
    expect(realtime.notificationRead).toHaveBeenCalledWith('me', 4);
  });
});
