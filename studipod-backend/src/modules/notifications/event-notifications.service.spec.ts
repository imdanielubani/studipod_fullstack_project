import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { EventNotifications } from './event-notifications.service';
import type { NotificationsService } from './notifications.service';

interface Options {
  readonly statuses?: Record<string, string>;
  readonly blocks?: readonly { blockerId: string; blockedId: string }[];
  readonly leads?: readonly string[];
  readonly grouped?: { isNew: boolean } | null;
  readonly message?: Record<string, unknown> | null;
  readonly member?: { mutedAt: Date | null } | null;
  readonly session?: Record<string, unknown> | null;
  readonly claimed?: number;
  readonly requests?: readonly Record<string, unknown>[];
  readonly fail?: boolean;
}

const NOW = new Date('2026-12-16T18:02:00.000Z');

function setup(options: Options = {}) {
  const statuses = options.statuses ?? {};
  const prisma = {
    user: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        options.fail
          ? Promise.reject(new Error('database down'))
          : Promise.resolve({ status: statuses[where.id] ?? 'ACTIVE' }),
      ),
    },
    userBlock: { findMany: jest.fn(() => Promise.resolve(options.blocks ?? [])) },
    groupMember: {
      findMany: jest.fn(() => Promise.resolve((options.leads ?? []).map((userId) => ({ userId })))),
    },
    message: { findUnique: jest.fn(() => Promise.resolve(options.message ?? null)) },
    conversationMember: {
      findUnique: jest.fn(() =>
        Promise.resolve(options.member === undefined ? { mutedAt: null } : options.member),
      ),
    },
    studySession: { findUnique: jest.fn(() => Promise.resolve(options.session ?? null)) },
    studySessionParticipant: {
      updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })),
    },
    connectionRequest: {
      findMany: jest.fn(() => Promise.resolve(options.requests ?? [])),
      updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })),
    },
  };
  const notifications = {
    create: jest.fn(() => Promise.resolve({ id: 'n1' })),
    grouped: jest.fn(() =>
      Promise.resolve(options.grouped === undefined ? { isNew: true } : options.grouped),
    ),
  };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const notices = new EventNotifications(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
  );
  return { notices, prisma, notifications, producer };
}

describe('EventNotifications: study groups', () => {
  it('tells a removed member in-app and queues push and email, without naming anyone', async () => {
    const { notices, notifications, producer } = setup();
    await notices.groupMemberChanged({
      key: 'group.removed',
      groupId: 'g1',
      userId: 'u2',
      actorId: 'u1',
    });
    expect(notifications.create).toHaveBeenCalledWith('u2', 'group.removed', { groupId: 'g1' });
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'group.removed',
      userId: 'u2',
      ref: { groupId: 'g1' },
    });
  });

  it('tells nobody about their own change, or anyone who is not active', async () => {
    const own = setup();
    await own.notices.groupMemberChanged({
      key: 'group.made-owner',
      groupId: 'g1',
      userId: 'u1',
      actorId: 'u1',
    });
    expect(own.notifications.create).not.toHaveBeenCalled();
    const suspended = setup({ statuses: { u2: 'SUSPENDED' } });
    await suspended.notices.groupMemberChanged({
      key: 'group.made-moderator',
      groupId: 'g1',
      userId: 'u2',
      actorId: null,
    });
    expect(suspended.notifications.create).not.toHaveBeenCalled();
    expect(suspended.producer.deliver).not.toHaveBeenCalled();
  });

  it('tells every member but the one who deleted the group', async () => {
    const { notices, notifications } = setup();
    await notices.groupDeleted('g1', ['owner', 'a', 'b', 'a'], 'owner');
    expect((notifications.create.mock.calls as unknown[][]).map((call) => call[0])).toEqual([
      'a',
      'b',
    ]);
    const byAdmin = setup();
    await byAdmin.notices.groupDeleted('g1', ['owner', 'a'], null);
    expect(byAdmin.notifications.create).toHaveBeenCalledTimes(2);
  });

  it('tells leads about a new member, grouped, with one push per window', async () => {
    const { notices, notifications, producer, prisma } = setup({ leads: ['owner', 'mod'] });
    await notices.groupMemberJoined('g1', 'joiner');
    const [leadsQuery] = (prisma.groupMember.findMany.mock.calls as unknown[][])[0] ?? [];
    expect(leadsQuery).toMatchObject({
      where: {
        groupId: 'g1',
        userId: { not: 'joiner' },
        role: { in: ['OWNER', 'MODERATOR'] },
      },
    });
    expect(notifications.grouped).toHaveBeenCalledWith('owner', 'group.member-joined', 'g1', {
      groupId: 'g1',
      actorId: 'joiner',
    });
    expect(producer.deliver).toHaveBeenCalledTimes(2);

    const later = setup({ leads: ['owner'], grouped: { isNew: false } });
    await later.notices.groupMemberJoined('g1', 'joiner');
    expect(later.notifications.grouped).toHaveBeenCalled();
    expect(later.producer.deliver).not.toHaveBeenCalled();
  });

  it('skips leads who blocked the new member or were blocked by them', async () => {
    const { notices, notifications } = setup({
      leads: ['owner', 'mod'],
      blocks: [{ blockerId: 'mod', blockedId: 'joiner' }],
    });
    await notices.groupMemberJoined('g1', 'joiner');
    expect((notifications.grouped.mock.calls as unknown[][]).map((call) => call[0])).toEqual([
      'owner',
    ]);
  });
});

