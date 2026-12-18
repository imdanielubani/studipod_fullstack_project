import type { ConfigType } from '@nestjs/config';
import type { appConfig } from '../../config/app.config';
import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { EmailContentService } from '../email/email-content.service';
import type { EmailService } from '../email/email.service';
import { GroupDigestService } from './group-digest.service';
import type { NotificationContentService } from './notification-content.service';
import { resolveGroups } from './notification-preferences';
import type { NotificationPreferencesService } from './notification-preferences.service';
import type { NotificationSettingsStore } from './notification-settings.store';

const UNTIL = new Date('2026-12-21T07:05:00.000Z');

interface Options {
  digest?: string;
  groupsEmail?: boolean;
  status?: string;
  items?: { id: string; key: string; ref: Record<string, string> }[];
  memberOf?: string[];
  blocks?: { blockerId: string; blockedId: string }[];
  sendError?: Error;
}

function setup(options: Options = {}) {
  const items = options.items ?? [
    { id: 'i1', key: 'group.made-owner', ref: { groupId: 'g1' } },
    { id: 'i2', key: 'group.deleted', ref: { groupId: 'g2' } },
  ];
  const prisma = {
    groupDigestItem: {
      create: jest.fn(() => Promise.resolve({})),
      findMany: jest.fn(() => Promise.resolve(items)),
      deleteMany: jest.fn(() => Promise.resolve({ count: items.length })),
      groupBy: jest.fn(() => Promise.resolve([{ userId: 'u1' }, { userId: 'u2' }])),
    },
    user: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          email: 'chiamaka@example.com',
          firstName: ' Chiamaka ',
          status: options.status ?? 'ACTIVE',
        }),
      ),
    },
    groupMember: {
      findMany: jest.fn(() =>
        Promise.resolve((options.memberOf ?? ['g1']).map((groupId) => ({ groupId }))),
      ),
    },
    userBlock: { findMany: jest.fn(() => Promise.resolve(options.blocks ?? [])) },
    notificationSettings: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { userId: 'u1', groupDigest: 'daily' },
          { userId: 'u2', groupDigest: 'weekly' },
        ]),
      ),
    },
    candidateOnboarding: {
      findMany: jest.fn(() =>
        Promise.resolve([
          { userId: 'u1', answers: { location: { timezone: 'Africa/Lagos' } } },
          { userId: 'u2', answers: {} },
        ]),
      ),
    },
  };
  const producer = { groupDigest: jest.fn(() => Promise.resolve(true)) };
  const preferences = {
    forDelivery: jest.fn(() =>
      Promise.resolve({
        groups: resolveGroups([
          { group: 'groups', email: options.groupsEmail ?? true, push: true },
        ]),
        quietHours: null,
        remindersOff: [],
        groupDigest: options.digest ?? 'daily',
      }),
    ),
  };
  const settings = {
    emailEnabled: jest.fn(() => Promise.resolve(true)),
    template: jest.fn(() => Promise.resolve({ title: 't', body: '{{groupName}} changed' })),
  };
  const content = {
    load: jest.fn(() => Promise.resolve({})),
    fields: jest.fn((item: { data: Record<string, string> }) => ({
      data: {
        groupName: item.data.groupId === 'g1' ? 'Final FRCA' : 'Night owls',
        link: `https://app.studipod.com/groups/${item.data.groupId}`,
      },
      actor: null,
    })),
  };
  const emailContent = {
    compose: jest.fn((_key: string, to: string) =>
      Promise.resolve({ to, subject: 's', html: 'h', text: 't' }),
    ),
  };
  const mailer = {
    send: jest.fn(() =>
      options.sendError ? Promise.reject(options.sendError) : Promise.resolve(undefined),
    ),
  };
  const service = new GroupDigestService(
    prisma as unknown as PrismaService,
    producer as unknown as NotificationsProducer,
    preferences as unknown as NotificationPreferencesService,
    settings as unknown as NotificationSettingsStore,
    content as unknown as NotificationContentService,
    emailContent as unknown as EmailContentService,
    mailer as unknown as EmailService,
    { webappUrl: 'https://app.studipod.com/' } as ConfigType<typeof appConfig>,
  );
  return { service, prisma, producer, emailContent, mailer };
}

