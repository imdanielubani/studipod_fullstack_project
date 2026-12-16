import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { AnnouncementSender, announcementChannels } from './announcement-sender.service';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';
import type { NotificationsService } from './notifications.service';

const CONFIRMED = new Date('2026-12-16T09:00:00.000Z');
const NOW = new Date('2026-12-16T09:01:00.000Z');

function setup(options: { people: string[]; already?: string[]; row?: object | null }) {
  const row =
    options.row === undefined
      ? {
          id: 'a1',
          status: 'queued',
          push: true,
          email: false,
          confirmedAt: CONFIRMED,
          cursor: null,
        }
      : options.row;
  const prisma = {
    announcement: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      update: jest.fn(() => Promise.resolve({})),
    },
    user: {
      findMany: jest.fn(() => Promise.resolve(options.people.map((id) => ({ id })))),
    },
    notification: {
      findMany: jest.fn(() =>
        Promise.resolve((options.already ?? []).map((userId) => ({ userId }))),
      ),
    },
  };
  const notifications = { create: jest.fn(() => Promise.resolve({ id: 'n' })) };
  const producer = {
    deliver: jest.fn(() => Promise.resolve(true)),
    announcement: jest.fn(() => Promise.resolve(true)),
  };
  const sender = new AnnouncementSender(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
  );
  return { sender, prisma, notifications, producer };
}

describe('AnnouncementSender', () => {
  it('queues only the channels the administrator chose', () => {
    expect(announcementChannels({ push: true, email: true })).toEqual(['push', 'email']);
    expect(announcementChannels({ push: false, email: true })).toEqual(['email']);
    expect(announcementChannels({ push: false, email: false })).toEqual([]);
  });

  it('sends the last batch: in-app for everyone not reached yet, push queued, then sent', async () => {
    const { sender, prisma, notifications, producer } = setup({
      people: ['u1', 'u2', 'u3'],
      already: ['u2'],
    });
    await expect(sender.sendBatch('a1', NOW)).resolves.toEqual({
      status: 'sent',
      reached: 3,
      created: 2,
    });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'ACTIVE', createdAt: { lte: CONFIRMED } },
        orderBy: { id: 'asc' },
      }),
    );
    expect(notifications.create).toHaveBeenCalledTimes(2);
    expect(notifications.create).toHaveBeenCalledWith('u1', 'account.announcement', {
      announcementId: 'a1',
    });
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'account.announcement',
      userId: 'u3',
      ref: { announcementId: 'a1' },
      channels: ['push'],
    });
    expect(producer.deliver).toHaveBeenCalledTimes(2);
    expect(prisma.announcement.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: { status: 'sent', inAppCount: { increment: 2 }, cursor: 'u3', sentAt: NOW },
    });
    expect(producer.announcement).not.toHaveBeenCalled();
  });

  it('carries on from the cursor and queues the next batch when this one is full', async () => {
    const people = Array.from({ length: RULES.announcementBatchSize }, (_v, i) => `u${i}`);
    const { sender, prisma, producer } = setup({
      people,
      row: {
        id: 'a1',
        status: 'sending',
        push: false,
        email: false,
        confirmedAt: CONFIRMED,
        cursor: 'u0000',
      },
    });
    const result = await sender.sendBatch('a1', NOW);
    expect(result).toMatchObject({ status: 'sending', reached: RULES.announcementBatchSize });
    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'ACTIVE', createdAt: { lte: CONFIRMED }, id: { gt: 'u0000' } },
      }),
    );
    expect(producer.deliver).not.toHaveBeenCalled();
    expect(producer.announcement).toHaveBeenCalledWith({
      announcementId: 'a1',
      after: people.at(-1),
    });
  });

  it('fails the job when the next batch cannot be queued, so it is tried again', async () => {
    const people = Array.from({ length: RULES.announcementBatchSize }, (_v, i) => `u${i}`);
    const { sender, producer } = setup({ people });
    producer.announcement.mockResolvedValueOnce(false);
    await expect(sender.sendBatch('a1', NOW)).rejects.toThrow('next announcement batch');
  });

  it('skips announcements that are not confirmed, already sent or gone', async () => {
    for (const row of [
      null,
      { id: 'a1', status: 'awaiting-code', push: true, email: true, confirmedAt: null },
      { id: 'a1', status: 'sent', push: true, email: true, confirmedAt: CONFIRMED },
    ]) {
      const { sender, notifications } = setup({ people: ['u1'], row });
      await expect(sender.sendBatch('a1', NOW)).resolves.toEqual({ status: 'skipped' });
      expect(notifications.create).not.toHaveBeenCalled();
    }
  });
});
