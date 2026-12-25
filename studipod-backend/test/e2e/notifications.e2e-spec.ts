import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { NotificationsService } from '../../src/modules/notifications/notifications.service';
import { PrismaService } from '../../src/database/prisma.service';
import { NotificationsProcessor } from '../../src/queues/processors/notifications.processor';
import { NotificationsProducer } from '../../src/queues/producers/notifications.producer';
import { NotificationDispatcher } from '../../src/modules/notifications/notification-dispatcher.service';
import { NotificationPreferencesService } from '../../src/modules/notifications/notification-preferences.service';
import { GroupDigestService } from '../../src/modules/notifications/group-digest.service';
import { EventNotifications } from '../../src/modules/notifications/event-notifications.service';
import { ScheduledNoticesService } from '../../src/modules/notifications/scheduled-notices.service';
import { AnnouncementSender } from '../../src/modules/notifications/announcement-sender.service';
import type { VerificationRemindersService } from '../../src/gateway/candidate-auth/verification-reminders.service';
import type { DataExportBuilder } from '../../src/modules/data-export/data-export-builder.service';
import { NotificationSettingsStore } from '../../src/modules/notifications/notification-settings.store';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const ENDPOINT = 'https://push.example.com/send/abc123';

jest.setTimeout(120_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;
let notifications: NotificationsService;

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';
function call(
  method: Method,
  path: string,
  token?: string,
  body?: object,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: WEBAPP_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

interface Person {
  id: string;
  token: string;
}

interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string;
  isUnread: boolean;
  createdAt: string;
  actor: { id: string; name: string; initials: string; avatarUrl: string | null } | null;
}

interface Page {
  items: NotificationView[];
  nextCursor: string | null;
  unreadCount: number;
}

interface Preferences {
  groups: { group: string; email: boolean; push: boolean; canChange: boolean }[];
  quietHours: { start: string; end: string } | null;
  push: { isAvailable: boolean; publicKey: string | null };
  reminderTimes: number[];
  availableReminderTimes: number[];
  groupDigest: string;
}

async function candidate(firstName: string, lastName: string): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  return { id: user.id, token };
}

async function partners(first: Person, second: Person): Promise<void> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
}

async function conversation(from: Person, to: Person): Promise<string> {
  const response = await call('POST', '/messages/conversations', from.token, { partnerId: to.id });
  expect(response.statusCode).toBe(200);
  return data<{ id: string }>(response).id;
}

async function send(from: Person, conversationId: string, text: string): Promise<string> {
  const response = await call(
    'POST',
    `/messages/conversations/${conversationId}/messages`,
    from.token,
    { text },
  );
  expect(response.statusCode).toBe(201);
  return data<{ id: string }>(response).id;
}

const page = async (person: Person, query = '') =>
  data<Page>(await call('GET', `/notifications${query}`, person.token));
