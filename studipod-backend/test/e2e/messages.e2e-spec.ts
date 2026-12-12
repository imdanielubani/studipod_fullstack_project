import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const DAY = 86_400_000;

jest.setTimeout(120_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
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
  lastMessage: {
    id: string;
    text: string | null;
    fromMe: boolean;
    status: string | null;
    isDeleted: boolean;
  } | null;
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
  isDeleted: boolean;
  editedAt: string | null;
  replyTo: {
    id: string;
    fromMe: boolean;
    text: string | null;
    isRemoved: boolean;
    isDeleted: boolean;
  } | null;
  reactions: { emoji: string; count: number; isMine: boolean }[];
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

  it('searches every conversation, newest first, without hidden or removed messages', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const tunde = await candidate('Tunde', 'Bakare');
    await partners(daniel, chiamaka);
    await partners(daniel, tunde);
    const withChiamaka = await open(daniel, chiamaka);
    const withTunde = await open(daniel, tunde);
    const first = await send(chiamaka, withChiamaka, 'Bring the anticoagulant questions');
    const hidden = await send(daniel, withChiamaka, 'Anticoagulant notes are in the folder');
    const removed = await send(tunde, withTunde, 'ANTICOAGULANT reversal at 7?');
    const newest = await send(tunde, withTunde, 'Warfarin and anticoagulants tonight');
    await send(tunde, withTunde, 'Nothing to see here');
    await t.prisma.message.update({ where: { id: removed.id }, data: { removedAt: new Date() } });
    await call(
      'DELETE',
      `/messages/conversations/${withChiamaka}/messages/${hidden.id}`,
      daniel.token,
    );
    // Chiamaka and Tunde aren't partners: Tunde's words never show in her search.
    const theirs = await call('GET', '/messages/search?q=warfarin', chiamaka.token);
    expect(data<{ items: unknown[] }>(theirs).items).toEqual([]);

    type Page = {
      items: { conversationId: string; message: { id: string; fromMe: boolean } }[];
      hasMore: boolean;
    };
    const found = data<Page>(await call('GET', '/messages/search?q=anticoag', daniel.token));
    expect(found.items.map((item) => item.message.id)).toEqual([newest.id, first.id]);
    expect(found.items[0]?.conversationId).toBe(withTunde);
    expect(found.items[0]?.message.fromMe).toBe(false);
    expect(found.hasMore).toBe(false);

    const older = data<Page>(
      await call('GET', `/messages/search?q=anticoag&before=${newest.id}`, daniel.token),
    );
    expect(older.items.map((item) => item.message.id)).toEqual([first.id]);

    // % and _ are searched as typed.
    const literal = await call('GET', '/messages/search?q=%25%25', daniel.token);
    expect(data<Page>(literal).items).toEqual([]);
    const tooShort = await call('GET', '/messages/search?q=a', daniel.token);
    expect(tooShort.statusCode).toBe(400);
    expect(errorOf(tooShort).details?.[0]?.field).toBe('q');
  });

  it('undoes delete for me', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await partners(daniel, chiamaka);
    const id = await open(daniel, chiamaka);
    const message = await send(chiamaka, id, 'Page 42 has the answer');
    const path = `/messages/conversations/${id}/messages/${message.id}`;
    expect((await call('DELETE', path, daniel.token)).statusCode).toBe(204);
    const page = async () =>
      data<{ items: Message[] }>(
        await call('GET', `/messages/conversations/${id}/messages`, daniel.token),
      ).items;
    expect(await page()).toEqual([]);
    expect((await call('POST', `${path}/restore`, daniel.token)).statusCode).toBe(204);
    expect((await page()).map((item) => item.id)).toEqual([message.id]);
    // Again: nothing to undo, still fine.
    expect((await call('POST', `${path}/restore`, daniel.token)).statusCode).toBe(204);
    const stranger = await candidate('Tunde', 'Bakare');
    expect((await call('POST', `${path}/restore`, stranger.token)).statusCode).toBe(404);
  });

  it('shares online status only when both people share theirs', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await partners(daniel, chiamaka);
    await open(daniel, chiamaka);
    const seenAt = new Date('2026-12-12T09:30:00.000Z');
    await t.prisma.user.update({ where: { id: chiamaka.id }, data: { lastSeenAt: seenAt } });
    type Presence = { isOnline: boolean; lastSeenAt: string | null } | null;
    const presenceOf = async (viewer: Person) =>
      ((await list(viewer)).items[0]?.partner as { presence?: Presence } | undefined)?.presence;

    expect(await presenceOf(daniel)).toEqual({
      isOnline: false,
      lastSeenAt: seenAt.toISOString(),
    });
    expect(data(await call('GET', '/messages/presence', daniel.token))).toEqual({
      showOnline: true,
    });

    // Daniel hides his: he no longer sees hers, and she no longer sees his.
    const hidden = await call('PATCH', '/messages/presence', daniel.token, { showOnline: false });
    expect(data(hidden)).toEqual({ showOnline: false });
    expect(await presenceOf(daniel)).toBeNull();
    expect(await presenceOf(chiamaka)).toBeNull();
    await call('PATCH', '/messages/presence', daniel.token, { showOnline: true });
    expect(await presenceOf(chiamaka)).not.toBeNull();

    // A block hides it both ways.
    await t.prisma.userBlock.create({
      data: { blockerId: chiamaka.id, blockedId: daniel.id, source: 'MESSAGES' },
    });
    expect(await presenceOf(daniel)).toBeNull();

    const invalid = await call('PATCH', '/messages/presence', daniel.token, { showOnline: 'yes' });
    expect(invalid.statusCode).toBe(400);
  });

  it('lets the sender edit for 15 minutes, keeping the earlier text for Moderation only', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const message = await send(amara, id, 'See you at 7');
    const updated = jest.spyOn(t.app.get(RealtimePublisher), 'messageUpdated');
    const path = `/messages/conversations/${id}/messages/${message.id}`;

    const edited = await call('PATCH', path, amara.token, { text: '  See you at 8  ' });
    expect(edited.statusCode).toBe(200);
    expect(data<Message>(edited)).toMatchObject({
      id: message.id,
      text: 'See you at 8',
      editedAt: expect.any(String) as string,
    });
    expect(updated.mock.calls.map(([userId]) => userId).sort()).toEqual(
      [amara.id, chidi.id].sort(),
    );
    updated.mockRestore();
    expect((await thread(chidi, id)).items[0]).toMatchObject({
      text: 'See you at 8',
      editedAt: expect.any(String) as string,
    });
    expect((await list(chidi)).items[0]?.lastMessage?.text).toBe('See you at 8');
    expect(await t.prisma.messageEdit.findMany({ select: { body: true } })).toEqual([
      { body: 'See you at 7' },
    ]);
    // Search finds the words it has now, not the earlier ones.
    const found = async (q: string) =>
      data<{ items: unknown[] }>(
        await call('GET', `/messages/search?q=${encodeURIComponent(q)}`, chidi.token),
      ).items.length;
    expect(await found('at 8')).toBe(1);
    expect(await found('at 7')).toBe(0);

    const theirs = await call('PATCH', path, chidi.token, { text: 'Mine now' });
    expect(theirs.statusCode).toBe(403);
    expect(errorOf(theirs).code).toBe('messages.not_editable');
    expect((await call('PATCH', path, amara.token, { text: '   ' })).statusCode).toBe(400);
    await t.prisma.message.update({
      where: { id: message.id },
      data: { createdAt: new Date(Date.now() - 16 * 60_000) },
    });
    const late = await call('PATCH', path, amara.token, { text: 'Too late' });
    expect(late.statusCode).toBe(403);
    expect(errorOf(late).code).toBe('messages.not_editable');
    // Only while they can still write to each other.
    const fresh = await send(amara, id, 'Another one');
    await t.prisma.userBlock.create({
      data: { blockerId: chidi.id, blockedId: amara.id, source: 'MESSAGES' },
    });
    const blocked = await call(
      'PATCH',
      `/messages/conversations/${id}/messages/${fresh.id}`,
      amara.token,
      { text: 'Changed' },
    );
    expect(errorOf(blocked).code).toBe('messages.not_allowed');
  });

  it('deletes for everyone within 24 hours, for both people, and leaves it out of search', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const message = await send(amara, id, 'Wrong chat, sorry');
    const path = `/messages/conversations/${id}/messages/${message.id}`;
    await call('PUT', `${path}/reaction`, chidi.token, { emoji: '😂' });

    const theirs = await call('DELETE', `${path}/everyone`, chidi.token);
    expect(theirs.statusCode).toBe(403);
    expect(errorOf(theirs).code).toBe('messages.not_editable');
    expect((await call('DELETE', `${path}/everyone`, amara.token)).statusCode).toBe(204);
    expect((await call('DELETE', `${path}/everyone`, amara.token)).statusCode).toBe(204);

    for (const person of [amara, chidi]) {
      expect((await thread(person, id)).items[0]).toMatchObject({
        id: message.id,
        text: null,
        isDeleted: true,
        isRemoved: false,
        editedAt: null,
        reactions: [],
      });
      expect((await list(person)).items[0]?.lastMessage).toMatchObject({
        text: null,
        isDeleted: true,
      });
    }
    // Kept for Moderation; nobody else sees the words.
    expect(await t.prisma.message.findUniqueOrThrow({ where: { id: message.id } })).toMatchObject({
      body: 'Wrong chat, sorry',
      deletedAt: expect.any(Date) as Date,
    });
    expect(await t.prisma.messageReaction.count()).toBe(0);
    expect(
      data<{ items: unknown[] }>(await call('GET', '/messages/search?q=wrong', chidi.token)).items,
    ).toEqual([]);
    expect((await call('PATCH', path, amara.token, { text: 'Back' })).statusCode).toBe(403);

    const old = await send(amara, id, 'From yesterday');
    await t.prisma.message.update({
      where: { id: old.id },
      data: { createdAt: new Date(Date.now() - DAY - 60_000) },
    });
    const late = await call(
      'DELETE',
      `/messages/conversations/${id}/messages/${old.id}/everyone`,
      amara.token,
    );
    expect(late.statusCode).toBe(403);
    expect(errorOf(late).code).toBe('messages.not_editable');
  });

  it('keeps one reaction per person, which either can change or take back', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const message = await send(amara, id, 'Passed my viva!');
    const path = `/messages/conversations/${id}/messages/${message.id}/reaction`;

    const reacted = await call('PUT', path, chidi.token, { emoji: '👍' });
    expect(reacted.statusCode).toBe(200);
    expect(data<Message>(reacted).reactions).toEqual([{ emoji: '👍', count: 1, isMine: true }]);
    await call('PUT', path, chidi.token, { emoji: '❤️' });
    await call('PUT', path, amara.token, { emoji: '❤️' });
    expect((await thread(amara, id)).items[0]?.reactions).toEqual([
      { emoji: '❤️', count: 2, isMine: true },
    ]);
    expect((await call('PUT', path, amara.token, { emoji: '🍕' })).statusCode).toBe(400);

    expect((await call('DELETE', path, amara.token)).statusCode).toBe(204);
    expect((await call('DELETE', path, amara.token)).statusCode).toBe(204);
    expect((await thread(amara, id)).items[0]?.reactions).toEqual([
      { emoji: '❤️', count: 1, isMine: false },
    ]);
    const stranger = await candidate('Ben', 'Turner');
    expect((await call('PUT', path, stranger.token, { emoji: '👍' })).statusCode).toBe(404);
    await t.prisma.userBlock.create({
      data: { blockerId: amara.id, blockedId: chidi.id, source: 'MESSAGES' },
    });
    const blocked = await call('PUT', path, chidi.token, { emoji: '😮' });
    expect(errorOf(blocked).code).toBe('messages.not_allowed');
  });

  it('replies to a message of the same conversation and shows what it quotes', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const ben = await candidate('Ben', 'Turner');
    await partners(amara, chidi);
    await partners(amara, ben);
    const id = await open(amara, chidi);
    const other = await open(amara, ben);
    const question = await send(chidi, id, 'Shall we do Physiology next?');
    const elsewhere = await send(ben, other, 'Hello');

    const replied = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Yes, Thursday?',
      replyToId: question.id,
    });
    expect(replied.statusCode).toBe(201);
    const reply = data<Message>(replied);
    expect(reply.replyTo).toEqual({
      id: question.id,
      fromMe: false,
      text: 'Shall we do Physiology next?',
      isRemoved: false,
      isDeleted: false,
    });
    expect((await thread(chidi, id)).items.at(-1)?.replyTo).toMatchObject({
      id: question.id,
      fromMe: true,
    });

    const wrong = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hm',
      replyToId: elsewhere.id,
    });
    expect(wrong.statusCode).toBe(400);
    expect(errorOf(wrong).details).toEqual([{ field: 'replyToId', issue: 'unavailable' }]);

    await call(
      'DELETE',
      `/messages/conversations/${id}/messages/${question.id}/everyone`,
      chidi.token,
    );
    expect((await thread(amara, id)).items.at(-1)?.replyTo).toEqual({
      id: question.id,
      fromMe: false,
      text: null,
      isRemoved: false,
      isDeleted: true,
    });
    const toDeleted = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hm',
      replyToId: question.id,
    });
    expect(errorOf(toDeleted).details).toEqual([{ field: 'replyToId', issue: 'unavailable' }]);
  });

  it('documents every endpoint under the Messages tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/messages/conversations': ['get', 'post'],
      '/api/v1/messages/unread': ['get'],
      '/api/v1/messages/conversations/{id}': ['get', 'patch'],
      '/api/v1/messages/conversations/{id}/messages': ['get', 'post'],
      '/api/v1/messages/conversations/{id}/read': ['post'],
      '/api/v1/messages/conversations/{id}/messages/{messageId}': ['patch', 'delete'],
      '/api/v1/messages/conversations/{id}/messages/{messageId}/everyone': ['delete'],
      '/api/v1/messages/conversations/{id}/messages/{messageId}/reaction': ['put', 'delete'],
      '/api/v1/messages/reports': ['post'],
      '/api/v1/messages/search': ['get'],
      '/api/v1/messages/presence': ['get', 'patch'],
      '/api/v1/messages/conversations/{id}/messages/{messageId}/restore': ['post'],
    };
    for (const [path, methods] of Object.entries(expected)) {
      const item = document.paths[path] as Record<string, { tags?: string[] }> | undefined;
      expect(item).toBeDefined();
      for (const method of methods) expect(item?.[method]?.tags).toEqual(['Messages']);
    }
  });
});
