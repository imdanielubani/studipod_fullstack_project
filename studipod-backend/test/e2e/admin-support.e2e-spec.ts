import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  type TestApp,
} from './support/test-app';

// Support tickets end to end: the admin dashboard (Support › Tickets, a ticket, agents)
// and the candidate's side of the conversation in Help › Contact support.

const API = '/api/v1';
const PASSWORD = 'violet-harbour-lantern-92';
const LEAD = 'grace.hopper@studipod.com';
const AGENT = 'katherine.johnson@studipod.com';
const VIEWER = 'mary.jackson@studipod.com';
const OUTSIDER = 'dorothy.vaughan@studipod.com';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const TICKET = {
  topic: 'video',
  subject: 'Can’t join group call',
  message: 'It says connecting and never starts.',
  includeDeviceDetails: false,
};
const DAY_MS = 24 * 60 * 60 * 1000;

let t: TestApp;

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH';

function call(
  method: Method,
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

function multipart(body: Buffer): { body: Buffer; headers: Record<string, string> } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  return {
    body: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="screenshot"; filename="s.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
      body,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
  };
}

async function candidate(
  email: string,
  name = { firstName: 'Liam', lastName: 'Murphy' },
): Promise<{ id: string; token: string }> {
  const user = await t.prisma.user.create({
    data: { email, ...name, emailVerifiedAt: new Date() },
  });
  const issued = await t.app
    .get(CandidateSessionService)
    .start(user, CONTEXT, { persistent: true });
  return { id: user.id, token: issued.view.accessToken };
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

async function admin(
  email: string,
  name: { firstName: string; lastName: string },
  roles?: string[],
): Promise<{ id: string; token: string }> {
  const id = await seedAdministrator(t, { email, password: PASSWORD, ...name, roles });
  return { id, token: await signIn(email) };
}

async function sendTicket(token: string, extra: Record<string, unknown> = {}) {
  const response = await call('POST', '/support/tickets', token, { ...TICKET, ...extra });
  expect(response.statusCode).toBe(201);
  return data<{ id: string; number: number }>(response);
}

interface Detail {
  id: string;
  status: string;
  assignee: { id: string; name: string } | null;
  firstRespondedAt: string | null;
  waitingSince: string | null;
  thread: Array<{ id: string; kind: string; author: { name: string }; body: string }>;
  history: Array<{ kind: string; from: string | null; to: string | null }>;
}

interface CandidateDetail {
  status: string;
  unread: boolean;
  canReply: boolean;
  canClose: boolean;
  reopenUntil: string | null;
  thread: Array<{
    id: string;
    from: string;
    authorName: string;
    body: string;
    hasScreenshot: boolean;
  }>;
}

beforeAll(async () => {
  t = await createTestApp();
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Admin support: permissions', () => {
  it('needs tickets.view to read, tickets.reply to answer and tickets.assign to assign', async () => {
    expect((await call('GET', '/admin/support/tickets')).statusCode).toBe(401);
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);

    const outsider = await admin(OUTSIDER, { firstName: 'Dorothy', lastName: 'Vaughan' }, [
      await roleWith('e2e-no-support', ['dashboard.view']),
    ]);
    const list = await call('GET', '/admin/support/tickets', outsider.token);
    expect(list.statusCode).toBe(403);
    expect(codeOf(list)).toBe('FORBIDDEN');

    const viewer = await admin(VIEWER, { firstName: 'Mary', lastName: 'Jackson' }, [
      await roleWith('e2e-support-viewer', ['tickets.view']),
    ]);
    expect((await call('GET', '/admin/support/tickets', viewer.token)).statusCode).toBe(200);
    expect(
      (await call('GET', `/admin/support/tickets/${ticket.id}`, viewer.token)).statusCode,
    ).toBe(200);
    for (const [method, path, body] of [
      ['POST', `/admin/support/tickets/${ticket.id}/replies`, { message: 'Hello' }],
      ['POST', `/admin/support/tickets/${ticket.id}/notes`, { note: 'Hmm' }],
      ['PATCH', `/admin/support/tickets/${ticket.id}`, { priority: 'high' }],
      ['POST', `/admin/support/tickets/${ticket.id}/assign`, { administratorId: null }],
    ] as const) {
      expect((await call(method, path, viewer.token, body)).statusCode).toBe(403);
    }
  });
});