describe('EventNotifications: reactions', () => {
  const REACTION = {
    conversationId: 'c1',
    messageId: 'm1',
    reactorId: 'reactor',
    emoji: '👍',
  } as const;
  const MESSAGE = {
    senderId: 'author',
    removedAt: null,
    deletedAt: null,
    sender: { status: 'ACTIVE' },
  };

  it('tells the author, grouped per message, and pushes once per window', async () => {
    const { notices, notifications, producer } = setup({ message: MESSAGE });
    await notices.messageReacted(REACTION);
    const ref = { conversationId: 'c1', messageId: 'm1', actorId: 'reactor', reaction: '👍' };
    expect(notifications.grouped).toHaveBeenCalledWith('author', 'message.reaction', 'm1', ref);
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'message.reaction',
      userId: 'author',
      ref,
    });
    const again = setup({ message: MESSAGE, grouped: { isNew: false } });
    await again.notices.messageReacted(REACTION);
    expect(again.producer.deliver).not.toHaveBeenCalled();
  });

  it('never for your own reaction, a removed or deleted message, or an inactive author', async () => {
    for (const message of [
      { ...MESSAGE, senderId: 'reactor' },
      { ...MESSAGE, removedAt: new Date() },
      { ...MESSAGE, deletedAt: new Date() },
      { ...MESSAGE, sender: { status: 'SUSPENDED' } },
      null,
    ]) {
      const { notices, notifications } = setup({ message });
      await notices.messageReacted(REACTION);
      expect(notifications.grouped).not.toHaveBeenCalled();
    }
  });

  it('never between people who blocked each other, or to someone who left the chat', async () => {
    const blocked = setup({
      message: MESSAGE,
      blocks: [{ blockerId: 'author', blockedId: 'reactor' }],
    });
    await blocked.notices.messageReacted(REACTION);
    expect(blocked.notifications.grouped).not.toHaveBeenCalled();
    const left = setup({ message: MESSAGE, member: null });
    await left.notices.messageReacted(REACTION);
    expect(left.notifications.grouped).not.toHaveBeenCalled();
  });

  it('keeps muted conversations to the in-app notice', async () => {
    const { notices, notifications, producer } = setup({
      message: MESSAGE,
      member: { mutedAt: new Date() },
    });
    await notices.messageReacted(REACTION);
    expect(notifications.grouped).toHaveBeenCalled();
    expect(producer.deliver).not.toHaveBeenCalled();
  });
});

