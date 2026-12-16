import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { PushSender } from '../../src/modules/push-notifications/push-sender';
import { TEST_PUSH } from '../../src/modules/push-notifications/push-subscriptions.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

// Push in a browser belongs to the sign-in it was turned on with: ending that session (log
// out, sign out a device or every other one, password change) stops push there. Plus
// POST /notifications/push-subscriptions/test (Settings › Notifications › Send a test
// notification). Push is "set up" here with a fake sender, so nothing leaves the machine.

const API = '/api/v1';
const PASSWORD = 'Study#pass1';
const KEYS = {
  p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUb',
  auth: 'tBHItJI5svbpez7KI4CCXg',
};
const endpoint = (name: string) => `https://push.example.com/send/${name}`;

jest.setTimeout(120_000);

let t: TestApp;
let sessions: CandidateSessionService;
let sender: PushSender;
let send: jest.SpyInstance;

type Method = 'GET' | 'POST' | 'DELETE';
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
  response.json<{ error: { code: string } }>().error;

interface Device {
  token: string;
  sessionId: string;
}

async function candidate(): Promise<{ id: string }> {
  return t.prisma.user.create({
    data: {
      email: 'chiamaka.eze@example.com',
      firstName: 'Chiamaka',
      lastName: 'Eze',
      emailVerifiedAt: new Date(),
      passwordHash: await t.hasher.hash(PASSWORD),
    },
    select: { id: true },
  });
}

/** Signs the person in on one more browser and turns push on there. */
async function browser(userId: string, name: string): Promise<Device> {
  const user = await t.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const context = { ipAddress: '203.0.113.7', userAgent: name, requestId: 'e2e', location: null };
  const token = (await sessions.start(user, context, { persistent: true })).view.accessToken;
  const saved = await call('POST', '/notifications/push-subscriptions', token, {
    endpoint: endpoint(name),
    keys: KEYS,
  });
  expect(saved.statusCode).toBe(201);
  const session = await t.prisma.userSession.findFirstOrThrow({
    where: { userId, userAgent: name },
    select: { id: true },
  });
  return { token, sessionId: session.id };
}

const endpoints = async (): Promise<string[]> =>
  (await t.prisma.pushSubscription.findMany({ orderBy: { endpoint: 'asc' } })).map(
    (row) => row.endpoint,
  );

beforeAll(async () => {
  t = await createTestApp();
  sessions = t.app.get(CandidateSessionService);
  sender = t.app.get(PushSender, { strict: false });
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
  jest.restoreAllMocks();
  jest.spyOn(sender, 'isAvailable').mockReturnValue(true);
  send = jest.spyOn(sender, 'send').mockResolvedValue('sent');
});

describe('push subscriptions follow the sign-in', () => {
  it('links a subscription to the session that saved it', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    const row = await t.prisma.pushSubscription.findUniqueOrThrow({
      where: { endpoint: endpoint('laptop') },
    });
    expect(row.sessionId).toBe(laptop.sessionId);
  });

  it('links an older subscription again when the app sends it on start', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await t.prisma.pushSubscription.updateMany({ data: { sessionId: null } });
    await call('POST', '/notifications/push-subscriptions', laptop.token, {
      endpoint: endpoint('laptop'),
      keys: KEYS,
    });
    const row = await t.prisma.pushSubscription.findUniqueOrThrow({
      where: { endpoint: endpoint('laptop') },
    });
    expect(row.sessionId).toBe(laptop.sessionId);
  });

  it('logging out stops push on that browser only', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await browser(me.id, 'phone');
    const out = await call('POST', '/auth/log-out', laptop.token, {});
    expect(out.statusCode).toBe(204);
    expect(await endpoints()).toEqual([endpoint('phone')]);
  });

  it('logging out of every device stops push everywhere, older rows included', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await browser(me.id, 'phone');
    await t.prisma.pushSubscription.create({
      data: { userId: me.id, endpoint: endpoint('old'), p256dh: 'p', auth: 'a' },
    });
    await call('POST', '/auth/log-out', laptop.token, { allDevices: true });
    expect(await endpoints()).toEqual([]);
  });

  it('signing out one device or every other one stops push there', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    const phone = await browser(me.id, 'phone');
    await browser(me.id, 'tablet');

    const one = await call('DELETE', `/account/sessions/${phone.sessionId}`, laptop.token);
    expect(one.statusCode).toBe(204);
    expect(await endpoints()).toEqual([endpoint('laptop'), endpoint('tablet')]);

    const others = await call('POST', '/account/sessions/sign-out-others', laptop.token);
    expect(others.statusCode).toBe(200);
    expect(await endpoints()).toEqual([endpoint('laptop')]);
  });

  it('changing the password stops push on every other device', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await browser(me.id, 'phone');
    const changed = await call('POST', '/account/password', laptop.token, {
      currentPassword: PASSWORD,
      newPassword: 'Revision#pass2',
    });
    expect(changed.statusCode).toBe(200);
    expect(await endpoints()).toEqual([endpoint('laptop')]);
  });

  it('never sends to a browser whose session has ended', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    // Ended without the clean-up (for example by an older version of the API).
    await t.prisma.userSession.update({
      where: { id: laptop.sessionId },
      data: { revokedAt: new Date() },
    });
    const phone = await browser(me.id, 'phone');
    const sent = await call('POST', '/notifications/push-subscriptions/test', phone.token, {});
    expect(data<{ sent: number }>(sent)).toEqual({ sent: 1 });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: endpoint('phone') }),
      TEST_PUSH,
    );
  });
});