describe('Admin support: the conversation', () => {
  it('replies to the candidate, who sees it, is told in-app and by email, and answers back', async () => {
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });

    const replied = await call('POST', `/admin/support/tickets/${ticket.id}/replies`, lead.token, {
      message: '  Please allow camera access, then join again.  ',
    });
    expect(replied.statusCode).toBe(200);
    const detail = data<Detail>(replied);
    expect(detail.status).toBe('awaiting-candidate');
    expect(detail.firstRespondedAt).not.toBeNull();
    expect(detail.waitingSince).toBeNull();
    expect(detail.thread.map((entry) => [entry.kind, entry.author.name, entry.body])).toEqual([
      ['candidate', 'Liam Murphy', TICKET.message],
      ['agent', 'Grace Hopper', 'Please allow camera access, then join again.'],
    ]);
    // Written in one transaction: same time, so only the set is certain.
    expect(detail.history.map((entry) => entry.kind).sort()).toEqual([
      'created',
      'replied',
      'status',
    ]);

    // In-app notification and the email with the reply quoted.
    const notices = await t.prisma.notification.findMany({ where: { userId: liam.id } });
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ type: 'support.reply', data: { ticketId: ticket.id } });
    const emails = t.email.to('liam@example.com');
    expect(emails).toHaveLength(1);
    expect(emails[0]?.subject).toBe(`We replied to your ticket #${ticket.number}`);
    expect(emails[0]?.text).toContain('Please allow camera access, then join again.');
    expect(emails[0]?.text).toContain(`/help/contact/tickets/${ticket.id}`);

    // Audited.
    const audit = await t.prisma.auditLog.findFirst({ where: { action: 'admin.support.replied' } });
    expect(audit?.metadata).toMatchObject({ reference: `TCK-${ticket.number}`, resolved: false });

    // The candidate: unread until they open it.
    const listed = data<Array<{ id: string; unread: boolean }>>(
      await call('GET', '/support/tickets', liam.token),
    );
    expect(listed[0]).toMatchObject({ id: ticket.id, unread: true });
    expect(
      data<{ unread: number }>(await call('GET', '/support/tickets/summary', liam.token)),
    ).toEqual({ unread: 1 });
    const opened = data<CandidateDetail>(
      await call('GET', `/support/tickets/${ticket.id}`, liam.token),
    );
    expect(opened).toMatchObject({ status: 'awaiting-candidate', canReply: true, canClose: true });
    expect(opened.thread.map((entry) => [entry.from, entry.authorName])).toEqual([
      ['candidate', 'Liam Murphy'],
      ['support', 'Grace Hopper'],
    ]);
    expect(
      data<{ unread: number }>(await call('GET', '/support/tickets/summary', liam.token)),
    ).toEqual({ unread: 0 });

    // The candidate answers: back to support, waiting again.
    const answer = await call('POST', `/support/tickets/${ticket.id}/replies`, liam.token, {
      message: 'That worked, thanks.',
    });
    expect(answer.statusCode).toBe(201);
    expect(data<CandidateDetail>(answer).status).toBe('open');
    const back = data<Detail>(await call('GET', `/admin/support/tickets/${ticket.id}`, lead.token));
    expect(back.status).toBe('open');
    expect(back.waitingSince).not.toBeNull();
    expect(back.thread.at(-1)).toMatchObject({ kind: 'candidate', body: 'That worked, thanks.' });
  });

  it('keeps internal notes away from the candidate', async () => {
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });

    const noted = await call('POST', `/admin/support/tickets/${ticket.id}/notes`, lead.token, {
      note: 'Checked the logs: camera blocked.',
    });
    expect(noted.statusCode).toBe(200);
    const detail = data<Detail>(noted);
    expect(detail.status).toBe('open');
    expect(detail.thread.at(-1)).toMatchObject({ kind: 'note', author: { name: 'Grace Hopper' } });

    const seen = data<CandidateDetail>(
      await call('GET', `/support/tickets/${ticket.id}`, liam.token),
    );
    expect(seen.thread).toHaveLength(1);
    expect(JSON.stringify(seen)).not.toContain('camera blocked');
    expect(await t.prisma.notification.count({ where: { userId: liam.id } })).toBe(0);
    expect(t.email.to('liam@example.com')).toHaveLength(0);
  });

  it('reply and resolve, then the candidate reopens within 7 days but not after', async () => {
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });

    const resolved = data<Detail>(
      await call('POST', `/admin/support/tickets/${ticket.id}/replies`, lead.token, {
        message: 'Fixed on our side.',
        resolve: true,
      }),
    );
    expect(resolved.status).toBe('resolved');

    const seen = data<CandidateDetail>(
      await call('GET', `/support/tickets/${ticket.id}`, liam.token),
    );
    expect(seen.canReply).toBe(true);
    expect(seen.reopenUntil).not.toBeNull();

    const reopened = await call('POST', `/support/tickets/${ticket.id}/replies`, liam.token, {
      message: 'It happened again.',
    });
    expect(reopened.statusCode).toBe(201);
    expect(data<CandidateDetail>(reopened)).toMatchObject({ status: 'open', reopenUntil: null });
    const history = data<Detail>(
      await call('GET', `/admin/support/tickets/${ticket.id}`, lead.token),
    ).history;
    expect(history[0]).toMatchObject({ kind: 'reopened', from: 'resolved' });

    // Resolved more than 7 days ago: locked.
    await t.prisma.supportTicket.update({
      where: { id: ticket.id },
      data: { status: 'RESOLVED', resolvedAt: new Date(Date.now() - 8 * DAY_MS) },
    });
    const late = data<CandidateDetail>(
      await call('GET', `/support/tickets/${ticket.id}`, liam.token),
    );
    expect(late).toMatchObject({ canReply: false, reopenUntil: null });
    const locked = await call('POST', `/support/tickets/${ticket.id}/replies`, liam.token, {
      message: 'Hello?',
    });
    expect(locked.statusCode).toBe(409);
    expect(codeOf(locked)).toBe('SUPPORT_TICKET_LOCKED');
  });

  it('lets the candidate close their own ticket, and nobody else', async () => {
    const liam = await candidate('liam@example.com');
    const noor = await candidate('noor@example.com', { firstName: 'Noor', lastName: 'Haddad' });
    const ticket = await sendTicket(liam.token);

    expect((await call('POST', `/support/tickets/${ticket.id}/close`, noor.token)).statusCode).toBe(
      404,
    );
    expect((await call('GET', `/support/tickets/${ticket.id}`, noor.token)).statusCode).toBe(404);
    const closed = await call('POST', `/support/tickets/${ticket.id}/close`, liam.token);
    expect(closed.statusCode).toBe(200);
    expect(data<CandidateDetail>(closed)).toMatchObject({
      status: 'closed',
      canClose: false,
      canReply: true,
    });
    // Closing again changes nothing.
    expect((await call('POST', `/support/tickets/${ticket.id}/close`, liam.token)).statusCode).toBe(
      200,
    );
    expect(await t.prisma.supportTicketEvent.count({ where: { ticketId: ticket.id } })).toBe(1);
  });

  it('adds a screenshot to the candidate’s reply, readable by them and support only', async () => {
    const liam = await candidate('liam@example.com');
    const noor = await candidate('noor@example.com', { firstName: 'Noor', lastName: 'Haddad' });
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });
    const replied = data<CandidateDetail>(
      await call('POST', `/support/tickets/${ticket.id}/replies`, liam.token, {
        message: 'Here is what I see.',
      }),
    );
    const replyId = replied.thread.at(-1)?.id ?? '';
    const path = `/support/tickets/${ticket.id}/messages/${replyId}/screenshot`;

    const form = multipart(PNG);
    const added = await call('PUT', path, liam.token, form.body, form.headers);
    expect(added.statusCode).toBe(200);
    expect(data<CandidateDetail>(added).thread.at(-1)?.hasScreenshot).toBe(true);
    const again = multipart(PNG);
    expect(codeOf(await call('PUT', path, liam.token, again.body, again.headers))).toBe(
      'SCREENSHOT_NOT_ALLOWED',
    );

    const own = await call('GET', path, liam.token);
    expect(own.statusCode).toBe(200);
    expect(own.headers['content-type']).toBe('image/png');
    expect(own.headers['cache-control']).toBe('private, no-store');
    expect(own.rawPayload.equals(PNG)).toBe(true);
    expect((await call('GET', path, noor.token)).statusCode).toBe(404);

    const forSupport = await call(
      'GET',
      `/admin/support/tickets/${ticket.id}/messages/${replyId}/screenshot`,
      lead.token,
    );
    expect(forSupport.statusCode).toBe(200);
    expect(forSupport.rawPayload.equals(PNG)).toBe(true);
    // The first message has none.
    expect(
      (
        await call(
          'GET',
          `/admin/support/tickets/${ticket.id}/messages/${ticket.id}/screenshot`,
          lead.token,
        )
      ).statusCode,
    ).toBe(404);
  });
});

