import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { AnnouncementSender } from '../../src/modules/notifications/announcement-sender.service';
import { NOTIFICATION_CATALOGUE } from '../../src/modules/notifications/notification-catalogue';
import { NotificationSettingsStore } from '../../src/modules/notifications/notification-settings.store';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const BASE = '/admin/notifications';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const REASON = 'Clearer wording after feedback.';

jest.setTimeout(120_000);

let t: TestApp;
let token: string;

function call(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  auth?: string,
  body?: Record<string, unknown>,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(auth ? { authorization: `Bearer ${auth}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const errorOf = (response: LightMyRequestResponse) =>
  response.json<{
    error: { code: string; meta?: Record<string, unknown>; details?: { field: string }[] };
  }>().error;

async function signIn(email: string): Promise<string> {
  const challenge = await call('POST', '/admin/auth/sign-in', undefined, {
    email,
    password: PASSWORD,
  });
  expect(challenge.statusCode).toBe(200);
  const verified = await call('POST', '/admin/auth/sign-in/verify', undefined, {
    challengeId: data<{ challengeId: string }>(challenge).challengeId,
    code: t.email.lastCodeFor(email),
  });
  expect(verified.statusCode).toBe(200);
  return data<{ accessToken: string }>(verified).accessToken;
}

async function roleWith(key: string, permissions: string[]): Promise<string> {
  const role = await t.prisma.role.upsert({
    where: { key },
    create: { key, name: key, description: 'Test role' },
    update: {},
  });
  await t.prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
  const found = await t.prisma.permission.findMany({ where: { key: { in: permissions } } });
  await t.prisma.rolePermission.createMany({
    data: found.map((permission) => ({ roleId: role.id, permissionId: permission.id })),
  });
  return key;
}

interface TemplateSummary {
  key: string;
  channel: string;
  name: string;
  group: string;
  sentLast7Days: number;
  updatedAt: string | null;
  updatedBy: { id: string; name: string } | null;
  isEnabled: boolean;
  isAlwaysOn: boolean;
}

interface TemplateDetail extends TemplateSummary {
  title: string;
  body: string;
  fields: { key: string; label: string; example: string }[];
  limits: { title: number; body: number };
}

interface Delivery {
  id: string;
  shortId: string;
  key: string;
  name: string;
  channel: string;
  user: { id: string; shortId: string; name: string; photoUrl: string | null } | null;
  status: string;
  reason: string | null;
  attempts: number;
  ref: Record<string, string>;
  canSendAgain: boolean;
  why?: string;
}

interface DeliveryPage {
  items: Delivery[];
  total: number;
  counts: { today: number; failedToday: number };
}

async function person(firstName: string, lastName: string): Promise<string> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  return user.id;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  await seedAdministrator(t, {
    email: ADMIN,
    password: PASSWORD,
    firstName: 'Daniel',
    lastName: 'Ubani',
  });
  token = await signIn(ADMIN);
});

describe('Admin notification templates', () => {
  it('lists push, in-app and candidate email templates', async () => {
    const push = data<{ items: TemplateSummary[]; total: number; page: number; pageSize: number }>(
      await call('GET', `${BASE}/templates?channel=push&pageSize=100`, token),
    );
    const withPush = NOTIFICATION_CATALOGUE.filter((entry) => entry.channels.includes('push'));
    expect(push.total).toBe(withPush.length);
    expect(push.page).toBe(1);
    expect(push.items.find((item) => item.key === 'session.accepted')).toMatchObject({
      channel: 'push',
      group: 'sessions',
      sentLast7Days: 0,
      updatedAt: null,
      updatedBy: null,
      isEnabled: true,
      isAlwaysOn: false,
    });

    const inApp = data<{ items: TemplateSummary[] }>(
      await call('GET', `${BASE}/templates?channel=inApp&pageSize=100`, token),
    );
    expect(inApp.items.find((item) => item.key === 'moderation.notice')?.isAlwaysOn).toBe(true);

    const email = data<{ items: TemplateSummary[]; total: number }>(
      await call('GET', `${BASE}/templates?channel=email&pageSize=100`, token),
    );
    expect(email.items.every((item) => item.key.startsWith('candidate.'))).toBe(true);
    expect(email.items.find((item) => item.key === 'candidate.session-booked')).toMatchObject({
      group: 'sessions',
      isAlwaysOn: false,
    });
    expect(email.items.find((item) => item.key === 'candidate.verify-email')).toMatchObject({
      group: 'account',
      isAlwaysOn: true,
    });

    const search = data<{ items: TemplateSummary[] }>(
      await call('GET', `${BASE}/templates?search=moved`, token),
    );
    expect(search.items.length).toBeGreaterThan(0);
    expect(search.items.every((item) => /moved/i.test(`${item.name} ${item.key}`))).toBe(true);

    const paged = data<{ items: TemplateSummary[]; pageSize: number }>(
      await call('GET', `${BASE}/templates?pageSize=2&page=2`, token),
    );
    expect(paged.items).toHaveLength(2);

    const bad = await call('GET', `${BASE}/templates?channel=sms`, token);
    expect(bad.statusCode).toBe(400);
  });

  it('returns a push or in-app template with its fields and limits', async () => {
    const response = await call('GET', `${BASE}/templates/push/session.accepted`, token);
    expect(response.statusCode).toBe(200);
    const detail = data<TemplateDetail>(response);
    expect(detail.limits).toEqual({ title: 50, body: 120 });
    expect(detail.fields.map((field) => field.key)).toContain('partnerName');
    expect(detail.title.length).toBeGreaterThan(0);
    expect(
      data<TemplateDetail>(await call('GET', `${BASE}/templates/inApp/session.accepted`, token))
        .limits,
    ).toEqual({
      title: 60,
      body: 140,
    });
    for (const path of [
      '/templates/email/candidate.session-booked',
      '/templates/push/nothing.here',
      '/templates/sms/session.accepted',
      '/templates/push/moderation.notice',
    ]) {
      const missing = await call('GET', `${BASE}${path}`, token);
      expect(missing.statusCode).toBe(404);
      expect(errorOf(missing).code).toBe('notifications.not_found');
    }
  });

  it('publishes wording, checks fields and lengths, and audits the reason', async () => {
    const path = `${BASE}/templates/push/session.accepted`;
    const unknown = await call('PUT', path, token, {
      title: 'Hi {{seatNumber}}',
      body: 'Booked',
      reason: REASON,
    });
    expect(unknown.statusCode).toBe(400);
    expect(errorOf(unknown)).toMatchObject({
      code: 'notifications.unknown_field',
      meta: { field: 'title' },
    });

    const long = await call('PUT', path, token, {
      title: 'x'.repeat(51),
      body: 'Booked',
      reason: REASON,
    });
    expect(long.statusCode).toBe(400);
    expect(errorOf(long)).toMatchObject({
      code: 'notifications.too_long',
      meta: { field: 'title', max: 50 },
    });

    const noReason = await call('PUT', path, token, { title: 'Booked', body: 'Booked' });
    expect(noReason.statusCode).toBe(400);
    expect(errorOf(noReason).code).toBe('VALIDATION_FAILED');

    const published = await call('PUT', path, token, {
      title: '{partner name} said yes',
      body: '{{sessionTitle}} is on {{sessionTime}}.',
      reason: REASON,
    });
    expect(published.statusCode).toBe(200);
    const detail = data<TemplateDetail>(published);
    expect(detail.title).toBe('{{partnerName}} said yes');
    expect(detail.updatedBy?.name).toBe('Daniel Ubani');
    expect(detail.updatedAt).not.toBeNull();
    const audit = await t.prisma.auditLog.findFirst({
      where: { action: 'admin.notifications.template_published' },
    });
    expect(audit?.metadata).toMatchObject({
      key: 'session.accepted',
      channel: 'push',
      reason: REASON,
    });
    const store = t.app.get(NotificationSettingsStore, { strict: false });
    expect((await store.template('session.accepted', 'push'))?.title).toBe(
      '{{partnerName}} said yes',
    );
  });

  it('turns messages off and on, never safety notices or account emails', async () => {
    const off = await call(
      'POST',
      `${BASE}/templates/email/candidate.session-booked/turn-off`,
      token,
      {
        reason: 'Too many emails.',
      },
    );
    expect(off.statusCode).toBe(200);
    expect(data<TemplateSummary>(off)).toMatchObject({
      isEnabled: false,
      updatedBy: { name: 'Daniel Ubani' },
    });
    const store = t.app.get(NotificationSettingsStore, { strict: false });
    expect(await store.emailEnabled('candidate.session-booked')).toBe(false);

    const on = await call(
      'POST',
      `${BASE}/templates/email/candidate.session-booked/turn-on`,
      token,
      {},
    );
    expect(data<TemplateSummary>(on).isEnabled).toBe(true);

    const pushOff = await call('POST', `${BASE}/templates/push/session.moved/turn-off`, token, {
      reason: 'Testing quietly.',
    });
    expect(data<TemplateSummary>(pushOff).isEnabled).toBe(false);
    expect((await store.template('session.moved', 'push'))?.isEnabled).toBe(false);

    const noReason = await call('POST', `${BASE}/templates/push/session.moved/turn-off`, token, {});
    expect(noReason.statusCode).toBe(400);

    for (const path of ['inApp/moderation.notice', 'email/candidate.verify-email']) {
      const refused = await call('POST', `${BASE}/templates/${path}/turn-off`, token, {
        reason: REASON,
      });
      expect(refused.statusCode).toBe(409);
      expect(errorOf(refused).code).toBe('notifications.always_on');
    }
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.notifications.turned_off' } }),
    ).toBe(2);
  });

  it('emails a test to the administrator, and only for emails', async () => {
    const sent = await call(
      'POST',
      `${BASE}/templates/email/candidate.session-booked/test`,
      token,
      {},
    );
    expect(sent.statusCode).toBe(200);
    expect(data<{ sentTo: string }>(sent)).toEqual({ sentTo: 'g••••@studipod.com' });
    const email = t.email.sent.at(-1);
    expect(email?.to).toBe(ADMIN);
    expect(email?.subject.startsWith('[Test]')).toBe(true);

    const push = await call('POST', `${BASE}/templates/push/session.accepted/test`, token, {});
    expect(push.statusCode).toBe(409);
    expect(errorOf(push).code).toBe('notifications.test_email_only');
  });
});

describe('Admin delivery log', () => {
  it('lists, searches and explains deliveries, newest first', async () => {
    const chiamaka = await person('Chiamaka', 'Eze');
    const daniel = await person('Ifeoma', 'Okafor');
    const sessionId = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c41e6';
    const failed = await t.prisma.notificationDelivery.create({
      data: {
        key: 'session.moved',
        channel: 'push',
        userId: chiamaka,
        status: 'failed',
        reason: 'provider-error',
        attempts: 5,
        lastTriedAt: new Date(),
        ref: { sessionId },
      },
    });
    const invalid = await t.prisma.notificationDelivery.create({
      data: {
        key: 'session.accepted',
        channel: 'email',
        userId: daniel,
        status: 'failed',
        reason: 'invalid-address',
        attempts: 1,
        ref: { sessionId },
      },
    });
    await t.prisma.notificationDelivery.create({
      data: {
        key: 'candidate.verify-email',
        channel: 'email',
        userId: daniel,
        status: 'delivered',
        attempts: 1,
      },
    });
    await t.prisma.user.update({
      where: { id: chiamaka },
      data: { photoKey: `users/${chiamaka}/photo.webp` },
    });

    const all = data<DeliveryPage>(await call('GET', `${BASE}/deliveries`, token));
    expect(all.total).toBe(3);
    expect(all.counts).toEqual({ today: 3, failedToday: 2 });
    expect(all.items[0]?.key).toBe('candidate.verify-email');
    expect(typeof all.items[0]?.name).toBe('string');
    expect(all.items[0]?.canSendAgain).toBe(false);

    const onlyFailed = data<DeliveryPage>(
      await call('GET', `${BASE}/deliveries?status=failed`, token),
    );
    expect(onlyFailed.total).toBe(2);
    const row = onlyFailed.items.find((item) => item.id === failed.id);
    expect(row).toMatchObject({
      shortId: `msg_${failed.id.replace(/-/g, '').slice(-6)}`,
      user: {
        id: chiamaka,
        name: 'Chiamaka Eze',
        shortId: `usr_${chiamaka.replace(/-/g, '').slice(-8)}`,
        photoUrl: `${TEST_MEDIA_URL}/users/${chiamaka}/photo.webp`,
      },
      reason: 'provider-error',
      attempts: 5,
      ref: { sessionId },
      canSendAgain: true,
    });
    expect(onlyFailed.items.find((item) => item.id === invalid.id)?.canSendAgain).toBe(false);
    expect(onlyFailed.items.find((item) => item.id === invalid.id)?.user?.photoUrl).toBeNull();

    const byShortId = data<DeliveryPage>(
      await call('GET', `${BASE}/deliveries?search=${row?.shortId}`, token),
    );
    expect(byShortId.items.map((item) => item.id)).toEqual([failed.id]);
    const byUser = data<DeliveryPage>(
      await call('GET', `${BASE}/deliveries?search=${row?.user?.shortId}`, token),
    );
    expect(byUser.items.map((item) => item.id)).toEqual([failed.id]);
    const byName = data<DeliveryPage>(await call('GET', `${BASE}/deliveries?search=Ifeoma`, token));
    expect(byName.total).toBe(2);
    const byMessage = data<DeliveryPage>(
      await call('GET', `${BASE}/deliveries?search=${encodeURIComponent('moved')}`, token),
    );
    expect(byMessage.items.map((item) => item.id)).toEqual([failed.id]);
    const byChannel = data<DeliveryPage>(
      await call('GET', `${BASE}/deliveries?channel=push`, token),
    );
    expect(byChannel.total).toBe(1);

    const detail = data<Delivery>(await call('GET', `${BASE}/deliveries/${failed.id}`, token));
    expect(detail.why).toBe('Session SES-41e6 moved');
    expect((await call('GET', `${BASE}/deliveries/nope`, token)).statusCode).toBe(404);
  });

  it('sends a failed notification again, but not content it never kept', async () => {
    const chiamaka = await person('Chiamaka', 'Eze');
    const failed = await t.prisma.notificationDelivery.create({
      data: {
        key: 'session.moved',
        channel: 'push',
        userId: chiamaka,
        status: 'failed',
        reason: 'provider-error',
        attempts: 5,
        ref: { sessionId: '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c41e6' },
      },
    });
    const again = await call('POST', `${BASE}/deliveries/${failed.id}/send-again`, token);
    expect(again.statusCode).toBe(202);
    expect(data<Delivery>(again)).toMatchObject({ id: failed.id, status: 'sending', reason: null });
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.notifications.sent_again' } }),
    ).toBe(1);

    const twice = await call('POST', `${BASE}/deliveries/${failed.id}/send-again`, token);
    expect(twice.statusCode).toBe(409);
    expect(errorOf(twice).code).toBe('notifications.not_resendable');

    const code = await t.prisma.notificationDelivery.create({
      data: {
        key: 'candidate.verify-email',
        channel: 'email',
        userId: chiamaka,
        status: 'failed',
        reason: 'provider-error',
        attempts: 1,
      },
    });
    const refused = await call('POST', `${BASE}/deliveries/${code.id}/send-again`, token);
    expect(refused.statusCode).toBe(409);
    expect(errorOf(refused).code).toBe('notifications.not_resendable');
  });
});

describe('Admin reminder rules', () => {
  it('returns the defaults, with billing not live', async () => {
    const rules = data<Record<string, Record<string, unknown>>>(
      await call('GET', `${BASE}/reminder-rules`, token),
    );
    expect(rules.session).toEqual({
      firstBefore: '24h',
      secondBefore: '1h',
      roomOpen: true,
      missedSession: true,
      ignoreQuietHours: true,
      // "Rate your session" 15 minutes after a completed session.
      rateSession: true,
      updatedAt: null,
      updatedBy: null,
    });
    expect(rules.inactivity).toMatchObject({
      comeBack: false,
      comeBackAfterDays: 14,
      examDays: false,
    });
    expect(rules.billing).toMatchObject({ isLive: false });
  });

  it('changes a rule with a reason and checks the settings', async () => {
    const noReason = await call('PUT', `${BASE}/reminder-rules/session`, token, {
      settings: { firstBefore: '48h' },
    });
    expect(noReason.statusCode).toBe(400);
    expect(errorOf(noReason).code).toBe('VALIDATION_FAILED');

    const saved = await call('PUT', `${BASE}/reminder-rules/session`, token, {
      settings: { firstBefore: '48h', secondBefore: null },
      reason: 'Earlier first reminder.',
    });
    expect(saved.statusCode).toBe(200);
    const view = data<{ session: Record<string, unknown> }>(saved);
    expect(view.session).toMatchObject({
      firstBefore: '48h',
      secondBefore: null,
      roomOpen: true,
      updatedBy: { name: 'Daniel Ubani' },
    });
    const store = t.app.get(NotificationSettingsStore, { strict: false });
    expect((await store.rules()).session.firstBefore).toBe('48h');

    const invalid = await call('PUT', `${BASE}/reminder-rules/session`, token, {
      settings: { firstBefore: '3h' },
      reason: REASON,
    });
    expect(invalid.statusCode).toBe(400);
    expect(errorOf(invalid).details?.[0]?.field).toBe('settings.firstBefore');

    const inactivity = await call('PUT', `${BASE}/reminder-rules/inactivity`, token, {
      settings: { comeBack: true, comeBackAfterDays: 21 },
    });
    expect(inactivity.statusCode).toBe(200);
    expect(data<{ inactivity: Record<string, unknown> }>(inactivity).inactivity).toMatchObject({
      comeBack: true,
      comeBackAfterDays: 21,
    });

    const unknown = await call('PUT', `${BASE}/reminder-rules/holidays`, token, {
      settings: {},
      reason: REASON,
    });
    expect(unknown.statusCode).toBe(404);
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.notifications.rules_updated' } }),
    ).toBe(2);
  });
});

describe('Admin reminder rules: getting started and updates', () => {
  it('returns the defaults: everything on, new people by email and push digests off', async () => {
    const rules = data<Record<string, Record<string, unknown>>>(
      await call('GET', `${BASE}/reminder-rules`, token),
    );
    expect(rules.setup).toEqual({
      finishSetup: true,
      finishSetupFirstHours: 24,
      finishSetupSecondDays: 3,
      examCountdown: true,
      availabilityNudge: true,
      availabilityFirstDays: 2,
      availabilitySecondDays: 7,
      sendAtHour: 9,
      updatedAt: null,
      updatedBy: null,
    });
    expect(rules.digests).toMatchObject({
      newPeople: true,
      newPeopleEmail: false,
      newExams: true,
      newExamsPush: false,
      weeklySummary: true,
      weeklySummaryPush: false,
    });
  });

  it('changes them without a reason and checks ranges and order', async () => {
    const saved = await call('PUT', `${BASE}/reminder-rules/setup`, token, {
      settings: { finishSetupFirstHours: 48, finishSetupSecondDays: 5, sendAtHour: 8 },
    });
    expect(saved.statusCode).toBe(200);
    expect(data<{ setup: Record<string, unknown> }>(saved).setup).toMatchObject({
      finishSetupFirstHours: 48,
      finishSetupSecondDays: 5,
      sendAtHour: 8,
      updatedBy: { name: 'Daniel Ubani' },
    });
    const store = t.app.get(NotificationSettingsStore, { strict: false });
    expect((await store.rules()).setup.sendAtHour).toBe(8);

    const order = await call('PUT', `${BASE}/reminder-rules/setup`, token, {
      settings: { availabilityFirstDays: 7, availabilitySecondDays: 3 },
    });
    expect(order.statusCode).toBe(400);
    expect(errorOf(order)).toMatchObject({
      code: 'notifications.reminder_order',
      meta: { field: 'availabilitySecondDays' },
    });

    const range = await call('PUT', `${BASE}/reminder-rules/setup`, token, {
      settings: { sendAtHour: 3 },
    });
    expect(errorOf(range).details?.[0]?.field).toBe('settings.sendAtHour');

    const digests = await call('PUT', `${BASE}/reminder-rules/digests`, token, {
      settings: { newPeopleEmail: true, weeklySummary: false },
    });
    expect(data<{ digests: Record<string, unknown> }>(digests).digests).toMatchObject({
      newPeopleEmail: true,
      weeklySummary: false,
      newExams: true,
    });
  });
});

describe('Admin notifications permissions', () => {
  it('lets notifications.view read but not change, and refuses everyone else', async () => {
    const role = await roleWith('notification-viewer', ['notifications.view']);
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: [role] });
    const viewer = await signIn(VIEWER);
    for (const path of [
      '/templates',
      '/templates/push/session.accepted',
      '/deliveries',
      '/reminder-rules',
    ]) {
      expect((await call('GET', `${BASE}${path}`, viewer)).statusCode).toBe(200);
    }
    for (const [method, path, body] of [
      ['PUT', '/templates/push/session.accepted', { title: 'a', body: 'b', reason: REASON }],
      ['POST', '/templates/push/session.accepted/turn-off', { reason: REASON }],
      ['POST', '/templates/email/candidate.session-booked/test', {}],
      ['PUT', '/reminder-rules/inactivity', { settings: {} }],
    ] as const) {
      const response = await call(method, `${BASE}${path}`, viewer, body);
      expect(response.statusCode).toBe(403);
    }
    const nobody = await roleWith('nobody', ['dashboard.view']);
    await seedAdministrator(t, {
      email: 'no.notifications@studipod.com',
      password: PASSWORD,
      roles: [nobody],
    });
    const other = await signIn('no.notifications@studipod.com');
    expect((await call('GET', `${BASE}/templates`, other)).statusCode).toBe(403);
    expect((await call('GET', `${BASE}/templates`)).statusCode).toBe(401);
  });

  it('gives Super Admin the new sensitive notifications.manage permission', async () => {
    const permission = await t.prisma.permission.findUnique({
      where: { key: 'notifications.manage' },
    });
    expect(permission).not.toBeNull();
  });
});

function actionCode(email: string): string {
  const code = t.email
    .to(email)
    .map((message) => /to confirm .+ is (\d{6})\./.exec(message.text)?.[1])
    .filter((value): value is string => value !== undefined)
    .at(-1);
  if (!code) throw new Error(`No confirmation code was emailed to ${email}`);
  return code;
}

interface AnnouncementPage {
  items: {
    id: string;
    title: string;
    status: string;
    push: boolean;
    email: boolean;
    createdBy: { name: string } | null;
    counts: { inApp: number; push: { delivered: number }; email: { delivered: number } };
  }[];
  total: number;
  audience: number;
  pushAvailable: boolean;
  nextAllowedAt: string | null;
}

describe('Admin announcements', () => {
  const ANNOUNCEMENT = {
    title: 'New: study groups',
    body: 'Create a study group for your exam and invite your partners.',
    push: true,
    email: false,
  };

  it('says whether push is set up, without any key', async () => {
    const page = await call('GET', `${BASE}/templates`, token);
    expect(page.json<{ data: { pushAvailable: boolean } }>().data.pushAvailable).toBe(false);
    expect(page.body).not.toMatch(/VAPID_PRIVATE|privateKey/i);
  });

  it('sends one announcement to every active candidate after the emailed code', async () => {
    const chiamaka = await person('Chiamaka', 'Eze');
    const blocked = await person('Blocked', 'Person');
    await t.prisma.user.update({ where: { id: blocked }, data: { status: 'BLOCKED' } });

    const empty = data<AnnouncementPage>(await call('GET', `${BASE}/announcements`, token));
    expect(empty).toMatchObject({
      items: [],
      total: 0,
      audience: 1,
      pushAvailable: false,
      nextAllowedAt: null,
    });

    const started = await call('POST', `${BASE}/announcements`, token, ANNOUNCEMENT);
    expect(started.statusCode).toBe(201);
    const { challengeId, maskedEmail } = data<{ challengeId: string; maskedEmail: string }>(
      started,
    );
    expect(maskedEmail).toBe('g••••@studipod.com');
    // Nothing is listed or sent before the code.
    expect(data<AnnouncementPage>(await call('GET', `${BASE}/announcements`, token)).total).toBe(0);

    const wrong = await call('POST', `${BASE}/announcements/${challengeId}/confirm`, token, {
      code: actionCode(ADMIN) === '000000' ? '111111' : '000000',
    });
    expect(wrong.statusCode).toBe(400);
    expect(errorOf(wrong)).toMatchObject({
      code: 'CODE_INCORRECT',
      meta: { attemptsRemaining: 4 },
    });

    const confirmed = await call('POST', `${BASE}/announcements/${challengeId}/confirm`, token, {
      code: actionCode(ADMIN),
    });
    expect(confirmed.statusCode).toBe(202);
    expect(data<{ status: string; title: string }>(confirmed)).toMatchObject({
      status: 'queued',
      title: ANNOUNCEMENT.title,
    });

    // The worker's batch: in-app for the active candidate only, push queued.
    await t.app.get(AnnouncementSender, { strict: false }).sendBatch(challengeId);
    const notices = await t.prisma.notification.findMany({
      where: { type: 'account.announcement' },
    });
    expect(notices.map((notice) => notice.userId)).toEqual([chiamaka]);

    const listed = data<AnnouncementPage>(await call('GET', `${BASE}/announcements`, token));
    expect(listed.total).toBe(1);
    expect(listed.items[0]).toMatchObject({
      title: ANNOUNCEMENT.title,
      status: 'sent',
      push: true,
      email: false,
      createdBy: { name: 'Daniel Ubani' },
      counts: { inApp: 1 },
    });
    expect(listed.nextAllowedAt).not.toBeNull();

    // One every 10 minutes.
    const tooSoon = await call('POST', `${BASE}/announcements`, token, ANNOUNCEMENT);
    expect(tooSoon.statusCode).toBe(409);
    expect(errorOf(tooSoon).code).toBe('notifications.announcement_too_soon');

    const actions = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.notifications.announcement' } },
      select: { action: true },
    });
    expect(actions.map((row) => row.action).sort()).toEqual([
      'admin.notifications.announcement_code_failed',
      'admin.notifications.announcement_code_sent',
      'admin.notifications.announcement_sent',
    ]);
  });

  it('checks the words and needs notifications.announce', async () => {
    for (const body of [
      { ...ANNOUNCEMENT, title: 'x'.repeat(51) },
      { ...ANNOUNCEMENT, body: 'x'.repeat(121) },
      { ...ANNOUNCEMENT, title: '   ' },
      { title: 'Hi', body: 'There' },
    ]) {
      const response = await call('POST', `${BASE}/announcements`, token, body);
      expect(response.statusCode).toBe(400);
      expect(errorOf(response).code).toBe('VALIDATION_FAILED');
    }
    const expired = await call(
      'POST',
      `${BASE}/announcements/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e/confirm`,
      token,
      { code: '123456' },
    );
    expect(expired.statusCode).toBe(410);

    const role = await roleWith('notification-viewer', ['notifications.view']);
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: [role] });
    const viewer = await signIn(VIEWER);
    expect((await call('GET', `${BASE}/announcements`, viewer)).statusCode).toBe(200);
    const refused = await call('POST', `${BASE}/announcements`, viewer, ANNOUNCEMENT);
    expect(refused.statusCode).toBe(403);
  });
});

interface AnnouncementView {
  id: string;
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
  cancelledAt: string | null;
  cancelledBy: { name: string } | null;
  audience: {
    countries: { value: string; label: string }[];
    exams: { value: string; label: string }[];
    verifiedOnly: boolean;
  };
}

describe('Admin announcements: audience and schedule', () => {
  const ANNOUNCEMENT = {
    title: 'Final FRCA study week',
    body: 'Join a study group for the Final FRCA this week.',
    push: false,
    email: false,
  };
  const HOUR = 3_600_000;

  /** A candidate with a home country and exams in their onboarding answers. */
  async function candidate(
    firstName: string,
    lastName: string,
    answers: { country?: string; exams?: string[]; verified?: boolean; createdAt?: Date },
  ): Promise<string> {
    const user = await t.prisma.user.create({
      data: {
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
        firstName,
        lastName,
        emailVerifiedAt: answers.verified === false ? null : new Date(),
        ...(answers.createdAt ? { createdAt: answers.createdAt } : {}),
      },
    });
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: user.id,
        completedSteps: [],
        answeredSteps: [],
        answers: {
          ...(answers.country
            ? {
                location: {
                  countries: [answers.country],
                  homeCountry: answers.country,
                  regionId: '',
                  timezone: 'UTC',
                },
              }
            : {}),
          ...(answers.exams
            ? { exam: { exams: answers.exams.map((examId) => ({ examId, month: null })) } }
            : {}),
        },
      },
    });
    return user.id;
  }

  async function anExam(): Promise<{ value: string; label: string }> {
    const options = data<{ exams: { value: string; label: string }[] }>(
      await call('GET', `${BASE}/announcements/audience-options`, token),
    );
    const exam = options.exams.find((item) => /FRCA/i.test(item.label)) ?? options.exams[0];
    if (!exam) throw new Error('The test catalogue has no live exams');
    return exam;
  }

  async function confirmed(body: Record<string, unknown>): Promise<AnnouncementView> {
    const started = await call('POST', `${BASE}/announcements`, token, body);
    expect(started.statusCode).toBe(201);
    const { challengeId } = data<{ challengeId: string }>(started);
    const done = await call('POST', `${BASE}/announcements/${challengeId}/confirm`, token, {
      code: actionCode(ADMIN),
    });
    expect(done.statusCode).toBe(202);
    return data<AnnouncementView>(done);
  }

  it('offers catalogue countries and exams, and counts who an audience reaches', async () => {
    const exam = await anExam();
    const options = data<{ countries: { value: string; label: string }[] }>(
      await call('GET', `${BASE}/announcements/audience-options`, token),
    );
    expect(options.countries).toContainEqual({ value: 'GB', label: 'United Kingdom' });
    await candidate('Chiamaka', 'Eze', { country: 'GB', exams: [exam.value] });
    await candidate('Adebayo', 'Okafor', { country: 'NG', exams: [exam.value], verified: false });
    await candidate('Mary', 'Collins', { country: 'GB' });
    const count = async (query: string) =>
      data<{ count: number }>(
        await call('GET', `${BASE}/announcements/audience-count${query}`, token),
      ).count;
    expect(await count('')).toBe(3);
    expect(await count('?countries=GB')).toBe(2);
    expect(await count('?countries=GB,NG')).toBe(3);
    expect(await count(`?exams=${exam.value}`)).toBe(2);
    expect(await count(`?countries=GB&exams=${exam.value}`)).toBe(1);
    expect(await count(`?exams=${exam.value}&verifiedOnly=true`)).toBe(1);

    const unknown = await call('GET', `${BASE}/announcements/audience-count?countries=XX`, token);
    expect(unknown.statusCode).toBe(400);
    expect(errorOf(unknown)).toMatchObject({
      code: 'notifications.unknown_audience',
      meta: { field: 'countries', value: 'XX' },
    });
    const invalid = await call('GET', `${BASE}/announcements/audience-count?countries=GBR`, token);
    expect(invalid.statusCode).toBe(400);
    expect(errorOf(invalid).code).toBe('VALIDATION_FAILED');
  });

  it('sends only to the chosen audience and shows it in the history', async () => {
    const exam = await anExam();
    const chiamaka = await candidate('Chiamaka', 'Eze', { country: 'GB', exams: [exam.value] });
    await candidate('Adebayo', 'Okafor', { country: 'NG', exams: [exam.value] });
    await candidate('Mary', 'Collins', { country: 'GB' });

    const sent = await confirmed({
      ...ANNOUNCEMENT,
      audience: { countries: ['GB'], exams: [exam.value] },
    });
    expect(sent).toMatchObject({ status: 'queued', scheduledAt: null });
    await t.app.get(AnnouncementSender, { strict: false }).sendBatch(sent.id);
    const notices = await t.prisma.notification.findMany({
      where: { type: 'account.announcement' },
    });
    expect(notices.map((notice) => notice.userId)).toEqual([chiamaka]);

    const listed = data<{ items: AnnouncementView[] }>(
      await call('GET', `${BASE}/announcements`, token),
    );
    expect(listed.items[0]).toMatchObject({
      status: 'sent',
      audience: {
        countries: [{ value: 'GB', label: 'United Kingdom' }],
        exams: [exam],
        verifiedOnly: false,
      },
    });
    expect(listed.items[0]?.startedAt).not.toBeNull();
  });

  it('schedules one with the emailed code, keeps 10 minutes between sends, and cancels it', async () => {
    const tooSoon = await call('POST', `${BASE}/announcements`, token, {
      ...ANNOUNCEMENT,
      scheduledAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    });
    expect(tooSoon.statusCode).toBe(400);
    expect(errorOf(tooSoon).code).toBe('notifications.schedule_out_of_range');
    const tooFar = await call('POST', `${BASE}/announcements`, token, {
      ...ANNOUNCEMENT,
      scheduledAt: new Date(Date.now() + 31 * 24 * HOUR).toISOString(),
    });
    expect(tooFar.statusCode).toBe(400);
    const notADate = await call('POST', `${BASE}/announcements`, token, {
      ...ANNOUNCEMENT,
      scheduledAt: 'tomorrow',
    });
    expect(errorOf(notADate).code).toBe('VALIDATION_FAILED');

    const at = new Date(Math.ceil((Date.now() + 2 * HOUR) / 60_000) * 60_000);
    const scheduled = await confirmed({
      ...ANNOUNCEMENT,
      audience: { verifiedOnly: true },
      scheduledAt: at.toISOString(),
    });
    expect(scheduled).toMatchObject({
      status: 'scheduled',
      scheduledAt: at.toISOString(),
      startedAt: null,
      audience: { countries: [], exams: [], verifiedOnly: true },
    });
    // Nothing goes before its time.
    expect(await t.prisma.notification.count()).toBe(0);

    const clash = await call('POST', `${BASE}/announcements`, token, {
      ...ANNOUNCEMENT,
      scheduledAt: new Date(at.getTime() + 4 * 60_000).toISOString(),
    });
    expect(clash.statusCode).toBe(409);
    expect(errorOf(clash)).toMatchObject({
      code: 'notifications.announcement_time_taken',
      meta: { availableAt: new Date(at.getTime() + 10 * 60_000).toISOString() },
    });

    const page = data<{ items: AnnouncementView[]; total: number; nextAllowedAt: string | null }>(
      await call('GET', `${BASE}/announcements`, token),
    );
    expect(page.total).toBe(1);
    expect(page.items[0]?.status).toBe('scheduled');
    // Two hours ahead doesn't stop sending one now.
    expect(page.nextAllowedAt).toBeNull();

    const role = await roleWith('notification-viewer', ['notifications.view']);
    await seedAdministrator(t, { email: VIEWER, password: PASSWORD, roles: [role] });
    const viewer = await signIn(VIEWER);
    const refused = await call('POST', `${BASE}/announcements/${scheduled.id}/cancel`, viewer);
    expect(refused.statusCode).toBe(403);

    const cancelled = await call('POST', `${BASE}/announcements/${scheduled.id}/cancel`, token);
    expect(cancelled.statusCode).toBe(200);
    expect(data<AnnouncementView>(cancelled)).toMatchObject({
      status: 'cancelled',
      cancelledBy: { name: 'Daniel Ubani' },
    });
    const again = await call('POST', `${BASE}/announcements/${scheduled.id}/cancel`, token);
    expect(again.statusCode).toBe(409);
    expect(errorOf(again).code).toBe('notifications.announcement_not_cancellable');
    const missing = await call(
      'POST',
      `${BASE}/announcements/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e/cancel`,
      token,
    );
    expect(missing.statusCode).toBe(404);
    // A cancelled one frees its time.
    expect(
      (
        await call('POST', `${BASE}/announcements`, token, {
          ...ANNOUNCEMENT,
          scheduledAt: new Date(at.getTime() + 4 * 60_000).toISOString(),
        })
      ).statusCode,
    ).toBe(201);
    expect(await t.app.get(AnnouncementSender, { strict: false }).start(scheduled.id, at)).toEqual({
      status: 'skipped',
    });

    const actions = await t.prisma.auditLog.findMany({
      where: { action: { startsWith: 'admin.notifications.announcement' } },
      select: { action: true },
    });
    expect(actions.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        'admin.notifications.announcement_scheduled',
        'admin.notifications.announcement_cancelled',
      ]),
    );
  });

  it('starts a scheduled one at its time, for the people who had joined by then', async () => {
    const at = new Date(Math.ceil((Date.now() + HOUR) / 60_000) * 60_000);
    const early = await candidate('Chiamaka', 'Eze', { country: 'GB' });
    await candidate('Late', 'Joiner', {
      country: 'GB',
      createdAt: new Date(at.getTime() + 5 * 60_000),
    });
    const scheduled = await confirmed({
      ...ANNOUNCEMENT,
      audience: { countries: ['GB'] },
      scheduledAt: at.toISOString(),
    });
    const sender = t.app.get(AnnouncementSender, { strict: false });
    // The job ran early: it waits.
    expect(await sender.start(scheduled.id, new Date(at.getTime() - 60_000))).toMatchObject({
      status: 'waiting',
    });
    const startsAt = new Date(at.getTime() + 1000);
    expect(await sender.start(scheduled.id, startsAt)).toEqual({ status: 'started' });
    expect(await sender.start(scheduled.id, startsAt)).toEqual({ status: 'skipped' });
    await sender.sendBatch(scheduled.id, startsAt);
    const notices = await t.prisma.notification.findMany({
      where: { type: 'account.announcement' },
    });
    expect(notices.map((notice) => notice.userId)).toEqual([early]);
    const row = await t.prisma.announcement.findUniqueOrThrow({ where: { id: scheduled.id } });
    expect(row).toMatchObject({ status: 'sent', startedAt: startsAt });

    const actions = await t.prisma.auditLog.findMany({
      where: { action: 'admin.notifications.announcement_started' },
    });
    expect(actions).toHaveLength(1);
  });
});

describe('Admin notifications in the OpenAPI document', () => {
  it('documents every endpoint under its tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/admin/notifications/templates': ['get'],
      '/api/v1/admin/notifications/templates/{channel}/{key}': ['get', 'put'],
      '/api/v1/admin/notifications/templates/{channel}/{key}/turn-off': ['post'],
      '/api/v1/admin/notifications/templates/{channel}/{key}/turn-on': ['post'],
      '/api/v1/admin/notifications/templates/{channel}/{key}/test': ['post'],
      '/api/v1/admin/notifications/deliveries': ['get'],
      '/api/v1/admin/notifications/deliveries/{id}': ['get'],
      '/api/v1/admin/notifications/deliveries/{id}/send-again': ['post'],
      '/api/v1/admin/notifications/reminder-rules': ['get'],
      '/api/v1/admin/notifications/reminder-rules/{key}': ['put'],
      '/api/v1/admin/notifications/announcements': ['get', 'post'],
      '/api/v1/admin/notifications/announcements/{challengeId}/resend-code': ['post'],
      '/api/v1/admin/notifications/announcements/{challengeId}/confirm': ['post'],
      '/api/v1/admin/notifications/announcements/audience-options': ['get'],
      '/api/v1/admin/notifications/announcements/audience-count': ['get'],
      '/api/v1/admin/notifications/announcements/{id}/cancel': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      for (const method of methods) {
        const operation = (
          document.paths[path] as Record<
            string,
            { tags?: string[]; responses: Record<string, unknown> }
          >
        )[method];
        expect(operation?.tags).toEqual(['Admin notifications']);
        expect(operation?.responses['403']).toBeDefined();
      }
    }
  });
});
