import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const DAY = 86_400_000;

jest.setTimeout(120_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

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
    error: {
      code: string;
      meta?: Record<string, unknown>;
      details?: { field: string; issue: string }[];
    };
  }>().error;

interface Person {
  id: string;
  token: string;
}

interface Conversation {
  id: string;
  partner: { id: string; fullName: string; firstName: string; initials: string };
  lastMessage: { id: string; text: string | null; fromMe: boolean; status: string | null } | null;
  unreadCount: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
  isNewPartner: boolean;
  canMessage: boolean;
  cantMessageReason: string | null;
  updatedAt: string;
}

interface ConversationList {
  items: Conversation[];
  unreadTotal: number;
  restriction: { until: string } | null;
}

interface Message {
  id: string;
  fromMe: boolean;
  text: string | null;
  status: string | null;
  isRemoved: boolean;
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

const list = async (person: Person, filter = 'all') =>
  data<ConversationList>(
    await call('GET', `/messages/conversations?filter=${filter}`, person.token),
  );
const unread = async (person: Person) =>
  data<{ count: number }>(await call('GET', '/messages/unread', person.token)).count;

async function open(from: Person, to: Person): Promise<string> {
  const response = await call('POST', '/messages/conversations', from.token, { partnerId: to.id });
  expect(response.statusCode).toBe(200);
  return data<Conversation>(response).id;
}

async function send(from: Person, conversationId: string, text: string): Promise<Message> {
  const response = await call(
    'POST',
    `/messages/conversations/${conversationId}/messages`,
    from.token,
    {
      text,
    },
  );
  expect(response.statusCode).toBe(201);
  return data<Message>(response);
}

const thread = async (person: Person, conversationId: string, query = '') =>
  data<{ items: Message[]; hasMore: boolean }>(
    await call('GET', `/messages/conversations/${conversationId}/messages${query}`, person.token),
  );

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Messages', () => {
  it('needs a candidate access token', async () => {
    expect((await call('GET', '/messages/conversations')).statusCode).toBe(401);
    expect((await call('GET', '/messages/unread')).statusCode).toBe(401);
    expect((await call('POST', '/messages/reports', undefined, {})).statusCode).toBe(401);
  });

  it('lists new partners, sends, and moves messages from sent to delivered to seen', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);

    const first = await list(amara);
    expect(first.items).toHaveLength(1);
    expect(first.items[0]).toMatchObject({
      partner: { id: chidi.id, fullName: 'Chidi Obi', firstName: 'Chidi', initials: 'CO' },
      lastMessage: null,
      isNewPartner: true,
      canMessage: true,
      cantMessageReason: null,
      unreadCount: 0,
    });
    const id = first.items[0]!.id;
    expect(await open(amara, chidi)).toBe(id);

    const sent = await send(amara, id, '  Are we still on for 7pm?  ');
    expect(sent).toMatchObject({ fromMe: true, text: 'Are we still on for 7pm?', status: 'sent' });

    expect(await unread(chidi)).toBe(1);
    const theirs = await list(chidi);
    expect(theirs.unreadTotal).toBe(1);
    expect(theirs.items[0]).toMatchObject({
      unreadCount: 1,
      isNewPartner: false,
      lastMessage: { text: 'Are we still on for 7pm?', fromMe: false, status: null },
    });
    // Chidi's app loaded the list: delivered.
    expect((await thread(amara, id)).items[0]?.status).toBe('delivered');