describe('Admin support: assignment and changes', () => {
  it('assigns to support agents only and records the history', async () => {
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });
    const agent = await admin(AGENT, { firstName: 'Katherine', lastName: 'Johnson' }, [
      await roleWith('e2e-support-agent', ['tickets.view', 'tickets.reply']),
    ]);
    const viewer = await admin(VIEWER, { firstName: 'Mary', lastName: 'Jackson' }, [
      await roleWith('e2e-support-viewer', ['tickets.view']),
    ]);
    const assign = (administratorId: string | null) =>
      call('POST', `/admin/support/tickets/${ticket.id}/assign`, lead.token, { administratorId });

    const refused = await assign(viewer.id);
    expect(refused.statusCode).toBe(409);
    expect(codeOf(refused)).toBe('admin_support.invalid_assignee');
    expect(
      (await call('POST', `/admin/support/tickets/${ticket.id}/assign`, lead.token, {})).statusCode,
    ).toBe(400);

    const assigned = data<Detail>(await assign(agent.id));
    expect(assigned.assignee).toMatchObject({ id: agent.id, name: 'Katherine Johnson' });
    expect(assigned.history[0]).toMatchObject({
      kind: 'assigned',
      from: null,
      to: 'Katherine Johnson',
    });
    // The same person again changes nothing.
    await assign(agent.id);
    const unassigned = data<Detail>(await assign(null));
    expect(unassigned.assignee).toBeNull();
    expect(unassigned.history.map((entry) => entry.kind)).toEqual([
      'unassigned',
      'assigned',
      'created',
    ]);
    expect(
      await t.prisma.auditLog.count({
        where: { action: { in: ['admin.support.assigned', 'admin.support.unassigned'] } },
      }),
    ).toBe(2);

    // Agents list: the lead (Super Admin) and the agent, not the viewer.
    await assign(agent.id);
    const agents = data<{
      items: Array<{ id: string; name: string; isYou: boolean; open: number }>;
      capacity: number;
      unassigned: number;
    }>(await call('GET', '/admin/support/agents', lead.token));
    expect(agents.capacity).toBe(8);
    expect(agents.unassigned).toBe(0);
    expect(agents.items.map((item) => [item.name, item.isYou, item.open])).toEqual([
      ['Grace Hopper', true, 0],
      ['Katherine Johnson', false, 1],
    ]);
  });

  it('changes status, priority and category, and refuses an empty change', async () => {
    const liam = await candidate('liam@example.com');
    const ticket = await sendTicket(liam.token);
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });
    const patch = (body: Record<string, unknown>) =>
      call('PATCH', `/admin/support/tickets/${ticket.id}`, lead.token, body);

    const empty = await patch({});
    expect(empty.statusCode).toBe(400);
    expect(codeOf(empty)).toBe('VALIDATION_FAILED');
    expect((await patch({ status: 'archived' })).statusCode).toBe(400);

    const changed = data<Detail & { priority: string; topic: string }>(
      await patch({ status: 'resolved', priority: 'urgent', topic: 'billing' }),
    );
    expect(changed).toMatchObject({ status: 'resolved', priority: 'urgent', topic: 'billing' });
    expect(changed.history.slice(0, 3).map((entry) => [entry.kind, entry.from, entry.to])).toEqual(
      expect.arrayContaining([
        ['status', 'open', 'resolved'],
        ['priority', 'normal', 'urgent'],
        ['topic', 'video', 'billing'],
      ]),
    );
    const stored = await t.prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(stored.resolvedAt).not.toBeNull();

    const closed = data<Detail>(await patch({ status: 'closed' }));
    expect(closed.status).toBe('closed');
    const reopened = data<Detail>(await patch({ status: 'open' }));
    expect(reopened.status).toBe('open');
    expect(reopened.waitingSince).not.toBeNull();
    const after = await t.prisma.supportTicket.findUniqueOrThrow({ where: { id: ticket.id } });
    expect(after).toMatchObject({ resolvedAt: null, closedAt: null });
    expect(
      await t.prisma.auditLog.count({ where: { action: 'admin.support.status_changed' } }),
    ).toBe(3);
  });
});