describe('POST /notifications/push-subscriptions/test', () => {
  it('needs a candidate access token', async () => {
    expect((await call('POST', '/notifications/push-subscriptions/test')).statusCode).toBe(401);
  });

  it('sends the test notification to this browser', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await browser(me.id, 'phone');
    const response = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {
      endpoint: endpoint('laptop'),
    });
    expect(response.statusCode).toBe(200);
    expect(data<{ sent: number }>(response)).toEqual({ sent: 1 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: endpoint('laptop') }),
      expect.objectContaining({
        title: 'StudiPod test notification',
        href: '/settings/notifications',
      }),
    );
  });

  it('sends to every signed-in browser without an endpoint', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    await browser(me.id, 'phone');
    const response = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {});
    expect(data<{ sent: number }>(response)).toEqual({ sent: 2 });
  });

  it('answers 404 for a browser without push, or one the push service says is gone', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    const unknown = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {
      endpoint: endpoint('somewhere-else'),
    });
    expect(unknown.statusCode).toBe(404);
    expect(errorOf(unknown).code).toBe('notifications.push_no_device');

    jest.spyOn(sender, 'send').mockResolvedValue('gone');
    const gone = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {
      endpoint: endpoint('laptop'),
    });
    expect(gone.statusCode).toBe(404);
    expect(await endpoints()).toEqual([]);
  });

  it('answers 502 when the push service fails, and 409 while push is not set up', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    jest.spyOn(sender, 'send').mockRejectedValue(new Error('push service down'));
    const failed = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {});
    expect(failed.statusCode).toBe(502);
    expect(errorOf(failed).code).toBe('notifications.push_test_failed');

    jest.spyOn(sender, 'isAvailable').mockReturnValue(false);
    const off = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {});
    expect(off.statusCode).toBe(409);
    expect(errorOf(off).code).toBe('notifications.push_unavailable');
  });

  it('refuses a malformed endpoint', async () => {
    const me = await candidate();
    const laptop = await browser(me.id, 'laptop');
    const response = await call('POST', '/notifications/push-subscriptions/test', laptop.token, {
      endpoint: 42,
    });
    expect(response.statusCode).toBe(400);
    expect(errorOf(response).code).toBe('VALIDATION_FAILED');
  });

  it('is documented under Notifications with its errors', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const operation = (
      document.paths['/api/v1/notifications/push-subscriptions/test'] as Record<
        string,
        { tags?: string[]; responses: Record<string, unknown> }
      >
    ).post;
    expect(operation?.tags).toEqual(['Notifications']);
    for (const status of ['200', '400', '401', '404', '409', '429', '502']) {
      expect(operation?.responses[status]).toBeDefined();
    }
  });
});
