import type { PrismaService } from '../../database/prisma.service';
import type { VerificationRemindersService } from '../../gateway/candidate-auth/verification-reminders.service';
import type { DataExportBuilder } from '../../modules/data-export/data-export-builder.service';
import type { AnnouncementSender } from '../../modules/notifications/announcement-sender.service';
import {
  RetryableDeliveryError,
  type NotificationDispatcher,
} from '../../modules/notifications/notification-dispatcher.service';
import type { GroupDigestService } from '../../modules/notifications/group-digest.service';
import type { NotificationPreferencesService } from '../../modules/notifications/notification-preferences.service';
import type { NotificationSettingsStore } from '../../modules/notifications/notification-settings.store';
import type { NotificationsService } from '../../modules/notifications/notifications.service';
import type { ScheduledNoticesService } from '../../modules/notifications/scheduled-notices.service';
import type { EventNotifications } from '../../modules/notifications/event-notifications.service';
import { REMINDER_RULE_DEFAULTS } from '../../modules/notifications/reminder-rules';
import type { DeliverJob } from '../jobs/notification-jobs';
import type { NotificationsProducer } from '../producers/notifications.producer';
import { NotificationsProcessor, type ProcessedJob } from './notifications.processor';

const STARTS_AT = '2026-12-20T18:00:00.000Z';

function setup(session: unknown = null, remindersOff: readonly string[] = []) {
  const dispatcher = {
    deliver: jest.fn(() => Promise.resolve({ status: 'delivered', deliveryId: 'd1' })),
  };
  const notifications = { create: jest.fn(() => Promise.resolve(null)) };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const verifyReminders = { run: jest.fn(() => Promise.resolve({ sent: 1, skipped: 0 })) };
  const dataExports = {
    build: jest.fn(() => Promise.resolve('ready')),
    sweep: jest.fn(() => Promise.resolve({ built: 0, expired: 2 })),
  };
  const announcements = {
    sendBatch: jest.fn(() => Promise.resolve({ status: 'sent', reached: 3, created: 3 })),
    start: jest.fn(() => Promise.resolve({ status: 'started' })),
    sweep: jest.fn(() => Promise.resolve({ started: 1 })),
  };
  const scheduledNotices = {
    runHourly: jest.fn(() => Promise.resolve({ finishSetup: 1 })),
    runDaily: jest.fn(() => Promise.resolve({ newExams: 0 })),
  };
  const eventNotices = {
    partnerWaiting: jest.fn(() => Promise.resolve(1)),
    requestsExpiring: jest.fn(() => Promise.resolve({ reminded: 2 })),
  };
  const prisma = {
    userBlock: { count: jest.fn(() => Promise.resolve(0)) },
    studySession: { findUnique: jest.fn(() => Promise.resolve(session)) },
    notificationDelivery: { deleteMany: jest.fn(() => Promise.resolve({ count: 3 })) },
    notification: { deleteMany: jest.fn(() => Promise.resolve({ count: 2 })) },
  };
  const groupDigests = { send: jest.fn(() => Promise.resolve({ status: 'sent', updates: 2 })) };
  const processor = new NotificationsProcessor(
    prisma as unknown as PrismaService,
    dispatcher as unknown as NotificationDispatcher,
    notifications as unknown as NotificationsService,
    {
      rules: () => Promise.resolve(REMINDER_RULE_DEFAULTS),
    } as unknown as NotificationSettingsStore,
    producer as unknown as NotificationsProducer,
    verifyReminders as unknown as VerificationRemindersService,
    dataExports as unknown as DataExportBuilder,
    announcements as unknown as AnnouncementSender,
    eventNotices as unknown as EventNotifications,
    scheduledNotices as unknown as ScheduledNoticesService,
    {
      forDelivery: () => Promise.resolve({ remindersOff }),
    } as unknown as NotificationPreferencesService,
    groupDigests as unknown as GroupDigestService,
  );
  return {
    processor,
    groupDigests,
    dispatcher,
    notifications,
    producer,
    prisma,
    verifyReminders,
    dataExports,
    announcements,
    scheduledNotices,
    eventNotices,
  };
}

function job(
  data: DeliverJob,
  attemptsMade = 0,
): ProcessedJob<DeliverJob> & { updateData: jest.Mock } {
  return { name: 'deliver', data, attemptsMade, opts: { attempts: 5 }, updateData: jest.fn() };
}

