import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { RealtimePublisher } from '../../websocket/realtime-publisher';
import type { NotificationContentService } from './notification-content.service';
import type { NotificationDeliveryLog } from './notification-delivery-log';
import type { NotificationSettingsStore } from './notification-settings.store';
import { NotificationsService } from './notifications.service';

function setup(deleted: number, unread = 2) {
  const prisma = {
    notification: {
      deleteMany: jest.fn(() => Promise.resolve({ count: deleted })),
      count: jest.fn(() => Promise.resolve(unread)),
    },
  };
  const realtime = { notificationDeleted: jest.fn() };
  const service = new NotificationsService(
    prisma as unknown as PrismaService,
    {} as NotificationContentService,
    {} as NotificationSettingsStore,
    {} as NotificationDeliveryLog,
    realtime as unknown as RealtimePublisher,
    {} as ObjectStorage,
  );
  return { service, prisma, realtime };
}

describe('NotificationsService: deleting', () => {
  it('deletes one of this person’s notifications and tells their other tabs', async () => {
    const { service, prisma, realtime } = setup(1, 4);
    await expect(service.remove('u1', 'n1')).resolves.toBe(true);
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { id: 'n1', userId: 'u1' },
    });
    expect(realtime.notificationDeleted).toHaveBeenCalledWith('u1', ['n1'], 4);
  });

  it('says so when the notification isn’t theirs or is already gone', async () => {
    const { service, realtime } = setup(0);
    await expect(service.remove('u1', 'n1')).resolves.toBe(false);
    expect(realtime.notificationDeleted).not.toHaveBeenCalled();
  });

  it('clears everything up to the time given, read or not', async () => {
    const { service, prisma, realtime } = setup(7, 1);
    const upTo = new Date('2026-12-16T09:30:00.000Z');
    await expect(service.clear('u1', upTo)).resolves.toEqual({ deleted: 7, unreadCount: 1 });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'u1', createdAt: { lte: upTo } },
    });
    expect(realtime.notificationDeleted).toHaveBeenCalledWith('u1', null, 1);
  });

  it('clears all without a time, and stays quiet when there was nothing', async () => {
    const { service, prisma, realtime } = setup(0, 0);
    await expect(service.clear('u1')).resolves.toEqual({ deleted: 0, unreadCount: 0 });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
    expect(realtime.notificationDeleted).not.toHaveBeenCalled();
  });
});