const unreadCount = async (person: Person) =>
  data<{ count: number }>(await call('GET', '/notifications/unread-count', person.token)).count;

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
  notifications = t.app.get(NotificationsService, { strict: false });
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Notifications', () => {
  it('needs a candidate access token', async () => {
    for (const [method, path] of [
      ['GET', '/notifications'],
      ['GET', '/notifications/unread-count'],
      ['POST', '/notifications/read'],
      ['DELETE', '/notifications'],
      ['DELETE', '/notifications/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e'],
      ['GET', '/notifications/preferences'],
      ['PATCH', '/notifications/preferences'],
      ['POST', '/notifications/push-subscriptions'],
      ['DELETE', '/notifications/push-subscriptions'],
    ] as const) {
      expect((await call(method, path, undefined, {})).statusCode).toBe(401);
    }
  });

  it('starts empty', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    expect(await page(chiamaka)).toEqual({ items: [], nextCursor: null, unreadCount: 0 });
    expect(await unreadCount(chiamaka)).toBe(0);
  });

  it('turns new messages into one unread notification per conversation', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await partners(daniel, chiamaka);
    const id = await conversation(daniel, chiamaka);
    await send(daniel, id, 'Shall we go through receptor theory tonight?');

    const first = await page(chiamaka);
    expect(first.unreadCount).toBe(1);
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      type: 'message.received',
      title: 'Daniel Ubani sent you a message',
      body: 'Shall we go through receptor theory tonight?',
      href: `/messages/${id}`,
      isUnread: true,
      actor: { id: daniel.id, name: 'Daniel Ubani', initials: 'DU', avatarUrl: null },
    });
    // The sender isn't notified of their own message.
    expect((await page(daniel)).items).toHaveLength(0);

    await send(daniel, id, 'Or tomorrow morning?');
    const second = await page(chiamaka);
    expect(second.items).toHaveLength(1);
    expect(second.unreadCount).toBe(1);
    expect(second.items[0]?.body).toBe('Or tomorrow morning?');

    // The in-app row is in the delivery log, without its content.
    const logged = await t.prisma.notificationDelivery.findMany({
      where: { userId: chiamaka.id, channel: 'inApp' },
    });
    expect(logged).toHaveLength(1);
    expect(logged[0]).toMatchObject({ key: 'message.received', status: 'delivered' });
    expect(JSON.stringify(logged[0]?.ref)).not.toContain('receptor');
  });

  it('reads the notification when the conversation is read', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await partners(daniel, chiamaka);
    const id = await conversation(daniel, chiamaka);
    await send(daniel, id, 'Hello');
    expect(await unreadCount(chiamaka)).toBe(1);
    expect(
      (await call('POST', `/messages/conversations/${id}/read`, chiamaka.token)).statusCode,
    ).toBe(204);
    expect(await unreadCount(chiamaka)).toBe(0);
    // A new message after reading starts a new notification.
    await send(daniel, id, 'Are you there?');
    const after = await page(chiamaka);
    expect(after.items).toHaveLength(2);
    expect(after.unreadCount).toBe(1);
  });

  it('marks some or all notifications read', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const created = [];
    for (const key of [
      'moderation.notice',
      'moderation.report-reviewed',
      'session.cancelled',
    ] as const) {
      created.push(await notifications.create(chiamaka.id, key, {}));
    }
    expect(await unreadCount(chiamaka)).toBe(3);
    const firstId = created[0]?.id ?? '';

    const one = await call('POST', '/notifications/read', chiamaka.token, { ids: [firstId] });
    expect(one.statusCode).toBe(204);
    expect(await unreadCount(chiamaka)).toBe(2);
    const listed = await page(chiamaka);
    expect(listed.items.find((item) => item.id === firstId)?.isUnread).toBe(false);

    const all = await call('POST', '/notifications/read', chiamaka.token, {});
    expect(all.statusCode).toBe(204);
    expect(await unreadCount(chiamaka)).toBe(0);

    const bad = await call('POST', '/notifications/read', chiamaka.token, { ids: ['nope'] });
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).code).toBe('VALIDATION_FAILED');
  });

  it('renders StudiPod notices with their page and no actor', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await notifications.create(chiamaka.id, 'moderation.notice', {});
    const [notice] = (await page(chiamaka)).items;
    expect(notice).toMatchObject({
      type: 'moderation.notice',
      href: '/settings/account-standing',
      actor: null,
    });
    expect(notice?.title.length).toBeGreaterThan(0);
    expect(`${notice?.title} ${notice?.body}`).not.toContain('—');
  });

  it('pages newest first with a cursor', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    for (let index = 0; index < 5; index += 1) {
      await notifications.create(chiamaka.id, 'session.cancelled', {});
    }
    const first = await page(chiamaka, '?limit=2');
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBe(first.items[1]?.id);
    expect(first.unreadCount).toBe(5);
    const second = await page(chiamaka, `?limit=2&cursor=${first.nextCursor}`);
    const third = await page(chiamaka, `?limit=2&cursor=${second.nextCursor}`);
    expect(third.items).toHaveLength(1);
    expect(third.nextCursor).toBeNull();
    const ids = [...first.items, ...second.items, ...third.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(5);
    const times = [...first.items, ...second.items, ...third.items].map((item) => item.createdAt);
    expect([...times].sort().reverse()).toEqual(times);

    for (const query of ['?limit=51', '?limit=0', '?cursor=abc']) {
      const response = await call('GET', `/notifications${query}`, chiamaka.token);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
  });

  it('only shows a person their own notifications', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const daniel = await candidate('Daniel', 'Ubani');
    const notice = await notifications.create(chiamaka.id, 'moderation.notice', {});
    expect((await page(daniel)).items).toHaveLength(0);
    await call('POST', '/notifications/read', daniel.token, { ids: [notice?.id] });
    expect(await unreadCount(chiamaka)).toBe(1);
  });
});

