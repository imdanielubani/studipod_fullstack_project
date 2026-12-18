import type { PrismaService } from '../../database/prisma.service';
import type { VerificationRemindersService } from '../../gateway/candidate-auth/verification-reminders.service';
import type { DataExportBuilder } from '../../modules/data-export/data-export-builder.service';
import type { AnnouncementSender } from '../../modules/notifications/announcement-sender.service';
import type { EventNotifications } from '../../modules/notifications/event-notifications.service';
import type { NotificationDispatcher } from '../../modules/notifications/notification-dispatcher.service';
import type { GroupDigestService } from '../../modules/notifications/group-digest.service';
import type { NotificationPreferencesService } from '../../modules/notifications/notification-preferences.service';
import type { NotificationSettingsStore } from '../../modules/notifications/notification-settings.store';
import type { NotificationsService } from '../../modules/notifications/notifications.service';
import type { ScheduledNoticesService } from '../../modules/notifications/scheduled-notices.service';
import { REMINDER_RULE_DEFAULTS } from '../../modules/notifications/reminder-rules';
import { EVENT_NOTICE_JOBS, type DeliverJob } from '../jobs/notification-jobs';
import type { NotificationsProducer } from '../producers/notifications.producer';
import { NotificationsProcessor, type ProcessedJob } from './notifications.processor';

const NOW = new Date('2026-12-16T18:02:00.000Z');

function setup(options: { member?: boolean; blocks?: number } = {}) {
  const dispatcher = {
    deliver: jest.fn(() => Promise.resolve({ status: 'delivered', deliveryId: 'd1' })),
  };
  const eventNotices = {
    partnerWaiting: jest.fn(() => Promise.resolve(1)),
    requestsExpiring: jest.fn(() => Promise.resolve({ reminded: 2 })),
  };
  const prisma = {
    userBlock: { count: jest.fn(() => Promise.resolve(options.blocks ?? 0)) },
    groupMember: {
      findFirst: jest.fn(() => Promise.resolve(options.member === false ? null : { userId: 'u' })),
    },
    conversationMember: { findUnique: jest.fn(() => Promise.resolve({ userId: 'u' })) },
  };
  const processor = new NotificationsProcessor(
    prisma as unknown as PrismaService,
    dispatcher as unknown as NotificationDispatcher,
    {} as NotificationsService,
    {
      rules: () => Promise.resolve(REMINDER_RULE_DEFAULTS),
    } as unknown as NotificationSettingsStore,
    { deliver: jest.fn(() => Promise.resolve(true)) } as unknown as NotificationsProducer,
    {} as VerificationRemindersService,
    {} as DataExportBuilder,
    {} as AnnouncementSender,
    eventNotices as unknown as EventNotifications,
    {} as ScheduledNoticesService,
    {} as NotificationPreferencesService,
    {} as GroupDigestService,
  );
  return { processor, dispatcher, eventNotices, prisma };
}

const job = <T>(name: string, data: T): ProcessedJob<T> => ({
  name,
  data,
  attemptsMade: 0,
  opts: { attempts: 5 },
  updateData: () => Promise.resolve(),
});

const deliver = (notificationKey: string, ref: Record<string, string>) =>
  job<DeliverJob>('deliver', { notificationKey, userId: 'u', ref, channels: ['push'] });

describe('NotificationsProcessor: event notices', () => {
  it('runs the partner waiting check and the hourly expiry sweep', async () => {
    const { processor, eventNotices } = setup();
    await expect(
      processor.process(
        job(EVENT_NOTICE_JOBS.partnerWaiting, { sessionId: 's1', userId: 'j' }),
        NOW,
      ),
    ).resolves.toEqual({ told: 1 });
    expect(eventNotices.partnerWaiting).toHaveBeenCalledWith('s1', 'j', NOW);
    await expect(
      processor.process(job(EVENT_NOTICE_JOBS.requestExpirySweep, {}), NOW),
    ).resolves.toEqual({ reminded: 2 });
    expect(eventNotices.requestsExpiring).toHaveBeenCalledWith(NOW);
  });

  it('still delivers "removed" and "deleted" to people who are no longer members', async () => {
    for (const key of ['group.removed', 'group.deleted']) {
      const { processor, dispatcher } = setup({ member: false });
      await processor.process(deliver(key, { groupId: 'g1' }));
      expect(dispatcher.deliver).toHaveBeenCalled();
    }
  });

  it('drops other group notices once the person left the group', async () => {
    for (const key of ['group.made-owner', 'group.member-joined', 'group.mention']) {
      const { processor, dispatcher } = setup({ member: false });
      await expect(
        processor.process(deliver(key, { groupId: 'g1', actorId: 'a' })),
      ).resolves.toEqual({ status: 'skipped' });
      expect(dispatcher.deliver).not.toHaveBeenCalled();
    }
  });

  it('drops notices naming someone blocked since they were queued', async () => {
    for (const key of [
      'message.reaction',
      'group.member-joined',
      'group.mention',
      'session.partner-waiting',
      'partner.request-expiring',
      'feed.like',
      'feed.comment',
      'feed.reply',
      'feed.comment-like',
    ]) {
      const { processor, dispatcher } = setup({ blocks: 1 });
      await expect(
        processor.process(deliver(key, { groupId: 'g1', conversationId: 'c1', actorId: 'a' })),
      ).resolves.toEqual({ status: 'skipped' });
      expect(dispatcher.deliver).not.toHaveBeenCalled();
    }
  });
});