describe('GroupDigestService', () => {
  it('holds a study group email only when the person chose a digest', async () => {
    const daily = setup({ digest: 'daily' });
    await expect(daily.service.hold('u1', 'group.made-owner', { groupId: 'g1' })).resolves.toBe(
      true,
    );
    expect(daily.prisma.groupDigestItem.create).toHaveBeenCalledWith({
      data: { userId: 'u1', key: 'group.made-owner', ref: { groupId: 'g1' } },
    });
    const instant = setup({ digest: 'instant' });
    await expect(instant.service.hold('u1', 'group.made-owner', { groupId: 'g1' })).resolves.toBe(
      false,
    );
    expect(instant.prisma.groupDigestItem.create).not.toHaveBeenCalled();
  });

  it('queues a digest at 08:00 in each person’s time zone (UTC when unknown)', async () => {
    // Monday 07:05 UTC is 08:05 in Lagos (daily, due) and 07:05 UTC (weekly, not yet).
    const early = setup();
    await expect(early.service.queueDue(new Date('2026-12-21T07:05:00.000Z'))).resolves.toBe(1);
    expect(early.producer.groupDigest).toHaveBeenCalledWith({
      userId: 'u1',
      until: '2026-12-21T07:05:00.000Z',
      period: 'daily',
    });
    // An hour later it is 08:05 UTC on Monday: the weekly one is due.
    const later = setup();
    await expect(later.service.queueDue(new Date('2026-12-21T08:05:00.000Z'))).resolves.toBe(1);
    expect(later.producer.groupDigest).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'u2', period: 'weekly' }),
    );
  });

  it('sends one email listing each update with its group and link, then forgets them', async () => {
    const { service, emailContent, mailer, prisma } = setup({ memberOf: ['g1'] });
    await expect(service.send('u1', UNTIL, 'daily')).resolves.toEqual({
      status: 'sent',
      updates: 2,
    });
    expect(emailContent.compose).toHaveBeenCalledWith(
      'candidate.group-digest',
      'chiamaka@example.com',
      expect.objectContaining({
        firstName: 'Chiamaka',
        updateCount: '2 updates',
        period: 'since yesterday',
        moreCount: '0',
        link: 'https://app.studipod.com/groups',
        updates: JSON.stringify([
          {
            groupName: 'Final FRCA',
            text: 'Final FRCA changed',
            link: 'https://app.studipod.com/groups/g1',
          },
          {
            groupName: 'Night owls',
            text: 'Night owls changed',
            link: 'https://app.studipod.com/groups/g2',
          },
        ]),
      }),
    );
    expect(mailer.send).toHaveBeenCalledWith(
      expect.objectContaining({
        tracking: { templateKey: 'candidate.group-digest', userId: 'u1', ref: { count: '2' } },
      }),
    );
    expect(prisma.groupDigestItem.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', createdAt: { lte: UNTIL } } }),
    );
    expect(prisma.groupDigestItem.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['i1', 'i2'] } },
    });
  });

  it('leaves out groups the person left and updates naming someone blocked', async () => {
    const { service, emailContent } = setup({
      items: [
        { id: 'i1', key: 'group.made-owner', ref: { groupId: 'g1' } },
        { id: 'i2', key: 'group.made-owner', ref: { groupId: 'g3' } },
        { id: 'i3', key: 'group.made-owner', ref: { groupId: 'g1', actorId: 'u9' } },
      ],
      memberOf: ['g1'],
      blocks: [{ blockerId: 'u9', blockedId: 'u1' }],
    });
    await expect(service.send('u1', UNTIL, 'weekly')).resolves.toEqual({
      status: 'sent',
      updates: 1,
    });
    expect(emailContent.compose).toHaveBeenCalledWith(
      'candidate.group-digest',
      'chiamaka@example.com',
      expect.objectContaining({ updateCount: '1 update', period: 'this week' }),
    );
  });

  it('sends nothing and discards when nothing is left to tell', async () => {
    const { service, mailer, prisma } = setup({
      items: [{ id: 'i1', key: 'group.made-owner', ref: { groupId: 'g3' } }],
      memberOf: [],
    });
    await expect(service.send('u1', UNTIL, 'daily')).resolves.toEqual({
      status: 'skipped',
      updates: 0,
    });
    expect(mailer.send).not.toHaveBeenCalled();
    expect(prisma.groupDigestItem.deleteMany).toHaveBeenCalled();
  });

  it('discards what was held once email for study groups is off', async () => {
    const { service, mailer, prisma } = setup({ groupsEmail: false });
    await expect(service.send('u1', UNTIL, 'daily')).resolves.toEqual({
      status: 'skipped',
      updates: 0,
    });
    expect(mailer.send).not.toHaveBeenCalled();
    expect(prisma.groupDigestItem.deleteMany).toHaveBeenCalled();
  });

  it('keeps everything for the retry when the email provider fails', async () => {
    const { service, prisma } = setup({ sendError: new Error('provider down') });
    await expect(service.send('u1', UNTIL, 'daily')).rejects.toThrow('provider down');
    expect(prisma.groupDigestItem.deleteMany).not.toHaveBeenCalled();
  });

  it('does nothing when nothing was held', async () => {
    const { service, mailer } = setup({ items: [] });
    await expect(service.send('u1', UNTIL, 'daily')).resolves.toEqual({
      status: 'empty',
      updates: 0,
    });
    expect(mailer.send).not.toHaveBeenCalled();
  });
});