describe('Deleting notifications', () => {
  it('deletes one of my notifications, and only mine', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const daniel = await candidate('Daniel', 'Ubani');
    const first = await notifications.create(chiamaka.id, 'session.cancelled', {});
    await notifications.create(chiamaka.id, 'moderation.notice', {});
    expect(await unreadCount(chiamaka)).toBe(2);

    const theirs = await call('DELETE', `/notifications/${first?.id}`, daniel.token);
    expect(theirs.statusCode).toBe(404);
    expect(errorOf(theirs).code).toBe('notifications.not_found');

    const removed = await call('DELETE', `/notifications/${first?.id}`, chiamaka.token);
    expect(removed.statusCode).toBe(204);
    const left = await page(chiamaka);
    expect(left.items.map((item) => item.id)).not.toContain(first?.id);
    expect(left.unreadCount).toBe(1);

    const again = await call('DELETE', `/notifications/${first?.id}`, chiamaka.token);
    expect(again.statusCode).toBe(404);
    const malformed = await call('DELETE', '/notifications/not-an-id', chiamaka.token);
    expect(malformed.statusCode).toBe(400);
  });

  it('clears every notification up to the time given, read or not', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const daniel = await candidate('Daniel', 'Ubani');
    await notifications.create(daniel.id, 'session.cancelled', {});
    const old = await notifications.create(chiamaka.id, 'session.cancelled', {});
    await notifications.create(chiamaka.id, 'moderation.notice', {});
    await call('POST', '/notifications/read', chiamaka.token, { ids: [old?.id] });
    const upTo = (await page(chiamaka)).items[0]?.createdAt ?? '';
    // One arrives while the confirmation is open: it stays.
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = await notifications.create(chiamaka.id, 'session.cancelled', {});

    const cleared = await call(
      'DELETE',
      `/notifications?upTo=${encodeURIComponent(upTo)}`,
      chiamaka.token,
    );
    expect(cleared.statusCode).toBe(200);
    expect(data<{ deleted: number; unreadCount: number }>(cleared)).toEqual({
      deleted: 2,
      unreadCount: 1,
    });
    expect((await page(chiamaka)).items.map((item) => item.id)).toEqual([newer?.id]);
    // Nobody else's notifications are touched.
    expect((await page(daniel)).items).toHaveLength(1);

    const all = await call('DELETE', '/notifications', chiamaka.token);
    expect(data<{ deleted: number; unreadCount: number }>(all)).toEqual({
      deleted: 1,
      unreadCount: 0,
    });
    const bad = await call('DELETE', '/notifications?upTo=yesterday', chiamaka.token);
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).code).toBe('VALIDATION_FAILED');
  });
});

