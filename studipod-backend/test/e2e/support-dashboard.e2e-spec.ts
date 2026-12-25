import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import {
  AUTH,
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  TEST_MEDIA_URL,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const ADMIN = 'grace.hopper@studipod.com';
const VIEWER = 'katherine.johnson@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const TICKET = {
  topic: 'video',
  subject: 'Can’t join group call',
  message: 'It says connecting and never starts.',
  includeDeviceDetails: true,
};

let t: TestApp;

function call(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  token?: string,
  body?: unknown,
  headers: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin: DASHBOARD_ORIGIN,
      'user-agent': 'Mozilla/5.0 (e2e)',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const codeOf = (response: LightMyRequestResponse): string =>
  response.json<{ error: { code: string } }>().error.code;

function multipartScreenshot(body: Buffer): { body: Buffer; contentType: string } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  return {
    body: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="screenshot"; filename="s.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      body,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

async function candidate(
  email: string,
  name = { firstName: 'Liam', lastName: 'Murphy' },
): Promise<string> {
  const user = await t.prisma.user.create({
    data: { email, ...name, emailVerifiedAt: new Date() },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, CONTEXT, { persistent: true });
  return issued.view.accessToken;
}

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

/** A role with exactly these permissions (roles outlive resetState, so it is reset here). */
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

beforeAll(async () => {
  t = await createTestApp();
  expect(AUTH).toBe('/api/v1/admin/auth');
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Contact support (webapp)', () => {
  it('needs the candidate access token', async () => {
    expect((await call('POST', '/support/tickets', undefined, TICKET)).statusCode).toBe(401);
  });

  it('sends a ticket, lists it and keeps the device only when asked', async () => {
    const token = await candidate('liam@example.com');
    const sent = await call('POST', '/support/tickets', token, {
      ...TICKET,
      relatedSession: 'Physiology SOE with Maya Thompson · Sun 29 Nov, 14:00',
    });
    expect(sent.statusCode).toBe(201);
    const ticket = data<{ id: string; number: number; status: string; hasScreenshot: boolean }>(
      sent,
    );
    expect(ticket).toMatchObject({ status: 'open', hasScreenshot: false });
    // Ticket numbers start at 1001 (TCK-1001).
    expect(ticket.number).toBeGreaterThanOrEqual(1001);

    const stored = await t.prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(stored).toMatchObject({
      priority: 'NORMAL',
      deviceDetails: 'Mozilla/5.0 (e2e)',
      relatedSession: 'Physiology SOE with Maya Thompson · Sun 29 Nov, 14:00',
    });

    const without = await call('POST', '/support/tickets', token, {
      ...TICKET,
      includeDeviceDetails: false,
    });
    const second = await t.prisma.supportTicket.findUniqueOrThrow({
      where: { id: data<{ id: string }>(without).id },
    });
    expect(second.deviceDetails).toBeNull();

    const listed = data<Array<{ id: string }>>(await call('GET', '/support/tickets', token));
    expect(listed.map((item) => item.id)).toEqual([second.id, ticket.id]);
    const other = await candidate('noor@example.com');
    expect(data<unknown[]>(await call('GET', '/support/tickets', other))).toEqual([]);
  });

  it('checks the fields', async () => {
    const token = await candidate('liam@example.com');
    const response = await call('POST', '/support/tickets', token, {
      ...TICKET,
      topic: 'weather',
      subject: '   ',
    });
    expect(response.statusCode).toBe(400);
    expect(codeOf(response)).toBe('VALIDATION_FAILED');
  });

  it('adds one screenshot to the candidate’s own new ticket', async () => {
    const token = await candidate('liam@example.com');
    const { id } = data<{ id: string }>(await call('POST', '/support/tickets', token, TICKET));
    const upload = (bytes: Buffer, as = token) => {
      const form = multipartScreenshot(bytes);
      return call('PUT', `/support/tickets/${id}/screenshot`, as, form.body, {
        'content-type': form.contentType,
      });
    };

    expect(codeOf(await upload(Buffer.from('not an image')))).toBe('SCREENSHOT_UNSUPPORTED_TYPE');
    expect((await upload(PNG, await candidate('noor@example.com'))).statusCode).toBe(404);

    const added = await upload(PNG);
    expect(added.statusCode).toBe(200);
    expect(data<{ hasScreenshot: boolean }>(added).hasScreenshot).toBe(true);
    const stored = await t.prisma.supportTicketScreenshot.findUniqueOrThrow({
      where: { ticketId: id },
    });
    expect(stored.contentType).toBe('image/png');

    const again = await upload(PNG);
    expect(again.statusCode).toBe(409);
    expect(codeOf(again)).toBe('SCREENSHOT_NOT_ALLOWED');
  });
});

describe('Admin dashboard', () => {
  it('needs dashboard.view', async () => {
    expect((await call('GET', '/admin/dashboard')).statusCode).toBe(401);
    await seedAdministrator(t, {
      email: VIEWER,
      password: PASSWORD,
      roles: [await roleWith('e2e-exams-viewer', ['exams.view'])],
    });
    const response = await call('GET', '/admin/dashboard', await signIn(VIEWER));
    expect(response.statusCode).toBe(403);
  });

  it('counts candidates and tickets, lists pending tickets and activity', async () => {
    const graceId = await seedAdministrator(t, {
      email: ADMIN,
      password: PASSWORD,
      firstName: 'Grace',
      lastName: 'Hopper',
    });
    const admin = await signIn(ADMIN);
    await t.prisma.administrator.update({
      where: { id: graceId },
      data: { photoKey: `admins/${graceId}/photo.webp` },
    });

    const liam = await candidate('liam@example.com');
    await candidate('omar@example.com', { firstName: 'Omar', lastName: 'Haddad' });
    const old = await t.prisma.user.create({
      data: {
        email: 'old@example.com',
        firstName: 'Old',
        lastName: 'Account',
        createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000),
      },
    });

    await call('POST', '/support/tickets', liam, TICKET);
    const urgent = data<{ id: string; number: number }>(
      await call('POST', '/support/tickets', liam, { ...TICKET, subject: 'Charged twice' }),
    );
    await t.prisma.supportTicket.update({
      where: { id: urgent.id },
      data: { priority: 'URGENT', createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    });
    const waiting = data<{ id: string }>(await call('POST', '/support/tickets', liam, TICKET));
    await t.prisma.supportTicket.update({
      where: { id: waiting.id },
      data: { status: 'AWAITING_CANDIDATE' },
    });

    const response = await call('GET', '/admin/dashboard', admin);
    expect(response.statusCode).toBe(200);
    const view = data<{
      now: Record<string, unknown>;
      kpis: Record<string, unknown>;
      pendingTickets: { total: number; items: Array<Record<string, unknown>> };
      recentPayments: unknown;
      activity: {
        items: Array<{
          administrator: { name: string; photoUrl: string | null };
          description: string;
        }>;
      };
    }>(response);

    expect(view.now).toEqual({
      activeNow: { tracked: true, value: 2 },
      sessionsInProgress: { tracked: true, value: 0 },
      openTickets: { tracked: true, value: 3 },
    });
    expect(view.kpis).toEqual({
      totalUsers: { tracked: true, value: 3, newLast30Days: 2 },
      activeUsers: { tracked: true, value: 2, percentOfUsers: 67 },
      newRegistrations: { tracked: true, value: 2, previous30Days: 1 },
      activeSubscriptions: { tracked: true, value: 0 },
      monthlyRecurringRevenue: { tracked: true, valueCents: 0, currency: 'usd' },
      studySessions: { tracked: true, value: 0 },
      videoMinutes: { tracked: false },
      openTickets: { tracked: true, value: 3, overdue: 1 },
      studyGroups: { tracked: true, value: 0, suspended: 0 },
    });
    expect(view.pendingTickets.total).toBe(2);
    expect(view.pendingTickets.items[0]).toMatchObject({
      reference: `TCK-${urgent.number}`,
      subject: 'Charged twice',
      candidateName: 'Liam Murphy',
      topic: 'video',
      priority: 'urgent',
      overdue: true,
    });
    expect(view.recentPayments).toEqual({ tracked: true, items: [] });
    expect(view.activity.items[0]).toMatchObject({
      administrator: {
        name: 'Grace Hopper',
        photoUrl: `${TEST_MEDIA_URL}/admins/${graceId}/photo.webp`,
      },
      description: 'Signed in',
    });
    expect(old.id).toBeTruthy();
  });

  it('leaves out what the role can’t open', async () => {
    await seedAdministrator(t, {
      email: VIEWER,
      password: PASSWORD,
      roles: [await roleWith('e2e-dashboard-only', ['dashboard.view'])],
    });
    const response = await call('GET', '/admin/dashboard', await signIn(VIEWER));
    expect(response.statusCode).toBe(200);
    const view = data<Record<string, unknown>>(response);
    expect(view).toEqual({ generatedAt: expect.any(String) as string, now: {}, kpis: {} });
  });
});

describe('OpenAPI document', () => {
  type Op = { tags?: string[]; responses: Record<string, unknown>; security?: unknown };
  it('documents Support and the Admin dashboard', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const op = (path: string, method: 'get' | 'post' | 'put' | 'patch'): Op => {
      const found = (document.paths[`/api/v1/${path}`] as Record<string, Op> | undefined)?.[method];
      if (!found) throw new Error(`${method.toUpperCase()} ${path} is not documented`);
      return found;
    };
    for (const [path, method, status] of [
      ['support/tickets', 'post', '201'],
      ['support/tickets', 'get', '200'],
      ['support/tickets/{id}/screenshot', 'put', '200'],
      ['support/tickets/summary', 'get', '200'],
      ['support/tickets/{id}', 'get', '200'],
      ['support/tickets/{id}/replies', 'post', '201'],
      ['support/tickets/{id}/close', 'post', '200'],
      ['support/tickets/{id}/messages/{messageId}/screenshot', 'put', '200'],
      ['support/tickets/{id}/messages/{messageId}/screenshot', 'get', '200'],
    ] as const) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Support']);
      expect(Object.keys(documented.responses)).toEqual(expect.arrayContaining([status, '401']));
      expect(JSON.stringify(documented.security)).toContain('candidateAccessToken');
    }
    const dashboard = op('admin/dashboard', 'get');
    expect(dashboard.tags).toEqual(['Admin dashboard']);
    expect(Object.keys(dashboard.responses)).toEqual(expect.arrayContaining(['200', '401', '403']));
    expect(document.components?.schemas).toHaveProperty('DashboardDoc');
    for (const [path, method] of [
      ['admin/support/summary', 'get'],
      ['admin/support/agents', 'get'],
      ['admin/support/tickets', 'get'],
      ['admin/support/tickets/{id}', 'get'],
      ['admin/support/tickets/{id}', 'patch'],
      ['admin/support/tickets/{id}/messages/{messageId}/screenshot', 'get'],
      ['admin/support/tickets/{id}/replies', 'post'],
      ['admin/support/tickets/{id}/notes', 'post'],
      ['admin/support/tickets/{id}/assign', 'post'],
    ] as const) {
      const documented = op(path, method);
      expect(documented.tags).toEqual(['Admin support']);
      expect(Object.keys(documented.responses)).toEqual(
        expect.arrayContaining(['200', '401', '403']),
      );
      expect(JSON.stringify(documented.security)).toContain('accessToken');
    }
    expect(document.components?.schemas).toHaveProperty('AdminTicketDetailDoc');
    expect(document.components?.schemas).toHaveProperty('SupportTicketDetailDoc');
  });
});
