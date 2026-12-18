import type { ConfigType } from '@nestjs/config';
import type { pushConfig } from '../../config/push.config';
import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { RealtimePublisher } from '../../websocket/realtime-publisher';
import type { EmailContentService } from '../email/email-content.service';
import type { EmailService } from '../email/email.service';
import { PushSender, type WebPushClient } from '../push-notifications/push-sender';
import type { GroupDigestService } from './group-digest.service';
import type { NotificationContentService } from './notification-content.service';
import type { NotificationDeliveryLog } from './notification-delivery-log';
import {
  NotificationDispatcher,
  RetryableDeliveryError,
  deliveryChannels,
} from './notification-dispatcher.service';
import { resolveGroups, type QuietHours } from './notification-preferences';
import type { NotificationPreferencesService } from './notification-preferences.service';
import type { NotificationSettingsStore } from './notification-settings.store';
import type { NotificationsService } from './notifications.service';
import { REMINDER_RULE_DEFAULTS } from './reminder-rules';

const VAPID = {
  vapidPublicKey: 'public-key',
  vapidPrivateKey: 'private-key',
  vapidSubject: 'mailto:support@example.com',
  firebaseProjectId: '',
  firebaseClientEmail: '',
  firebasePrivateKey: '',
} satisfies ConfigType<typeof pushConfig>;

const SUBSCRIPTION = { id: 's1', endpoint: 'https://push.example/1', p256dh: 'p', auth: 'a' };

function setup(
  options: {
    vapid?: boolean;
    status?: string;
    pushOn?: boolean;
    subscriptions?: (typeof SUBSCRIPTION)[];
    quietHours?: QuietHours | null;
    sendResult?: () => Promise<{ statusCode: number }>;
    ignoreQuietHours?: boolean;
    heldForDigest?: boolean;
  } = {},
) {
  const sendNotification = jest.fn(
    options.sendResult ?? (() => Promise.resolve({ statusCode: 201 })),
  );
  const client: WebPushClient = { sendNotification };
  const config =
    options.vapid === false ? { ...VAPID, vapidPublicKey: '', vapidPrivateKey: '' } : VAPID;
  const push = new PushSender(config, client);
  const prisma = {
    user: {
      findUnique: jest.fn(() =>
        Promise.resolve({
          id: 'u1',
          firstName: 'Chiamaka',
          lastName: 'Eze',
          email: 'chiamaka@example.com',
          photoKey: null,
          status: options.status ?? 'ACTIVE',
        }),
      ),
    },
    pushSubscription: {
      findMany: jest.fn(() => Promise.resolve(options.subscriptions ?? [SUBSCRIPTION])),
      deleteMany: jest.fn(() => Promise.resolve({ count: 1 })),
      update: jest.fn(() => Promise.resolve({})),
    },
    notificationDelivery: { findUnique: jest.fn(() => Promise.resolve({ createdAt: new Date() })) },
  };
  const log = {
    open: jest.fn(() => Promise.resolve('d1')),
    update: jest.fn(() => Promise.resolve(undefined)),
  };
  const realtime = { notificationFailed: jest.fn() };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const digests = { hold: jest.fn(() => Promise.resolve(options.heldForDigest ?? false)) };
  const dispatcher = new NotificationDispatcher(
    prisma as unknown as PrismaService,
    {
      load: () => Promise.resolve({}),
      fields: () => ({
        data: { partnerName: 'Daniel Ubani', sessionTitle: 'Pharmacology' },
        actor: null,
      }),
      timeZone: () => Promise.resolve('UTC'),
    } as unknown as NotificationContentService,
    {
      rules: () =>
        Promise.resolve({
          ...REMINDER_RULE_DEFAULTS,
          session: {
            ...REMINDER_RULE_DEFAULTS.session,
            ignoreQuietHours:
              options.ignoreQuietHours ?? REMINDER_RULE_DEFAULTS.session.ignoreQuietHours,
          },
        }),
      template: () =>
        Promise.resolve({
          title: '{{partnerName}} accepted',
          body: '{{sessionTitle}} is booked',
          isEnabled: true,
        }),
      emailEnabled: () => Promise.resolve(true),
    } as unknown as NotificationSettingsStore,
    {
      forDelivery: () =>
        Promise.resolve({
          groups: resolveGroups([{ group: 'sessions', email: true, push: options.pushOn ?? true }]),
          quietHours: options.quietHours ?? null,
        }),
    } as unknown as NotificationPreferencesService,
    {
      create: jest.fn(),
      unreadCount: jest.fn(() => Promise.resolve(2)),
    } as unknown as NotificationsService,
    log as unknown as NotificationDeliveryLog,
    push,
    {} as EmailContentService,
    {} as EmailService,
    producer as unknown as NotificationsProducer,
    realtime as unknown as RealtimePublisher,
    digests as unknown as GroupDigestService,
  );
  return { dispatcher, client, sendNotification, prisma, log, realtime, producer, digests };
}