describe('Notification preferences', () => {
  it('starts with everything on (but resource emails), account locked, no quiet hours and push not set up', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const response = await call('GET', '/notifications/preferences', chiamaka.token);
    expect(response.statusCode).toBe(200);
    expect(data<Preferences>(response)).toEqual({
      groups: [
        { group: 'messages', email: true, push: true, canChange: true },
        { group: 'groups', email: true, push: true, canChange: true },
        { group: 'sessions', email: true, push: true, canChange: true },
        { group: 'partners', email: true, push: true, canChange: true },
        { group: 'reminders', email: true, push: true, canChange: true },
        { group: 'announcements', email: true, push: true, canChange: true },
        { group: 'account', email: true, push: true, canChange: false },
        { group: 'updates', email: true, push: true, canChange: true },
        { group: 'feed', email: true, push: true, canChange: true },
        // New resources for your exams: email starts off.
        { group: 'resources', email: false, push: true, canChange: true },
        { group: 'billing', email: true, push: true, canChange: true },
      ],
      quietHours: null,
      push: { isAvailable: false, publicKey: null },
      // What the reminder rules send today: 24 hours, 1 hour and the room opening 10 minutes before.
      reminderTimes: [1440, 60, 10],
      availableReminderTimes: [1440, 60, 10],
      groupDigest: 'instant',
    });
  });

  it('keeps the session reminders chosen, out of the ones the rules send', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const fewer = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      reminderTimes: [1440, 10],
    });
    expect(fewer.statusCode).toBe(200);
    expect(data<Preferences>(fewer)).toMatchObject({
      reminderTimes: [1440, 10],
      availableReminderTimes: [1440, 60, 10],
    });
    expect(
      await t.prisma.notificationSettings.findUnique({
        where: { userId: chiamaka.id },
        select: { remindersOff: true },
      }),
    ).toEqual({ remindersOff: ['second'] });

    // None at all: no session reminders.
    const none = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      reminderTimes: [],
    });
    expect(data<Preferences>(none).reminderTimes).toEqual([]);

    // The administrator moves the first reminder to 48 hours: the choice follows it.
    await call('PATCH', '/notifications/preferences', chiamaka.token, {
      reminderTimes: [1440, 60],
    });
    await t.prisma.reminderRule.upsert({
      where: { key: 'session' },
      create: { key: 'session', settings: { firstBefore: '48h', secondBefore: null } },
      update: { settings: { firstBefore: '48h', secondBefore: null } },
    });
    t.app.get(NotificationSettingsStore, { strict: false }).invalidate();
    try {
      const moved = await call('GET', '/notifications/preferences', chiamaka.token);
      expect(data<Preferences>(moved)).toMatchObject({
        reminderTimes: [2880],
        availableReminderTimes: [2880, 10],
      });
      // A time the rules don't send now can't be chosen.
      const refused = await call('PATCH', '/notifications/preferences', chiamaka.token, {
        reminderTimes: [2880, 60],
      });
      expect(refused.statusCode).toBe(400);
      expect(errorOf(refused)).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: [{ field: 'reminderTimes', issue: 'not_offered' }],
      });
    } finally {
      await t.prisma.reminderRule.deleteMany({ where: { key: 'session' } });
      t.app.get(NotificationSettingsStore, { strict: false }).invalidate();
    }
    // Back to the defaults: the second reminder they kept is still on, the room one still off.
    const back = await call('GET', '/notifications/preferences', chiamaka.token);
    expect(data<Preferences>(back).reminderTimes).toEqual([1440, 60]);

    for (const body of [
      { reminderTimes: [1440, 1440] },
      { reminderTimes: ['1440'] },
      { reminderTimes: 1440 },
      { reminderTimes: [45] },
    ]) {
      const response = await call('PATCH', '/notifications/preferences', chiamaka.token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
  });

  it('saves the study group email digest', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    for (const groupDigest of ['daily', 'weekly', 'instant']) {
      const response = await call('PATCH', '/notifications/preferences', chiamaka.token, {
        groupDigest,
      });
      expect(response.statusCode).toBe(200);
      expect(data<Preferences>(response).groupDigest).toBe(groupDigest);
    }
    const bad = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      groupDigest: 'hourly',
    });
    expect(bad.statusCode).toBe(400);
    expect(errorOf(bad).code).toBe('VALIDATION_FAILED');
  });

  it('changes groups and quiet hours, and keeps account notices on', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const changed = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      groups: [
        { group: 'messages', email: false },
        { group: 'reminders', push: false },
      ],
      quietHours: { start: '22:00', end: '07:00' },
    });
    expect(changed.statusCode).toBe(200);
    const view = data<Preferences>(changed);
    expect(view.groups[0]).toEqual({
      group: 'messages',
      email: false,
      push: true,
      canChange: true,
    });
    expect(view.groups.find((item) => item.group === 'reminders')).toEqual({
      group: 'reminders',
      email: true,
      push: false,
      canChange: true,
    });
    expect(view.quietHours).toEqual({ start: '22:00', end: '07:00' });

    // Only what is sent changes.
    const again = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      groups: [{ group: 'messages', push: false }],
    });
    expect(data<Preferences>(again).groups[0]).toEqual({
      group: 'messages',
      email: false,
      push: false,
      canChange: true,
    });
    expect(data<Preferences>(again).quietHours).toEqual({ start: '22:00', end: '07:00' });

    const off = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      quietHours: null,
    });
    expect(data<Preferences>(off).quietHours).toBeNull();

    // Plan and payments save before billing sends anything, so the choice holds once it does.
    const billing = await call('PATCH', '/notifications/preferences', chiamaka.token, {
      groups: [{ group: 'billing', email: false, push: false }],
    });
    expect(billing.statusCode).toBe(200);
    expect(data<Preferences>(billing).groups.at(-1)).toEqual({
      group: 'billing',
      email: false,
      push: false,
      canChange: true,
    });

    for (const body of [
      { groups: [{ group: 'account', email: false }] },
      { groups: [{ group: 'marketing', email: false }] },
      { quietHours: { start: '25:00', end: '07:00' } },
      { quietHours: { start: '07:00', end: '07:00' } },
      { quietHours: { start: '22:00' } },
      { colour: 'blue' },
    ]) {
      const response = await call('PATCH', '/notifications/preferences', chiamaka.token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
  });

  it('refuses push subscriptions while push is not set up, and forgets them anyway', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const subscribe = await call('POST', '/notifications/push-subscriptions', chiamaka.token, {
      endpoint: ENDPOINT,
      keys: {
        p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUb',
        auth: 'tBHItJI5svbpez7KI4CCXg',
      },
    });
    expect(subscribe.statusCode).toBe(409);
    expect(errorOf(subscribe).code).toBe('notifications.push_unavailable');

    const invalid = await call('POST', '/notifications/push-subscriptions', chiamaka.token, {
      endpoint: 'http://insecure.example.com',
      keys: {},
    });
    expect(invalid.statusCode).toBe(400);
    expect(errorOf(invalid).code).toBe('VALIDATION_FAILED');

    await t.prisma.pushSubscription.create({
      data: { userId: chiamaka.id, endpoint: ENDPOINT, p256dh: 'p', auth: 'a' },
    });
    const removed = await call('DELETE', '/notifications/push-subscriptions', chiamaka.token, {
      endpoint: ENDPOINT,
    });
    expect(removed.statusCode).toBe(204);
    expect(await t.prisma.pushSubscription.count()).toBe(0);
    const again = await call('DELETE', '/notifications/push-subscriptions', chiamaka.token, {
      endpoint: ENDPOINT,
    });
    expect(again.statusCode).toBe(204);
  });
});

