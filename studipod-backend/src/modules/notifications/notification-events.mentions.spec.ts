import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { ChatPresence } from '../../websocket/presence';
import type { RealtimePublisher } from '../../websocket/realtime-publisher';
import { NotificationEvents } from './notification-events.service';
import type { NotificationSettingsStore } from './notification-settings.store';
import type { NotificationsService } from './notifications.service';

function setup(blocks: { blockerId: string; blockedId: string }[] = []) {
  const prisma = {
    conversation: { findUnique: jest.fn(() => Promise.resolve({ groupId: 'g1' })) },
    conversationMember: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { userId: 'sender', mutedAt: null },
          { userId: 'plain', mutedAt: null },
          { userId: 'muted', mutedAt: new Date() },
          { userId: 'mentioned', mutedAt: null },
          { userId: 'mutedMentioned', mutedAt: new Date() },
          { userId: 'blockedMentioned', mutedAt: null },
        ]),
      ),
    },
    userBlock: { findMany: jest.fn(() => Promise.resolve(blocks)) },
  };
  const notifications = { messageReceived: jest.fn(() => Promise.resolve({ id: 'n' })) };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const realtime = { messageCreated: jest.fn() };
  const events = new NotificationEvents(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    realtime as unknown as RealtimePublisher,
    producer as unknown as NotificationsProducer,
    {} as ChatPresence,
    {} as NotificationSettingsStore,
  );
  return { events, notifications, producer };
}

const keyFor = (calls: unknown[][], userId: string) =>
  calls.find((call) => call[0] === userId)?.[2] ?? null;

describe('NotificationEvents.groupMessageSent with mentions', () => {
  it('sends "mentioned you" to mentioned people, even when they muted the group', async () => {
    const { events, notifications, producer } = setup([
      { blockerId: 'blockedMentioned', blockedId: 'sender' },
    ]);
    await events.groupMessageSent({
      conversationId: 'c1',
      messageId: 'm1',
      senderId: 'sender',
      mentionedIds: ['mentioned', 'mutedMentioned', 'blockedMentioned'],
    });
    const calls = notifications.messageReceived.mock.calls as unknown[][];
    expect(keyFor(calls, 'plain')).toBe('group.message');
    expect(keyFor(calls, 'mentioned')).toBe('group.mention');
    expect(keyFor(calls, 'mutedMentioned')).toBe('group.mention');
    // Muted and not mentioned: nothing. Blocked either way: nothing, mention or not.
    expect(keyFor(calls, 'muted')).toBeNull();
    expect(keyFor(calls, 'blockedMentioned')).toBeNull();
    expect(keyFor(calls, 'sender')).toBeNull();
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'group.mention',
      userId: 'mutedMentioned',
      ref: { conversationId: 'c1', messageId: 'm1', actorId: 'sender', groupId: 'g1' },
      channels: ['push'],
    });
  });

  it('works as before without mentions', async () => {
    const { events, notifications } = setup();
    await events.groupMessageSent({ conversationId: 'c1', messageId: 'm1', senderId: 'sender' });
    const keys = (notifications.messageReceived.mock.calls as unknown[][]).map((c) => c[2]);
    expect(keys).toEqual(['group.message', 'group.message', 'group.message']);
  });
});