const INPUT = {
  key: 'session.accepted',
  userId: 'u1',
  ref: { sessionId: 'ses1', actorId: 'u2' },
  channel: 'push' as const,
};

describe('NotificationDispatcher push', () => {
  it('sends the rendered words to every browser and logs it delivered', async () => {
    const { dispatcher, sendNotification, log } = setup();
    await expect(dispatcher.deliver(INPUT, false)).resolves.toEqual({
      status: 'delivered',
      deliveryId: 'd1',
    });
    expect(sendNotification).toHaveBeenCalledTimes(1);
    const [subscription, payload, options] = sendNotification.mock.calls[0] as unknown as [
      unknown,
      string,
      unknown,
    ];
    expect(subscription).toEqual({
      endpoint: SUBSCRIPTION.endpoint,
      keys: { p256dh: 'p', auth: 'a' },
    });
    expect(JSON.parse(payload)).toEqual({
      title: 'Daniel Ubani accepted',
      body: 'Pharmacology is booked',
      href: '/sessions',
      tag: 'ses1',
      badgeCount: 2,
    });
    expect(options).toMatchObject({ vapidDetails: { publicKey: 'public-key' } });
    expect(log.update).toHaveBeenLastCalledWith('d1', { status: 'delivered', reason: null });
  });

  it('only sends to browsers whose sign-in is still live', async () => {
    const { dispatcher, prisma } = setup();
    await dispatcher.deliver(INPUT, false);
    expect(prisma.pushSubscription.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: 'u1',
          OR: [{ sessionId: null }, { session: { is: { revokedAt: null } } }],
        },
      }),
    );
  });

  it('adds a Join button that opens the session to a reminder', async () => {
    const { dispatcher, sendNotification } = setup();
    const sessionId = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
    await dispatcher.deliver({ ...INPUT, key: 'session.reminder', ref: { sessionId } }, false);
    const payload = JSON.parse(
      (sendNotification.mock.calls[0] as unknown as [unknown, string])[1],
    ) as { actions: unknown; badgeCount: number };
    expect(payload.actions).toEqual([{ action: 'join', href: `/sessions/${sessionId}` }]);
    expect(payload.badgeCount).toBe(2);
  });

  it('skips with not-set-up while the VAPID keys are missing', async () => {
    const { dispatcher, sendNotification, log } = setup({ vapid: false });
    await expect(dispatcher.deliver(INPUT, false)).resolves.toMatchObject({ status: 'skipped' });
    expect(sendNotification).not.toHaveBeenCalled();
    expect(log.update).toHaveBeenLastCalledWith('d1', { status: 'skipped', reason: 'not-set-up' });
  });

  it('skips when the person turned push off, or has no browser', async () => {
    const off = setup({ pushOn: false });
    await off.dispatcher.deliver(INPUT, false);
    expect(off.log.update).toHaveBeenLastCalledWith('d1', {
      status: 'skipped',
      reason: 'turned-off-by-person',
    });
    const none = setup({ subscriptions: [] });
    await none.dispatcher.deliver(INPUT, false);
    expect(none.log.update).toHaveBeenLastCalledWith('d1', {
      status: 'skipped',
      reason: 'no-device',
    });
  });

  it('sends nothing but safety notices to suspended accounts', async () => {
    const { dispatcher, sendNotification, log } = setup({ status: 'SUSPENDED' });
    await dispatcher.deliver(INPUT, false);
    expect(sendNotification).not.toHaveBeenCalled();
    expect(log.update).toHaveBeenLastCalledWith('d1', { status: 'skipped', reason: 'safety-only' });
  });

  it('forgets a browser the push service says is gone', async () => {
    const { dispatcher, prisma, log, realtime } = setup({
      sendResult: async () => Promise.reject(Object.assign(new Error('gone'), { statusCode: 410 })),
    });
    await expect(dispatcher.deliver(INPUT, false)).resolves.toMatchObject({ status: 'failed' });
    expect(prisma.pushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 's1' } });
    expect(log.update).toHaveBeenLastCalledWith('d1', {
      status: 'failed',
      reason: 'expired-subscription',
    });
    expect(realtime.notificationFailed).toHaveBeenCalledWith('d1');
  });

  it('retries a push service error, and fails it on the last attempt', async () => {
    const failing = async () =>
      Promise.reject(Object.assign(new Error('boom'), { statusCode: 500 }));
    const first = setup({ sendResult: failing });
    await expect(first.dispatcher.deliver(INPUT, false)).rejects.toBeInstanceOf(
      RetryableDeliveryError,
    );
    expect(first.realtime.notificationFailed).not.toHaveBeenCalled();

    const last = setup({ sendResult: failing });
    await expect(last.dispatcher.deliver({ ...INPUT, deliveryId: 'd1' }, true)).resolves.toEqual({
      status: 'failed',
      deliveryId: 'd1',
    });
    expect(last.log.update).toHaveBeenLastCalledWith('d1', {
      status: 'failed',
      reason: 'provider-error',
    });
    expect(last.realtime.notificationFailed).toHaveBeenCalledWith('d1');
  });

  it('holds a push back until quiet hours end', async () => {
    const now = new Date();
    const hour = now.getUTCHours();
    const quietHours = {
      start: `${String(hour).padStart(2, '0')}:00`,
      end: `${String((hour + 1) % 24).padStart(2, '0')}:00`,
    };
    const { dispatcher, sendNotification, producer } = setup({ quietHours });
    await expect(
      dispatcher.deliver({ ...INPUT, key: 'session.moved' }, false),
    ).resolves.toMatchObject({ status: 'waiting' });
    expect(sendNotification).not.toHaveBeenCalled();
    const [jobData, jobOptions] = producer.deliver.mock.calls[0] as unknown as [
      { channels: string[]; deliveryId: string },
      { delay: number },
    ];
    expect(jobData).toMatchObject({ channels: ['push'], deliveryId: 'd1' });
    expect(typeof jobOptions.delay).toBe('number');
  });

  it('lets session reminders through quiet hours when the rule says so', async () => {
    const hour = new Date().getUTCHours();
    const quietHours = {
      start: `${String(hour).padStart(2, '0')}:00`,
      end: `${String((hour + 1) % 24).padStart(2, '0')}:00`,
    };
    const { dispatcher, sendNotification } = setup({ quietHours });
    await dispatcher.deliver({ ...INPUT, key: 'session.reminder' }, false);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  });

  it('sends "partner waiting" through quiet hours like reminders, or skips it, never later', async () => {
    const hour = new Date().getUTCHours();
    const quietHours = {
      start: `${String(hour).padStart(2, '0')}:00`,
      end: `${String((hour + 1) % 24).padStart(2, '0')}:00`,
    };
    const waiting = { ...INPUT, key: 'session.partner-waiting' };
    const through = setup({ quietHours, ignoreQuietHours: true });
    await through.dispatcher.deliver(waiting, false);
    expect(through.sendNotification).toHaveBeenCalledTimes(1);

    const held = setup({ quietHours, ignoreQuietHours: false });
    await expect(held.dispatcher.deliver(waiting, false)).resolves.toMatchObject({
      status: 'skipped',
    });
    expect(held.sendNotification).not.toHaveBeenCalled();
    expect(held.producer.deliver).not.toHaveBeenCalled();
    expect(held.log.update).toHaveBeenCalledWith('d1', {
      status: 'skipped',
      reason: 'quiet-hours',
    });
  });
});