describe('Session reminders the person kept', () => {
  /** The worker's processor, from the API's providers (the worker module isn't loaded here). */
  function processor(): NotificationsProcessor {
    const get = <T>(type: new (...args: never[]) => T): T => t.app.get(type, { strict: false });
    return new NotificationsProcessor(
      get(PrismaService),
      get(NotificationDispatcher),
      get(NotificationsService),
      get(NotificationSettingsStore),
      get(NotificationsProducer),
      {} as VerificationRemindersService,
      {} as DataExportBuilder,
      get(AnnouncementSender),
      get(EventNotifications),
      get(ScheduledNoticesService),
      get(NotificationPreferencesService),
      get(GroupDigestService),
    );
  }

  it('sends each person of a session only the reminders they kept', async () => {
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const daniel = await candidate('Daniel', 'Ubani');
    const startsAt = new Date(Date.now() + 2 * 86_400_000);
    const session = await t.prisma.studySession.create({
      data: {
        organiserId: chiamaka.id,
        title: 'Pharmacology practice',
        subject: 'Pharmacology',
        examId: 'gb-final-frca',
        status: 'CONFIRMED',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 3_600_000),
        minutes: 60,
        participants: {
          create: [
            { userId: chiamaka.id, role: 'ORGANISER', response: 'ACCEPTED' },
            { userId: daniel.id, role: 'INVITEE', response: 'ACCEPTED' },
          ],
        },
      },
    });
    // Chiamaka keeps only the 1 hour reminder; Daniel keeps the defaults.
    await call('PATCH', '/notifications/preferences', chiamaka.token, { reminderTimes: [60] });

    const worker = processor();
    const at = startsAt.toISOString();
    const run = async (person: Person) => [
      await worker.sessionReminder({
        sessionId: session.id,
        userId: person.id,
        which: 'first',
        startsAt: at,
      }),
      await worker.sessionReminder({
        sessionId: session.id,
        userId: person.id,
        which: 'second',
        startsAt: at,
      }),
      await worker.roomOpen({ sessionId: session.id, userId: person.id, startsAt: at }),
    ];
    expect(await run(chiamaka)).toEqual([
      { status: 'turned-off' },
      { status: 'queued' },
      { status: 'turned-off' },
    ]);
    expect(await run(daniel)).toEqual([
      { status: 'queued' },
      { status: 'queued' },
      { status: 'queued' },
    ]);
    const types = async (person: Person) =>
      new Set(
        (
          await t.prisma.notification.findMany({
            where: { userId: person.id },
            select: { type: true },
          })
        ).map((row) => row.type),
      );
    expect([...(await types(chiamaka))]).toEqual(['session.reminder']);
    expect(await types(daniel)).toEqual(new Set(['session.reminder', 'session.room-open']));
  });
});

describe('Notifications in the OpenAPI document', () => {
  it('documents every endpoint under its tag, with its errors', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/notifications': ['get', 'delete'],
      '/api/v1/notifications/{id}': ['delete'],
      '/api/v1/notifications/unread-count': ['get'],
      '/api/v1/notifications/read': ['post'],
      '/api/v1/notifications/preferences': ['get', 'patch'],
      '/api/v1/notifications/push-subscriptions': ['post', 'delete'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      for (const method of methods) {
        const operation = (
          document.paths[path] as Record<
            string,
            { tags?: string[]; responses: Record<string, unknown> }
          >
        )[method];
        expect(operation?.tags).toEqual(['Notifications']);
        expect(operation?.responses['401']).toBeDefined();
      }
    }
    const subscribe = (
      document.paths['/api/v1/notifications/push-subscriptions'] as Record<
        string,
        { responses: Record<string, unknown> }
      >
    ).post;
    expect(subscribe?.responses['409']).toBeDefined();
  });
});
