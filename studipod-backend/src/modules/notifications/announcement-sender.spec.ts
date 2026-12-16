import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { AuditLogService } from '../admin/audit-logs/audit-log.service';
import { AnnouncementSender, announcementChannels } from './announcement-sender.service';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';
import type { NotificationsService } from './notifications.service';

const CONFIRMED = new Date('2026-12-16T09:00:00.000Z');
const NOW = new Date('2026-12-16T09:01:00.000Z');

interface SetupOptions {
  people: string[];
  already?: string[];
  row?: object | null;
  /** Other announcements' sending times, for the 10-minute rule at start. */
  others?: object[];
  /** What the start's conditional update changes. */
  claimed?: number;
}

function setup(options: SetupOptions) {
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
  const tx = {
    $executeRaw: jest.fn(() => Promise.resolve(0)),
    announcement: {
      findMany: jest.fn(() => Promise.resolve(options.others ?? [])),
      updateMany: jest.fn(() => Promise.resolve({ count: options.claimed ?? 1 })),
    },
  };
  const prisma = {
    $transaction: jest.fn((work: (client: typeof tx) => Promise<unknown>) => work(tx)),
    announcement: {
      findUnique: jest.fn(() => Promise.resolve(row)),
      findMany: jest.fn(() => Promise.resolve([{ id: 'a1' }, { id: 'a2' }])),
      update: jest.fn(() => Promise.resolve({})),
      updateMany: jest.fn(() => Promise.resolve({ count: 1 })),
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
    announcementStart: jest.fn(() => Promise.resolve(true)),
  };
  const audit = { recordSafely: jest.fn(() => Promise.resolve()) };
  const sender = new AnnouncementSender(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
    audit as unknown as AuditLogService,
  );
  return { sender, prisma, tx, notifications, producer, audit };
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

  it('sends only to the audience, and only to people who joined before it started', async () => {
    const started = new Date('2026-12-16T09:00:30.000Z');
    const { sender, prisma } = setup({
      people: ['u1'],
      row: {
        id: 'a1',
        status: 'queued',
        push: false,
        email: false,
        confirmedAt: new Date('2026-12-15T09:00:00.000Z'),
        startedAt: started,
        audience: { countries: ['GB'], exams: ['frca'], verifiedOnly: true },
        cursor: null,
      },
    });
    await sender.sendBatch('a1', NOW);
    const where = (prisma.user.findMany.mock.calls[0] as unknown as [{ where: object }])[0].where;
    expect(where).toMatchObject({
      status: 'ACTIVE',
      emailVerifiedAt: { not: null },
      createdAt: { lte: started },
    });
    expect(JSON.stringify(where)).toContain('"homeCountry"');
    expect(JSON.stringify(where)).toContain('"examId":"frca"');
  });
});

describe('AnnouncementSender: scheduled announcements', () => {
  const DUE = new Date('2026-12-16T09:00:00.000Z');
  const scheduled = (overrides: object = {}) => ({
    id: 'a1',
    status: 'scheduled',
    scheduledAt: DUE,
    ...overrides,
  });

  it('starts one that is due: queued, start time saved, first batch queued, audited', async () => {
    const { sender, tx, producer, audit } = setup({ people: [], row: scheduled() });
    await expect(sender.start('a1', NOW)).resolves.toEqual({ status: 'started' });
    expect(tx.$executeRaw).toHaveBeenCalled();
    expect(tx.announcement.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', status: 'scheduled' },
      data: { status: 'queued', startedAt: NOW },
    });
    expect(producer.announcement).toHaveBeenCalledWith({ announcementId: 'a1' });
    expect(audit.recordSafely).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'admin.notifications.announcement_started',
        metadata: expect.objectContaining({ announcementId: 'a1' }) as unknown,
      }),
    );
  });

  it('skips one that was cancelled or already started', async () => {
    for (const row of [
      null,
      scheduled({ status: 'cancelled' }),
      scheduled({ status: 'sending' }),
    ]) {
      const { sender, producer } = setup({ people: [], row });
      await expect(sender.start('a1', NOW)).resolves.toEqual({ status: 'skipped' });
      expect(producer.announcement).not.toHaveBeenCalled();
    }
    // Cancelled between reading it and claiming it.
    const raced = setup({ people: [], row: scheduled(), claimed: 0 });
    await expect(raced.sender.start('a1', NOW)).resolves.toEqual({ status: 'skipped' });
    expect(raced.producer.announcement).not.toHaveBeenCalled();
  });

  it('waits for its time when the job runs early', async () => {
    const later = new Date(NOW.getTime() + 60_000);
    const { sender, producer, tx } = setup({ people: [], row: scheduled({ scheduledAt: later }) });
    await expect(sender.start('a1', NOW)).resolves.toEqual({
      status: 'waiting',
      until: later.toISOString(),
    });
    expect(producer.announcementStart).toHaveBeenCalledWith({ announcementId: 'a1' }, later, NOW);
    expect(tx.announcement.updateMany).not.toHaveBeenCalled();
  });

  it('waits 10 minutes after another one that just started', async () => {
    const other = new Date(NOW.getTime() - 3 * 60_000);
    const { sender, producer, tx } = setup({
      people: [],
      row: scheduled(),
      others: [{ status: 'sending', scheduledAt: null, startedAt: other, confirmedAt: other }],
    });
    const until = new Date(other.getTime() + 10 * 60_000);
    await expect(sender.start('a1', NOW)).resolves.toEqual({
      status: 'postponed',
      until: until.toISOString(),
    });
    expect(tx.announcement.updateMany).not.toHaveBeenCalled();
    expect(producer.announcementStart).toHaveBeenCalledWith({ announcementId: 'a1' }, until, NOW);
  });

  it('puts it back to scheduled and fails the job when the first batch can’t be queued', async () => {
    const { sender, prisma, producer } = setup({ people: [], row: scheduled() });
    producer.announcement.mockResolvedValueOnce(false);
    await expect(sender.start('a1', NOW)).rejects.toThrow('first announcement batch');
    expect(prisma.announcement.updateMany).toHaveBeenCalledWith({
      where: { id: 'a1', status: 'queued', cursor: null },
      data: { status: 'scheduled', startedAt: null },
    });
  });

  it('sweeps up due ones whose start job was lost', async () => {
    const { sender, prisma } = setup({ people: [], row: scheduled() });
    await expect(sender.sweep(NOW)).resolves.toEqual({ started: 2 });
    expect(prisma.announcement.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'scheduled', scheduledAt: { lte: NOW } } }),
    );
  });
});