describe('EventNotifications: partner waiting in the room', () => {
  const seat = (userId: string, joined: boolean, extra: Record<string, unknown> = {}) => ({
    userId,
    response: 'ACCEPTED',
    leftAt: null,
    roomJoinedAt: joined ? new Date('2026-12-16T17:59:00.000Z') : null,
    ...extra,
  });
  const session = (participants: unknown[], extra: Record<string, unknown> = {}) => ({
    status: 'CONFIRMED',
    endsAt: new Date('2026-12-16T19:00:00.000Z'),
    participants,
    ...extra,
  });

  it('tells those booked in who have not joined, once (claimed first)', async () => {
    const { notices, notifications, producer, prisma } = setup({
      session: session([seat('joiner', true), seat('late', false), seat('here', true)]),
    });
    await expect(notices.partnerWaiting('s1', 'joiner', NOW)).resolves.toBe(1);
    expect(prisma.studySessionParticipant.updateMany).toHaveBeenCalledWith({
      where: { sessionId: 's1', userId: 'late', roomJoinedAt: null, waitingNoticeAt: null },
      data: { waitingNoticeAt: NOW },
    });
    expect(notifications.create).toHaveBeenCalledWith('late', 'session.partner-waiting', {
      sessionId: 's1',
      actorId: 'joiner',
    });
    expect(producer.deliver).toHaveBeenCalledTimes(1);
  });

  it('tells nobody twice, nobody who left or declined, and nothing once it ended', async () => {
    const twice = setup({
      session: session([seat('joiner', true), seat('late', false)]),
      claimed: 0,
    });
    await expect(twice.notices.partnerWaiting('s1', 'joiner', NOW)).resolves.toBe(0);
    expect(twice.notifications.create).not.toHaveBeenCalled();

    const gone = setup({
      session: session([
        seat('joiner', true),
        seat('left', false, { leftAt: new Date() }),
        seat('declined', false, { response: 'DECLINED' }),
      ]),
    });
    await gone.notices.partnerWaiting('s1', 'joiner', NOW);
    expect(gone.notifications.create).not.toHaveBeenCalled();

    for (const extra of [{ status: 'CANCELLED' }, { endsAt: NOW }]) {
      const over = setup({ session: session([seat('joiner', true), seat('late', false)], extra) });
      await over.notices.partnerWaiting('s1', 'joiner', NOW);
      expect(over.notifications.create).not.toHaveBeenCalled();
    }
  });

  it('needs the joiner to really be in the room, and respects blocks', async () => {
    const notJoined = setup({ session: session([seat('joiner', false), seat('late', false)]) });
    await notJoined.notices.partnerWaiting('s1', 'joiner', NOW);
    expect(notJoined.notifications.create).not.toHaveBeenCalled();
    const blocked = setup({
      session: session([seat('joiner', true), seat('late', false)]),
      blocks: [{ blockerId: 'late', blockedId: 'joiner' }],
    });
    await blocked.notices.partnerWaiting('s1', 'joiner', NOW);
    expect(blocked.notifications.create).not.toHaveBeenCalled();
  });
});

describe('EventNotifications: partner requests about to expire', () => {
  const REQUEST = {
    id: 'r1',
    senderId: 'sender',
    recipientId: 'recipient',
    sender: { status: 'ACTIVE' },
  };

  it('finds pending requests expiring within 24 hours, at least 12 hours old', async () => {
    const { notices, prisma, notifications, producer } = setup({ requests: [REQUEST] });
    await expect(notices.requestsExpiring(NOW)).resolves.toEqual({ reminded: 1 });
    expect(prisma.connectionRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PENDING',
          expiryRemindedAt: null,
          expiresAt: { gt: NOW, lte: new Date('2026-12-17T18:02:00.000Z') },
          createdAt: { lte: new Date('2026-12-16T06:02:00.000Z') },
        },
      }),
    );
    expect(prisma.connectionRequest.updateMany).toHaveBeenCalledWith({
      where: { id: 'r1', status: 'PENDING', expiryRemindedAt: null },
      data: { expiryRemindedAt: NOW },
    });
    const ref = { requestId: 'r1', actorId: 'sender' };
    expect(notifications.create).toHaveBeenCalledWith('recipient', 'partner.request-expiring', ref);
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'partner.request-expiring',
      userId: 'recipient',
      ref,
    });
  });

  it('reminds once: a request another sweep claimed is skipped', async () => {
    const { notices, notifications } = setup({ requests: [REQUEST], claimed: 0 });
    await expect(notices.requestsExpiring(NOW)).resolves.toEqual({ reminded: 0 });
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('skips blocks either way and accounts that are not active', async () => {
    const blocked = setup({
      requests: [REQUEST],
      blocks: [{ blockerId: 'sender', blockedId: 'recipient' }],
    });
    await blocked.notices.requestsExpiring(NOW);
    expect(blocked.notifications.create).not.toHaveBeenCalled();
    const senderGone = setup({ requests: [{ ...REQUEST, sender: { status: 'DEACTIVATED' } }] });
    await senderGone.notices.requestsExpiring(NOW);
    expect(senderGone.notifications.create).not.toHaveBeenCalled();
    const recipientSuspended = setup({
      requests: [REQUEST],
      statuses: { recipient: 'SUSPENDED' },
    });
    await recipientSuspended.notices.requestsExpiring(NOW);
    expect(recipientSuspended.notifications.create).not.toHaveBeenCalled();
  });

  it('never throws', async () => {
    const { notices } = setup({ fail: true });
    await expect(
      notices.groupMemberChanged({
        key: 'group.removed',
        groupId: 'g',
        userId: 'u',
        actorId: null,
      }),
    ).resolves.toBeUndefined();
  });
});