describe('deliveryChannels', () => {
  it('uses every channel but in-app unless channels are given', () => {
    expect(deliveryChannels({ notificationKey: 'session.accepted', userId: 'u', ref: {} })).toEqual(
      ['push', 'email'],
    );
    expect(
      deliveryChannels({
        notificationKey: 'session.accepted',
        userId: 'u',
        ref: {},
        channels: ['email'],
      }),
    ).toEqual(['email']);
    expect(deliveryChannels({ notificationKey: 'unknown', userId: 'u', ref: {} })).toEqual([]);
  });
});

describe('NotificationDispatcher study group digest', () => {
  const GROUP_EMAIL = {
    key: 'group.made-owner',
    userId: 'u1',
    ref: { groupId: 'g1' },
    channel: 'email' as const,
  };

  it('holds a study group email for the person’s digest and logs why', async () => {
    const { dispatcher, digests, log } = setup({ heldForDigest: true });
    await expect(dispatcher.deliver(GROUP_EMAIL, false)).resolves.toEqual({
      status: 'skipped',
      deliveryId: 'd1',
    });
    expect(digests.hold).toHaveBeenCalledWith('u1', 'group.made-owner', { groupId: 'g1' });
    expect(log.update).toHaveBeenCalledWith('d1', { status: 'skipped', reason: 'in-digest' });
  });

  it('never holds push, or emails of other groups', async () => {
    const { dispatcher, digests } = setup({ heldForDigest: true });
    await dispatcher.deliver({ ...GROUP_EMAIL, channel: 'push' }, false);
    expect(digests.hold).not.toHaveBeenCalled();
  });
});