    expect((await call('POST', `/messages/conversations/${id}/read`, chidi.token)).statusCode).toBe(
      204,
    );
    expect(await unread(chidi)).toBe(0);
    expect((await thread(amara, id)).items[0]?.status).toBe('seen');
    expect((await list(amara)).items[0]?.lastMessage?.status).toBe('seen');
  });

  it('mutes, marks unread and keeps archived chats archived on a new message', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);

    const patched = await call('PATCH', `/messages/conversations/${id}`, chidi.token, {
      isMuted: true,
      isArchived: true,
    });
    expect(data<Conversation>(patched)).toMatchObject({ isMuted: true, isArchived: true });
    await send(amara, id, 'Hello');
    expect((await list(chidi)).items).toHaveLength(0);
    expect((await list(chidi, 'archived')).items.map((c) => c.id)).toEqual([id]);
    expect((await list(chidi, 'unread')).items.map((c) => c.id)).toEqual([id]);
    // Archived chats don't count on the badge.
    expect(await unread(chidi)).toBe(0);

    await call('PATCH', `/messages/conversations/${id}`, chidi.token, { isArchived: false });
    expect(await unread(chidi)).toBe(1);
    await call('POST', `/messages/conversations/${id}/read`, chidi.token);
    await call('PATCH', `/messages/conversations/${id}`, chidi.token, { isMarkedUnread: true });
    expect(await unread(chidi)).toBe(1);
    expect((await list(chidi)).items[0]).toMatchObject({ isMarkedUnread: true, unreadCount: 0 });
    await call('POST', `/messages/conversations/${id}/read`, chidi.token);
    expect(await unread(chidi)).toBe(0);
  });

  it('pages oldest first and deletes a message for one person only', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const sent: Message[] = [];
    for (const text of ['one', 'two', 'three', 'four']) sent.push(await send(amara, id, text));

    const page = await thread(chidi, id, '?limit=2');
    expect(page).toMatchObject({ hasMore: true });
    expect(page.items.map((m) => m.text)).toEqual(['three', 'four']);
    const before = await thread(chidi, id, `?limit=2&before=${page.items[0]!.id}`);
    expect(before.items.map((m) => m.text)).toEqual(['one', 'two']);
    expect(before.hasMore).toBe(false);

    const hidden = await call(
      'DELETE',
      `/messages/conversations/${id}/messages/${sent[3]!.id}`,
      chidi.token,
    );
    expect(hidden.statusCode).toBe(204);
    expect((await thread(chidi, id)).items.map((m) => m.text)).toEqual(['one', 'two', 'three']);
    expect((await thread(amara, id)).items.map((m) => m.text)).toEqual([
      'one',
      'two',
      'three',
      'four',
    ]);
    expect((await list(chidi)).items[0]?.lastMessage?.text).toBe('three');
  });

  it('only lets connected partners write, and keeps former partners readable', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const bola = await candidate('Bola', 'Ade');
    await partners(amara, chidi);

    const stranger = await call('POST', '/messages/conversations', amara.token, {
      partnerId: bola.id,
    });
    expect(stranger.statusCode).toBe(403);
    expect(errorOf(stranger).code).toBe('messages.not_allowed');
    const self = await call('POST', '/messages/conversations', amara.token, {
      partnerId: amara.id,
    });
    expect(self.statusCode).toBe(400);

    const id = await open(amara, chidi);
    await send(amara, id, 'See you');
    expect((await call('GET', `/messages/conversations/${id}`, bola.token)).statusCode).toBe(404);
    expect(errorOf(await call('GET', `/messages/conversations/${id}`, bola.token)).code).toBe(
      'messages.not_found',
    );

    expect((await call('DELETE', `/partners/${chidi.id}`, amara.token)).statusCode).toBe(204);
    const former = (await list(amara)).items[0];
    expect(former).toMatchObject({ id, canMessage: false, cantMessageReason: 'notConnected' });
    expect((await thread(amara, id)).items).toHaveLength(1);
    const refused = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hello?',
    });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused).code).toBe('messages.not_allowed');
  });

  it('stops messages both ways after a block, without telling the blocked person', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    await send(chidi, id, 'Hi');

    const blocked = await call('POST', '/partners/blocks', amara.token, {
      userId: chidi.id,
      source: 'messages',
    });
    expect(blocked.statusCode).toBe(204);
    expect(await t.prisma.userBlock.findFirstOrThrow()).toMatchObject({ source: 'MESSAGES' });

    for (const person of [amara, chidi]) {
      const view = data<Conversation>(
        await call('GET', `/messages/conversations/${id}`, person.token),
      );
      expect(view).toMatchObject({ canMessage: false, cantMessageReason: 'unavailable' });
      const refused = await call('POST', `/messages/conversations/${id}/messages`, person.token, {
        text: 'Hello',
      });
      expect(refused.statusCode).toBe(403);
    }
    expect(JSON.stringify(await list(chidi))).not.toContain('blocked');
  });

  it('checks the text and limits sending to 30 a minute', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const path = `/messages/conversations/${id}/messages`;

    expect((await call('POST', path, amara.token, { text: '   ' })).statusCode).toBe(400);
    expect((await call('POST', path, amara.token, { text: 'x'.repeat(2001) })).statusCode).toBe(
      400,
    );
    expect((await call('POST', path, amara.token, { text: 'x'.repeat(2000) })).statusCode).toBe(
      201,
    );
    await t.prisma.message.createMany({
      data: Array.from({ length: 29 }, (_, i) => ({
        conversationId: id,
        senderId: amara.id,
        body: `quick ${i}`,
      })),
    });
    const limited = await call('POST', path, amara.token, { text: 'one more' });
    expect(limited.statusCode).toBe(429);
    expect(errorOf(limited)).toMatchObject({ code: 'messages.rate_limited' });
    expect(errorOf(limited).meta?.retryAt).toEqual(expect.any(String));
  });

  it('stops a restricted candidate sending, and says until when', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const until = new Date(Date.now() + 3 * DAY);
    const moderationCase = await t.prisma.moderationCase.create({
      data: {
        kind: 'MESSAGES',
        subjectId: amara.id,
        reason: 'HARASSMENT',
        severity: 'HIGH',
        status: 'DECIDED',
        dueAt: new Date(),
      },
    });
    await t.prisma.moderationDecision.create({
      data: {
        caseId: moderationCase.id,
        userId: amara.id,
        kind: 'RESTRICT',
        reasonCategory: 'HARASSMENT',
        note: 'Team note that must stay private',
        days: 3,
        endsAt: until,
        appealBy: new Date(Date.now() + 14 * DAY),
      },
    });

    const mine = await list(amara);
    expect(mine.restriction).toEqual({ until: until.toISOString() });
    expect(mine.items[0]).toMatchObject({ canMessage: false, cantMessageReason: 'restricted' });
    const refused = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hello',
    });
    expect(refused.statusCode).toBe(403);
    expect(errorOf(refused)).toMatchObject({
      code: 'messages.restricted',
      meta: { until: until.toISOString() },
    });
    // The other person can still write.
    await send(chidi, id, 'Still here');
  });

  it('reports messages into a confidential Moderation case and can block too', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const mine = await send(amara, id, 'Mine');
    const theirs = await send(chidi, id, 'Something unkind');

    const wrongReason = await call('POST', '/messages/reports', amara.token, {
      conversationId: id,
      messageIds: [theirs.id],
      reason: 'fake',
      alsoBlock: false,
    });
    expect(wrongReason.statusCode).toBe(400);
    expect(errorOf(wrongReason).details).toEqual([{ field: 'reason', issue: 'not-for-messages' }]);
    const noDetails = await call('POST', '/messages/reports', amara.token, {
      conversationId: id,
      reason: 'other',
      alsoBlock: false,
    });
    expect(errorOf(noDetails).details).toEqual([{ field: 'details', issue: 'required' }]);
    const ownMessage = await call('POST', '/messages/reports', amara.token, {
      conversationId: id,
      messageIds: [mine.id],
      reason: 'spam',
      alsoBlock: false,
    });
    expect(errorOf(ownMessage).details).toEqual([{ field: 'messageIds', issue: 'not-theirs' }]);

    const reported = await call('POST', '/messages/reports', amara.token, {
      conversationId: id,
      messageIds: [theirs.id],
      reason: 'harassment',
      details: 'Keeps saying this.',
      alsoBlock: true,
    });
    expect(reported.statusCode).toBe(204);
    const report = await t.prisma.userReport.findFirstOrThrow({
      include: { messages: true, case: true },
    });
    expect(report).toMatchObject({
      reporterId: amara.id,
      reportedId: chidi.id,
      reason: 'HARASSMENT',
      source: 'messages',
      messages: [{ messageId: theirs.id }],
      case: { kind: 'MESSAGES', severity: 'HIGH', status: 'SUBMITTED', number: 2001 },
    });
    expect(await t.prisma.userBlock.findFirstOrThrow()).toMatchObject({
      blockerId: amara.id,
      blockedId: chidi.id,
      source: 'MESSAGES',
    });
    // Reporting the person (no messages) opens a separate user case.
    const person = await call('POST', '/messages/reports', amara.token, {
      conversationId: id,
      reason: 'noShow',
      alsoBlock: false,
    });
    expect(person.statusCode).toBe(204);
    expect(await t.prisma.moderationCase.count()).toBe(2);
  });

  it('documents every endpoint under the Messages tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/messages/conversations': ['get', 'post'],
      '/api/v1/messages/unread': ['get'],
      '/api/v1/messages/conversations/{id}': ['get', 'patch'],
      '/api/v1/messages/conversations/{id}/messages': ['get', 'post'],
      '/api/v1/messages/conversations/{id}/read': ['post'],
      '/api/v1/messages/conversations/{id}/messages/{messageId}': ['delete'],
      '/api/v1/messages/reports': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual(['Messages']);
    }
  });
});
