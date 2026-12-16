import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { ChatPresence } from '../../websocket/presence';
import type { RealtimePublisher } from '../../websocket/realtime-publisher';
import { NotificationEvents } from './notification-events.service';
import type { NotificationSettingsStore } from './notification-settings.store';
import type { NotificationsService } from './notifications.service';

function setup(options: { status?: string | null; blocks?: number; fail?: boolean } = {}) {
  const prisma = {
    user: {
      findUnique: jest.fn(() =>
        options.fail
          ? Promise.reject(new Error('database down'))
          : Promise.resolve(
              options.status === null ? null : { status: options.status ?? 'ACTIVE' },
            ),
      ),
    },
    userBlock: { count: jest.fn(() => Promise.resolve(options.blocks ?? 0)) },
  };
  const notifications = { create: jest.fn(() => Promise.resolve({ id: 'n1' })) };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const events = new NotificationEvents(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    {} as RealtimePublisher,
    producer as unknown as NotificationsProducer,
    {} as ChatPresence,
    {} as NotificationSettingsStore,
  );
  return { events, prisma, notifications, producer };
}

const RECEIVED = {
  key: 'partner.request-received',
  requestId: 'r1',
  actorId: 'sender',
  recipientId: 'recipient',
} as const;

describe('NotificationEvents.partnerRequestChanged', () => {
  it('tells the recipient in-app and queues push and email', async () => {
    const { events, notifications, producer, prisma } = setup();
    await events.partnerRequestChanged(RECEIVED);
    expect(prisma.userBlock.count).toHaveBeenCalledWith({
      where: {
        OR: [
          { blockerId: 'sender', blockedId: 'recipient' },
          { blockerId: 'recipient', blockedId: 'sender' },
        ],
      },
    });
    expect(notifications.create).toHaveBeenCalledWith('recipient', 'partner.request-received', {
      requestId: 'r1',
      actorId: 'sender',
    });
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'partner.request-received',
      userId: 'recipient',
      ref: { requestId: 'r1', actorId: 'sender' },
    });
  });

  it('tells nobody when either person blocked the other', async () => {
    const { events, notifications, producer } = setup({ blocks: 1 });
    await events.partnerRequestChanged({ ...RECEIVED, key: 'partner.request-accepted' });
    expect(notifications.create).not.toHaveBeenCalled();
    expect(producer.deliver).not.toHaveBeenCalled();
  });

  it('tells nobody who is suspended, blocked, closed or gone', async () => {
    for (const status of ['SUSPENDED', 'BLOCKED', 'DEACTIVATED', null]) {
      const { events, notifications } = setup({ status });
      await events.partnerRequestChanged(RECEIVED);
      expect(notifications.create).not.toHaveBeenCalled();
    }
  });

  it('never fails the request', async () => {
    const { events } = setup({ fail: true });
    await expect(events.partnerRequestChanged(RECEIVED)).resolves.toBeUndefined();
  });
});
