import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { NOTIFICATION_CATALOGUE } from '../../src/modules/notifications/notification-catalogue';
import { NotificationSettingsStore } from '../../src/modules/notifications/notification-settings.store';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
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
  user: { id: string; shortId: string; name: string } | null;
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
      },
      reason: 'provider-error',
      attempts: 5,
      ref: { sessionId },
      canSendAgain: true,
    });
    expect(onlyFailed.items.find((item) => item.id === invalid.id)?.canSendAgain).toBe(false);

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