describe('Admin support: the list', () => {
  it('filters, searches, counts tabs and pages', async () => {
    const liam = await candidate('liam@example.com');
    const ada = await candidate('ada.obi@example.com', { firstName: 'Ada', lastName: 'Obi' });
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });

    const billing = await sendTicket(ada.token, { topic: 'billing', subject: 'Charged twice' });
    const tickets = [billing];
    for (let index = 0; index < 21; index += 1) tickets.push(await sendTicket(liam.token));
    await t.prisma.supportTicket.update({
      where: { id: billing.id },
      data: {
        priority: 'URGENT',
        assignedToId: lead.id,
        createdAt: new Date('2026-11-01T10:00:00Z'),
      },
    });
    await t.prisma.supportTicket.update({
      where: { id: tickets[1]?.id },
      data: { status: 'RESOLVED', resolvedAt: new Date() },
    });

    type Page = {
      items: Array<{ id: string; reference: string; candidate: { name: string } }>;
      total: number;
      page: number;
      pageSize: number;
      counts: Record<string, number>;
    };
    const list = async (query: string) => {
      const response = await call('GET', `/admin/support/tickets${query}`, lead.token);
      expect(response.statusCode).toBe(200);
      return data<Page>(response);
    };

    const first = await list('');
    expect(first).toMatchObject({ total: 22, page: 1, pageSize: 20 });
    expect(first.items).toHaveLength(20);
    expect(first.counts).toEqual({
      all: 22,
      open: 21,
      awaitingCandidate: 0,
      resolved: 1,
      closed: 0,
    });
    expect((await list('?page=2')).items).toHaveLength(2);

    expect((await list('?status=resolved')).items.map((item) => item.id)).toEqual([tickets[1]?.id]);
    const urgent = await list('?priority=urgent&topic=billing&assignee=me');
    expect(urgent.items.map((item) => item.id)).toEqual([billing.id]);
    expect(urgent.counts.all).toBe(1);
    expect((await list('?assignee=unassigned')).total).toBe(21);
    expect((await list(`?search=TCK-${billing.number}`)).items.map((i) => i.id)).toEqual([
      billing.id,
    ]);
    expect((await list('?search=ada%20obi')).items.map((i) => i.candidate.name)).toEqual([
      'Ada Obi',
    ]);
    expect((await list('?search=charged')).total).toBe(1);
    expect((await list('?from=2026-11-01&to=2026-11-01')).items.map((i) => i.id)).toEqual([
      billing.id,
    ]);
    expect((await call('GET', '/admin/support/tickets?status=lost', lead.token)).statusCode).toBe(
      400,
    );
    expect((await call('GET', '/admin/support/tickets?from=1st', lead.token)).statusCode).toBe(400);

    const summary = data<Record<string, number>>(
      await call('GET', '/admin/support/summary', lead.token),
    );
    expect(summary).toMatchObject({
      open: 21,
      awaitingCandidate: 0,
      unassigned: 20,
      mine: 1,
      waitingFirstReply: 20,
      overdue: 1,
    });
    // The dashboard's Pending tickets agree.
    const dashboard = data<{ pendingTickets: { total: number } }>(
      await call('GET', '/admin/dashboard', lead.token),
    );
    expect(dashboard.pendingTickets.total).toBe(summary.waitingFirstReply);
  });

  it('answers 404 for unknown tickets', async () => {
    const lead = await admin(LEAD, { firstName: 'Grace', lastName: 'Hopper' });
    expect((await call('GET', '/admin/support/tickets/not-a-ticket', lead.token)).statusCode).toBe(
      404,
    );
    expect(
      (await call('GET', '/admin/support/tickets/0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e', lead.token))
        .statusCode,
    ).toBe(404);
  });
});