describe('NotificationsProcessor', () => {
  it('splits a delivery into one job per channel', async () => {
    const { processor, producer, dispatcher } = setup();
    await processor.process(job({ notificationKey: 'session.accepted', userId: 'u1', ref: {} }));
    expect(producer.deliver).toHaveBeenCalledTimes(2);
    expect(producer.deliver).toHaveBeenCalledWith(expect.objectContaining({ channels: ['push'] }));
    expect(producer.deliver).toHaveBeenCalledWith(expect.objectContaining({ channels: ['email'] }));
    expect(dispatcher.deliver).not.toHaveBeenCalled();
  });

  it('delivers a single channel and tells the dispatcher about the last attempt', async () => {
    const { processor, dispatcher } = setup();
    const data: DeliverJob = {
      notificationKey: 'session.accepted',
      userId: 'u1',
      ref: {},
      channels: ['push'],
    };
    await processor.process(job(data, 4));
    expect(dispatcher.deliver).toHaveBeenCalledWith(
      { key: 'session.accepted', userId: 'u1', ref: {}, channel: 'push' },
      true,
    );
  });

  it('keeps the delivery row for the retry', async () => {
    const { processor, dispatcher } = setup();
    dispatcher.deliver.mockRejectedValueOnce(new RetryableDeliveryError('boom', 'd9'));
    const current = job({
      notificationKey: 'session.accepted',
      userId: 'u1',
      ref: {},
      channels: ['push'],
    });
    await expect(processor.process(current)).rejects.toBeInstanceOf(RetryableDeliveryError);
    const [saved] = (current.updateData as jest.Mock).mock.calls[0] as [{ deliveryId: string }];
    expect(saved.deliveryId).toBe('d9');
  });

  it('drops a partner notice when either person blocked the other since', async () => {
    const { processor, dispatcher, prisma } = setup();
    prisma.userBlock.count.mockResolvedValueOnce(1);
    const data: DeliverJob = {
      notificationKey: 'partner.request-received',
      userId: 'u1',
      ref: { requestId: 'r1', actorId: 'u2' },
      channels: ['push'],
    };
    await expect(processor.process(job(data))).resolves.toEqual({ status: 'skipped' });
    expect(dispatcher.deliver).not.toHaveBeenCalled();

    await processor.process(job(data));
    expect(dispatcher.deliver).toHaveBeenCalledWith(
      { key: 'partner.request-received', userId: 'u1', ref: data.ref, channel: 'push' },
      false,
    );
  });

  it('sends an announcement batch', async () => {
    const { processor, announcements } = setup();
    const now = new Date('2026-12-16T10:00:00Z');
    await expect(
      processor.process(
        {
          name: 'announcement',
          data: { announcementId: 'a1' },
          attemptsMade: 0,
          opts: {},
          updateData: jest.fn(),
        },
        now,
      ),
    ).resolves.toEqual({ status: 'sent', reached: 3, created: 3 });
    expect(announcements.sendBatch).toHaveBeenCalledWith('a1', now);
  });

  it('starts a scheduled announcement, and sweeps up lost starts', async () => {
    const { processor, announcements } = setup();
    const now = new Date('2026-12-16T10:00:00Z');
    const job = (name: string, data: object) => ({
      name,
      data,
      attemptsMade: 0,
      opts: {},
      updateData: jest.fn(),
    });
    await expect(
      processor.process(job('announcement-start', { announcementId: 'a1' }), now),
    ).resolves.toEqual({ status: 'started' });
    expect(announcements.start).toHaveBeenCalledWith('a1', now);
    await expect(processor.process(job('announcement-sweep', {}), now)).resolves.toEqual({
      started: 1,
    });
    expect(announcements.sweep).toHaveBeenCalledWith(now);
  });

  it('sends a session reminder (in-app now, push and email queued) while still booked', async () => {
    const { processor, notifications, producer } = setup({
      status: 'CONFIRMED',
      startsAt: new Date(STARTS_AT),
      participants: [{ response: 'ACCEPTED', leftAt: null }],
    });
    await processor.process({
      name: 'session-reminder',
      data: { sessionId: 's1', userId: 'u1', which: 'first', startsAt: STARTS_AT },
      attemptsMade: 0,
      opts: {},
      updateData: jest.fn(),
    });
    expect(notifications.create).toHaveBeenCalledWith('u1', 'session.reminder', {
      sessionId: 's1',
    });
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'session.reminder',
      userId: 'u1',
      ref: { sessionId: 's1' },
    });
  });

  it('sends only the reminders this person kept in Settings › Notifications', async () => {
    const booked = {
      status: 'CONFIRMED',
      startsAt: new Date(STARTS_AT),
      participants: [{ response: 'ACCEPTED', leftAt: null }],
    };
    const { processor, notifications } = setup(booked, ['first', 'roomOpen']);
    const run = (name: string, which?: 'first' | 'second') =>
      processor.process({
        name,
        data: { sessionId: 's1', userId: 'u1', startsAt: STARTS_AT, ...(which ? { which } : {}) },
        attemptsMade: 0,
        opts: {},
        updateData: jest.fn(),
      });
    await expect(run('session-reminder', 'first')).resolves.toEqual({ status: 'turned-off' });
    await expect(run('room-open')).resolves.toEqual({ status: 'turned-off' });
    await expect(run('session-reminder', 'second')).resolves.toEqual({ status: 'queued' });
    expect(notifications.create).toHaveBeenCalledTimes(1);
  });

  it('sends a queued study group digest up to the run that queued it', async () => {
    const { processor, groupDigests } = setup();
    await expect(
      processor.process({
        name: 'group-digest',
        data: { userId: 'u1', until: '2026-12-21T07:05:00.000Z', period: 'daily' },
        attemptsMade: 0,
        opts: {},
        updateData: jest.fn(),
      }),
    ).resolves.toEqual({ status: 'sent', updates: 2 });
    expect(groupDigests.send).toHaveBeenCalledWith(
      'u1',
      new Date('2026-12-21T07:05:00.000Z'),
      'daily',
    );
  });

  it('skips a reminder for a session that moved or was cancelled', async () => {
    const moved = setup({
      status: 'CONFIRMED',
      startsAt: new Date('2026-12-21T18:00:00.000Z'),
      participants: [{ response: 'ACCEPTED', leftAt: null }],
    });
    await expect(
      moved.processor.process({
        name: 'room-open',
        data: { sessionId: 's1', userId: 'u1', startsAt: STARTS_AT },
        attemptsMade: 0,
        opts: {},
        updateData: jest.fn(),
      }),
    ).resolves.toEqual({ status: 'skipped' });
    expect(moved.notifications.create).not.toHaveBeenCalled();
  });

  it('runs the hourly verification reminders', async () => {
    const { processor, verifyReminders } = setup();
    const now = new Date('2026-12-12T03:20:00Z');
    const result = await processor.process(
      { name: 'verify-reminders', data: {}, attemptsMade: 0, opts: {}, updateData: jest.fn() },
      now,
    );
    expect(result).toEqual({ sent: 1, skipped: 0 });
    expect(verifyReminders.run).toHaveBeenCalledWith(now);
  });

  it('builds a requested data export, marking it failed only on the last attempt', async () => {
    const { processor, dataExports } = setup();
    const job = (attemptsMade: number) => ({
      name: 'data-export',
      data: { exportId: 'e1' },
      attemptsMade,
      opts: { attempts: 5 },
      updateData: jest.fn(),
    });
    await expect(processor.process(job(0))).resolves.toBe('ready');
    expect(dataExports.build).toHaveBeenLastCalledWith('e1', false);
    await processor.process(job(4));
    expect(dataExports.build).toHaveBeenLastCalledWith('e1', true);
  });

  it('runs the hourly data export sweep', async () => {
    const { processor, dataExports } = setup();
    const now = new Date('2026-12-12T03:40:00Z');
    const result = await processor.process(
      { name: 'data-export-sweep', data: {}, attemptsMade: 0, opts: {}, updateData: jest.fn() },
      now,
    );
    expect(result).toEqual({ built: 0, expired: 2 });
    expect(dataExports.sweep).toHaveBeenCalledWith(now);
  });

  it('purges old deliveries and notifications', async () => {
    const { processor, prisma } = setup();
    const now = new Date('2026-12-12T03:00:00Z');
    await expect(processor.purge(now)).resolves.toEqual({ deliveries: 3, notifications: 2 });
    expect(prisma.notificationDelivery.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date('2026-11-12T03:00:00Z') } },
    });
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { createdAt: { lt: new Date('2026-09-13T03:00:00Z') } },
    });
  });

  it('sends no come-back messages while the rule is off', async () => {
    const { processor, producer } = setup();
    await expect(processor.comeBack(new Date())).resolves.toEqual({ sent: 0 });
    expect(producer.deliver).not.toHaveBeenCalled();
  });
});

describe('NotificationsProcessor scheduled notices', () => {
  const plain = (name: string): ProcessedJob => ({
    name,
    data: {},
    attemptsMade: 0,
    opts: {},
    updateData: () => Promise.resolve(),
  });

  it('runs the hourly reminders and the daily exam directory notices', async () => {
    const { processor, scheduledNotices } = setup();
    const now = new Date('2026-12-21T09:05:00Z');
    expect(await processor.process(plain('scheduled-notices'), now)).toEqual({ finishSetup: 1 });
    expect(scheduledNotices.runHourly).toHaveBeenCalledWith(now);
    expect(await processor.process(plain('exam-directory'), now)).toEqual({ newExams: 0 });
    expect(scheduledNotices.runDaily).toHaveBeenCalledWith(now);
  });
});
