import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { LightMyRequestResponse } from 'fastify';
import sharp from 'sharp';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { AccountErasureService } from '../../src/modules/users/account-erasure.service';
import { RealtimePublisher } from '../../src/websocket/realtime-publisher';
import {
  createTestApp,
  resetState,
  TEST_PRIVATE_URL,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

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
    attachment: { kind: string; name: string } | null;
    senderBlockedByYou: boolean;
  } | null;
  unreadCount: number;
  isMarkedUnread: boolean;
  isMuted: boolean;
  isArchived: boolean;
  isNewPartner: boolean;
  canMessage: boolean;
  cantMessageReason: string | null;
  request: { fromMe: boolean } | null;
  updatedAt: string;
}

interface ConversationList {
  items: Conversation[];
  unreadTotal: number;
  requestsCount: number;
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
  attachment: {
    kind: string;
    name: string;
    contentType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    url: string | null;
    downloadUrl: string | null;
    urlExpiresAt: string | null;
  } | null;
  replyTo: {
    id: string;
    fromMe: boolean;
    text: string | null;
    attachment: { kind: string; name: string } | null;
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

/** A multipart body with one file and optional text fields. */
function multipart(
  file: { data: Buffer; name: string; type: string } | null,
  fields: Record<string, string> = {},
): { payload: Buffer; contentType: string } {
  const boundary = `----studipod${Math.random().toString(16).slice(2)}`;
  const parts: Buffer[] = [];
  for (const [name, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`,
      ),
    );
  }
  if (file) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${file.name}"\r\nContent-Type: ${file.type}\r\n\r\n`,
      ),
      file.data,
      Buffer.from('\r\n'),
    );
  }
  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return {
    payload: Buffer.concat(parts),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function sendFile(
  from: Person,
  conversationId: string,
  file: { data: Buffer; name: string; type: string } | null,
  fields: Record<string, string> = {},
): Promise<LightMyRequestResponse> {
  const { payload, contentType } = multipart(file, fields);
  return t.app.inject({
    method: 'POST',
    url: `${API}/messages/conversations/${conversationId}/messages/file`,
    headers: {
      origin: WEBAPP_ORIGIN,
      authorization: `Bearer ${from.token}`,
      'content-type': contentType,
    },
    payload,
  });
}

const photo = (width = 64, height = 48) =>
  sharp({ create: { width, height, channels: 3, background: { r: 20, g: 120, b: 200 } } })
    .png()
    .toBuffer();
const PDF = Buffer.from('%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << >>\n%%EOF\n');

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
      lastMessage: {
        text: 'Are we still on for 7pm?',
        fromMe: false,
        status: null,
        senderBlockedByYou: false,
      },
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

  it('shows "Seen" only while both people have read receipts on', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    await send(amara, id, 'Pharmacology tonight?');
    await list(chidi);

    // Chidi turns read receipts off and reads it: Amara still sees Delivered.
    const off = await call('PATCH', '/messages/presence', chidi.token, { readReceipts: false });
    expect(data(off)).toMatchObject({ readReceipts: false, showOnline: true });
    await call('POST', `/messages/conversations/${id}/read`, chidi.token);
    expect((await thread(amara, id)).items[0]?.status).toBe('delivered');
    expect((await list(amara)).items[0]?.lastMessage?.status).toBe('delivered');

    // It works both ways: Chidi doesn't see "Seen" on their own messages either.
    await send(chidi, id, 'Yes, 7pm');
    await call('POST', `/messages/conversations/${id}/read`, amara.token);
    expect((await thread(chidi, id)).items.at(-1)?.status).toBe('delivered');

    // Back on: both see what was read.
    await call('PATCH', '/messages/presence', chidi.token, { readReceipts: true });
    expect((await thread(amara, id)).items[0]?.status).toBe('seen');
    expect((await thread(chidi, id)).items.at(-1)?.status).toBe('seen');
    const wrong = await call('PATCH', '/messages/presence', chidi.token, { readReceipts: 'no' });
    expect(wrong.statusCode).toBe(400);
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
    await t.prisma.user.update({ where: { id: bola.id }, data: { whoCanMessage: 'PARTNERS' } });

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
    // The StudiPod team is let know, with the conversation it happened in.
    expect(await t.prisma.moderationBlockSignal.findFirstOrThrow()).toMatchObject({
      blockerId: amara.id,
      blockedId: chidi.id,
      source: 'MESSAGES',
      context: 'conversation',
      conversationId: id,
      withReport: false,
    });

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
    // senderBlockedByYou is for study group chats only; one-to-one chats never set it.
    expect((await thread(amara, id)).items[0]).toMatchObject({ senderBlockedByYou: false });
    expect((await list(amara)).items[0]?.lastMessage?.senderBlockedByYou).toBe(false);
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
    // The block sent with the report joins its case: one alert, not two.
    expect(await t.prisma.moderationCase.count()).toBe(1);
    expect(await t.prisma.moderationBlockSignal.findFirstOrThrow()).toMatchObject({
      caseId: report.caseId,
      context: 'conversation',
      withReport: true,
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
      readReceipts: true,
      whoCanMessage: 'everyone',
    });

    // Daniel hides theirs: Daniel no longer sees Chiamaka's, and Chiamaka no longer sees Daniel's.
    const hidden = await call('PATCH', '/messages/presence', daniel.token, { showOnline: false });
    expect(data(hidden)).toEqual({
      showOnline: false,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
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
      // Only study group chats name the sender.
      sender: null,
      text: 'Shall we do Physiology next?',
      attachment: null,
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
      sender: null,
      text: null,
      attachment: null,
      isRemoved: false,
      isDeleted: true,
    });
    const toDeleted = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hm',
      replyToId: question.id,
    });
    expect(errorOf(toDeleted).details).toEqual([{ field: 'replyToId', issue: 'unavailable' }]);
  });

  it('lets anyone send one message request, which waits under Requests without ticks', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');

    const id = await open(amara, chidi);
    expect((await list(amara)).items[0]).toMatchObject({
      id,
      canMessage: true,
      request: { fromMe: true },
    });
    // Nothing reaches Chidi until the message is sent.
    expect((await list(chidi)).items).toHaveLength(0);
    expect((await call('GET', `/messages/conversations/${id}`, chidi.token)).statusCode).toBe(404);

    const noFile = await sendFile(amara, id, {
      data: await photo(),
      name: 'a.png',
      type: 'image/png',
    });
    expect(noFile.statusCode).toBe(403);
    expect(errorOf(noFile).code).toBe('messages.file_not_allowed');

    const first = await send(amara, id, 'Hi, I saw you are sitting PLAB 1 too');
    const again = await call('POST', `/messages/conversations/${id}/messages`, amara.token, {
      text: 'Hello?',
    });
    expect(again.statusCode).toBe(403);
    expect(errorOf(again).code).toBe('messages.not_allowed');
    expect((await list(amara)).items[0]).toMatchObject({
      canMessage: false,
      cantMessageReason: 'requestPending',
      request: { fromMe: true },
      // Strangers don't see each other's online status.
      partner: { presence: null },
    });

    const all = await list(chidi);
    expect(all.items).toHaveLength(0);
    expect(all).toMatchObject({ unreadTotal: 0, requestsCount: 1 });
    expect(await unread(chidi)).toBe(0);
    const requests = await list(chidi, 'requests');
    expect(requests.items[0]).toMatchObject({
      id,
      canMessage: false,
      cantMessageReason: 'requestPending',
      request: { fromMe: false },
      unreadCount: 1,
    });
    const reply = await call('POST', `/messages/conversations/${id}/messages`, chidi.token, {
      text: 'Hey',
    });
    expect(reply.statusCode).toBe(403);

    // Reading a request sends no receipt.
    expect((await thread(chidi, id)).items.map((m) => m.text)).toEqual([first.text]);
    expect((await call('POST', `/messages/conversations/${id}/read`, chidi.token)).statusCode).toBe(
      204,
    );
    expect((await thread(amara, id)).items[0]?.status).toBe('sent');
    expect((await list(chidi, 'requests')).items[0]?.unreadCount).toBe(0);

    const accepted = await call('POST', `/messages/conversations/${id}/accept`, chidi.token);
    expect(accepted.statusCode).toBe(200);
    expect(data<Conversation>(accepted)).toMatchObject({ canMessage: true, request: null });
    expect((await list(chidi, 'requests')).requestsCount).toBe(0);
    expect((await list(chidi)).items.map((c) => c.id)).toEqual([id]);
    expect(
      (await call('POST', `/messages/conversations/${id}/accept`, chidi.token)).statusCode,
    ).toBe(409);
    await send(chidi, id, 'Hey! Yes, September');
    await send(amara, id, 'Great');
    const both = (await list(amara)).items[0];
    expect(both).toMatchObject({ canMessage: true, request: null });
    expect(both?.partner).toHaveProperty('presence', expect.objectContaining({ isOnline: false }));
  });

  it('deletes a request without telling the sender, and blocks if asked', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const id = await open(amara, chidi);
    await send(amara, id, 'Hi');

    const notMine = await call('POST', `/messages/conversations/${id}/decline`, amara.token, {});
    expect(notMine.statusCode).toBe(409);
    expect(errorOf(notMine).code).toBe('messages.no_request');
    expect(
      (await call('POST', `/messages/conversations/${id}/decline`, chidi.token, {})).statusCode,
    ).toBe(204);
    // Read, so no "unread message" email follows.
    const member = await t.prisma.conversationMember.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: chidi.id } },
    });
    expect(member?.lastReadAt).not.toBeNull();
    expect((await list(chidi, 'requests')).items).toHaveLength(0);
    expect((await call('GET', `/messages/conversations/${id}`, chidi.token)).statusCode).toBe(404);
    expect(
      (await call('GET', '/messages/search?q=Hi', chidi.token)).json<{ data: { items: [] } }>().data
        .items,
    ).toHaveLength(0);
    // Amara still sees it waiting.
    expect((await list(amara)).items[0]).toMatchObject({
      id,
      cantMessageReason: 'requestPending',
      request: { fromMe: true },
    });
    expect(await open(amara, chidi)).toBe(id);

    // Writing to Amara later accepts her request after all.
    expect(await open(chidi, amara)).toBe(id);
    expect((await list(amara)).items[0]).toMatchObject({ canMessage: true, request: null });
    await send(chidi, id, 'Sorry, missed this');

    const bola = await candidate('Bola', 'Ade');
    const second = await open(bola, chidi);
    await send(bola, second, 'Hello');
    expect(
      (
        await call('POST', `/messages/conversations/${second}/decline`, chidi.token, {
          alsoBlock: true,
        })
      ).statusCode,
    ).toBe(204);
    const block = await t.prisma.userBlock.findFirst({
      where: { blockerId: chidi.id, blockedId: bola.id },
    });
    expect(block).not.toBeNull();
    expect(
      await t.prisma.moderationBlockSignal.findFirstOrThrow({
        where: { blockerId: chidi.id, blockedId: bola.id },
      }),
    ).toMatchObject({ source: 'MESSAGES', context: 'messageRequest', conversationId: second });
    expect((await list(bola)).items[0]).toMatchObject({ cantMessageReason: 'unavailable' });
  });

  it('accepts at once when both opened a conversation, and refuses a late delete', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    const draft = await open(amara, chidi);
    // Chidi writes first to the person whose unsent draft waits: both want to talk.
    expect(await open(chidi, amara)).toBe(draft);
    expect((await list(amara)).items[0]).toMatchObject({ canMessage: true, request: null });
    await send(chidi, draft, 'Hi Amara');
    await send(amara, draft, 'Hi Chidi');

    const bola = await candidate('Bola', 'Ade');
    const id = await open(bola, chidi);
    await send(bola, id, 'Hello');
    expect(
      (await call('POST', `/messages/conversations/${id}/accept`, chidi.token)).statusCode,
    ).toBe(200);
    const late = await call('POST', `/messages/conversations/${id}/decline`, chidi.token, {
      alsoBlock: true,
    });
    expect(late.statusCode).toBe(409);
    expect(await t.prisma.userBlock.count()).toBe(0);
    expect(await t.prisma.moderationBlockSignal.count()).toBe(0);
  });

  it('keeps "Who can message you" and limits requests to 10 a day', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');

    expect(data(await call('GET', '/messages/presence', chidi.token))).toEqual({
      showOnline: true,
      readReceipts: true,
      whoCanMessage: 'everyone',
    });
    const empty = await call('PATCH', '/messages/presence', chidi.token, {});
    expect(empty.statusCode).toBe(400);
    const wrong = await call('PATCH', '/messages/presence', chidi.token, { whoCanMessage: 'all' });
    expect(wrong.statusCode).toBe(400);
    for (const policy of ['partners', 'partnersGroups']) {
      const saved = await call('PATCH', '/messages/presence', chidi.token, {
        whoCanMessage: policy,
      });
      expect(data(saved)).toEqual({ showOnline: true, readReceipts: true, whoCanMessage: policy });
      // No study groups yet: "partners and groups" admits partners only.
      const refused = await call('POST', '/messages/conversations', amara.token, {
        partnerId: chidi.id,
      });
      expect(refused.statusCode).toBe(403);
      expect(errorOf(refused).code).toBe('messages.not_allowed');
    }
    await partners(amara, chidi);
    await open(amara, chidi);

    const people = await Promise.all(
      Array.from({ length: 11 }, (_, i) => candidate(`Person${i}`, 'Test')),
    );
    for (const person of people.slice(0, 10)) await send(amara, await open(amara, person), 'Hi');
    const limited = await call('POST', '/messages/conversations', amara.token, {
      partnerId: people[10]?.id,
    });
    expect(limited.statusCode).toBe(429);
    expect(errorOf(limited)).toMatchObject({
      code: 'messages.request_limited',
      meta: { limit: 10 },
    });
    expect(errorOf(limited).meta?.retryAt).toEqual(expect.any(String));
  });

  it('sends a photo or PDF privately, with signed links, and checks the file', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    const question = await send(chidi, id, 'Send me the notes?');

    const sentPhoto = await sendFile(
      amara,
      id,
      { data: await photo(64, 48), name: '../IMG_0042.png', type: 'image/png' },
      { text: 'The ECG', replyToId: question.id },
    );
    expect(sentPhoto.statusCode).toBe(201);
    const image = data<Message>(sentPhoto);
    expect(image).toMatchObject({
      text: 'The ECG',
      attachment: {
        kind: 'image',
        name: 'IMG_0042.png',
        contentType: 'image/png',
        width: 64,
        height: 48,
      },
      replyTo: { id: question.id },
    });
    expect(image.attachment?.url).toMatch(new RegExp(`^${TEST_PRIVATE_URL}/messages/${id}/`));
    expect(image.attachment?.downloadUrl).toMatch(/[?&]download=1$/);
    expect(image.attachment?.urlExpiresAt).toEqual(expect.any(String));
    expect(t.storage.privateObjects.size).toBe(1);

    const sentPdf = await sendFile(amara, id, {
      data: PDF,
      name: 'Pharmacology notes',
      type: 'application/pdf',
    });
    expect(sentPdf.statusCode).toBe(201);
    const pdf = data<Message>(sentPdf);
    expect(pdf).toMatchObject({
      text: '',
      attachment: { kind: 'pdf', name: 'Pharmacology notes.pdf', width: null, height: null },
    });
    expect((await list(chidi)).items[0]?.lastMessage).toMatchObject({
      text: '',
      attachment: { kind: 'pdf', name: 'Pharmacology notes.pdf' },
    });
    const seen = (await thread(chidi, id)).items;
    expect(seen.map((m) => m.attachment?.kind ?? null)).toEqual([null, 'image', 'pdf']);
    const found = data<{ items: { message: Message }[] }>(
      await call('GET', '/messages/search?q=pharmacology', chidi.token),
    );
    expect(found.items.map((m) => m.message.id)).toEqual([pdf.id]);

    // A caption can be edited; a file without one can't.
    const captionless = await call(
      'PATCH',
      `/messages/conversations/${id}/messages/${pdf.id}`,
      amara.token,
      { text: 'Notes' },
    );
    expect(captionless.statusCode).toBe(403);
    expect(errorOf(captionless).code).toBe('messages.not_editable');

    const fake = await sendFile(amara, id, {
      data: Buffer.from('MZ not a photo'),
      name: 'x.png',
      type: 'image/png',
    });
    expect(fake.statusCode).toBe(415);
    expect(errorOf(fake).code).toBe('messages.file_unsupported');
    const huge = await sendFile(amara, id, {
      data: Buffer.alloc(50 * 1024 * 1024 + 1, 1),
      name: 'big.pdf',
      type: 'application/pdf',
    });
    expect(huge.statusCode).toBe(413);
    expect(errorOf(huge).code).toBe('messages.file_too_large');
    const missing = await sendFile(amara, id, null, { text: 'Where is it?' });
    expect(missing.statusCode).toBe(400);
    expect(t.storage.privateObjects.size).toBe(2);

    // Deleted for everyone: hidden from both, kept for Moderation.
    expect(
      (
        await call(
          'DELETE',
          `/messages/conversations/${id}/messages/${image.id}/everyone`,
          amara.token,
        )
      ).statusCode,
    ).toBe(204);
    const after = (await thread(chidi, id)).items.find((m) => m.id === image.id);
    expect(after).toMatchObject({ isDeleted: true, attachment: null });
    expect(t.storage.privateObjects.size).toBe(2);

    t.storage.privateConfigured = false;
    const off = await sendFile(amara, id, { data: PDF, name: 'a.pdf', type: 'application/pdf' });
    expect(off.statusCode).toBe(503);
    expect(errorOf(off).code).toBe('messages.files_unavailable');
  });

  it('erases the files of an erased account’s conversations', async () => {
    const amara = await candidate('Amara', 'Okafor');
    const chidi = await candidate('Chidi', 'Obi');
    await partners(amara, chidi);
    const id = await open(amara, chidi);
    expect(
      (await sendFile(chidi, id, { data: PDF, name: 'n.pdf', type: 'application/pdf' })).statusCode,
    ).toBe(201);
    expect(t.storage.privateObjects.size).toBe(1);

    const now = new Date();
    await t.prisma.user.update({ where: { id: amara.id }, data: { status: 'DEACTIVATED' } });
    await t.prisma.userDeactivationRequest.create({
      data: {
        userId: amara.id,
        reason: 'other',
        status: 'APPROVED',
        requestedAt: new Date(now.getTime() - 31 * DAY),
        dueAt: now,
        eraseAt: new Date(now.getTime() - 1000),
      },
    });
    expect(await t.app.get(AccountErasureService).eraseDueAccounts(now)).toBe(1);
    expect(t.storage.privateObjects.size).toBe(0);
    expect(await t.prisma.messageAttachment.count()).toBe(0);
  });

  it('sends a Feed post to a chat, shown only while it is shared with the reader', async () => {
    const amara = await candidate('Amara', 'Sharer');
    const ben = await candidate('Ben', 'Reader');
    const cleo = await candidate('Cleo', 'Stranger');
    await partners(amara, ben);
    const conversationId = await open(amara, ben);
    const post = await t.prisma.feedPost.create({
      data: {
        kind: 'POST',
        authorId: amara.id,
        text: 'Three tips for the viva',
        audience: 'EVERYONE',
        publishedAt: new Date(),
        photos: {
          create: {
            position: 1,
            fileKey: `feed/${amara.id}/tips.webp`,
            fileName: 'tips.webp',
            sizeBytes: 1000,
            contentType: 'image/webp',
          },
        },
      },
    });
    // Cleo's post is for her study partners only: Amara can't open it, so can't send it.
    const hidden = await t.prisma.feedPost.create({
      data: {
        kind: 'POST',
        authorId: cleo.id,
        text: 'Partners only',
        audience: 'PARTNERS',
        publishedAt: new Date(),
      },
    });
    const path = `/messages/conversations/${conversationId}/messages`;

    const refused = await call('POST', path, amara.token, { text: '', sharedPostId: hidden.id });
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused).details).toEqual([{ field: 'sharedPostId', issue: 'unavailable' }]);
    // An empty message is still refused without a post.
    expect((await call('POST', path, amara.token, { text: '' })).statusCode).toBe(400);

    const sent = await call('POST', path, amara.token, { text: '', sharedPostId: post.id });
    expect(sent.statusCode).toBe(201);
    const message = data<Message & { sharedPost: Record<string, unknown> | null }>(sent);
    expect(message.text).toBe('');
    expect(message.sharedPost).toMatchObject({
      id: post.id,
      isAvailable: true,
      kind: 'post',
      author: { id: amara.id, fullName: 'Amara Sharer', initials: 'AS' },
      text: 'Three tips for the viva',
      isVideo: false,
      mediaCount: 1,
    });
    expect(String(message.sharedPost?.imageUrl)).toContain(
      `${TEST_PRIVATE_URL}/feed/${amara.id}/tips.webp`,
    );

    const withNote = await call('POST', path, amara.token, {
      text: 'Look at the second tip',
      sharedPostId: post.id,
    });
    expect(withNote.statusCode).toBe(201);

    type SharedMessage = Message & { sharedPost: { isAvailable: boolean; kind: string | null } };
    const seenByBen = async () =>
      data<{ items: SharedMessage[] }>(await call('GET', path, ben.token)).items;
    expect((await seenByBen()).map((item) => item.sharedPost?.isAvailable)).toEqual([true, true]);
    const benList = await list(ben);
    expect(benList.items[0]?.lastMessage).toEqual(
      expect.objectContaining({ text: 'Look at the second tip', isSharedPost: true }),
    );

    // Removed by StudiPod, then deleted: the messages stay and say it isn't available.
    await t.prisma.feedPost.update({ where: { id: post.id }, data: { status: 'REMOVED' } });
    expect((await seenByBen()).map((item) => item.sharedPost)).toEqual([
      expect.objectContaining({ id: post.id, isAvailable: false, kind: null, author: null }),
      expect.objectContaining({ id: post.id, isAvailable: false }),
    ]);
    await t.prisma.feedPost.delete({ where: { id: post.id } });
    expect((await seenByBen()).every((item) => item.sharedPost?.isAvailable === false)).toBe(true);
  });

  it('sends a profile to a chat as a card, shown only while the reader may see them', async () => {
    const amara = await candidate('Amara', 'Sharer');
    const ben = await candidate('Ben', 'Reader');
    const cleo = await candidate('Cleo', 'Shared');
    const dara = await candidate('Dara', 'Blocker');
    await partners(amara, ben);
    const conversationId = await open(amara, ben);
    const examId = 'gb-shared-profile-exam';
    await t.prisma.catalogueExam.upsert({
      where: { id: examId },
      create: { id: examId, name: 'Shared Profile Exam', countryCode: 'GB' },
      update: {},
    });
    await t.prisma.candidateOnboarding.create({
      data: {
        userId: cleo.id,
        answers: { exam: { exams: [{ examId, month: null }] } },
        completedSteps: ['exam'],
        answeredSteps: ['exam'],
      },
    });
    // Dara blocked Amara: Amara can't send Dara's profile.
    await t.prisma.userBlock.create({
      data: { blockerId: dara.id, blockedId: amara.id, source: 'MESSAGES' },
    });
    const path = `/messages/conversations/${conversationId}/messages`;

    const blocked = await call('POST', path, amara.token, { text: '', sharedProfileId: dara.id });
    expect(blocked.statusCode).toBe(400);
    expect(errorOf(blocked).details).toEqual([{ field: 'sharedProfileId', issue: 'unavailable' }]);
    const unknown = await call('POST', path, amara.token, {
      text: '',
      sharedProfileId: '00000000-0000-7000-8000-000000000000',
    });
    expect(unknown.statusCode).toBe(400);
    expect(errorOf(unknown).details).toEqual([{ field: 'sharedProfileId', issue: 'unavailable' }]);
    const notAnId = await call('POST', path, amara.token, { text: '', sharedProfileId: 'cleo' });
    expect(notAnId.statusCode).toBe(400);
    const post = await t.prisma.feedPost.create({
      data: { kind: 'POST', authorId: amara.id, text: 'Tips', publishedAt: new Date() },
    });
    const both = await call('POST', path, amara.token, {
      text: '',
      sharedPostId: post.id,
      sharedProfileId: cleo.id,
    });
    expect(both.statusCode).toBe(400);
    expect(errorOf(both).details).toEqual([{ field: 'sharedProfileId', issue: 'conflict' }]);

    const sent = await call('POST', path, amara.token, { text: '', sharedProfileId: cleo.id });
    expect(sent.statusCode).toBe(201);
    const message = data<Message & { sharedProfile: Record<string, unknown> | null }>(sent);
    expect(message.text).toBe('');
    expect(message.sharedProfile).toEqual({
      id: cleo.id,
      isAvailable: true,
      fullName: 'Cleo Shared',
      initials: 'CS',
      avatarUrl: null,
      exam: 'Shared Profile Exam',
      isPartner: false,
      isMe: false,
    });

    const own = await call('POST', path, amara.token, {
      text: 'Add me for the viva',
      sharedProfileId: amara.id,
    });
    expect(own.statusCode).toBe(201);
    expect(data<{ sharedProfile: Record<string, unknown> }>(own).sharedProfile).toMatchObject({
      id: amara.id,
      isAvailable: true,
      isMe: true,
    });

    type SharedMessage = Message & {
      sharedProfile: { id: string; isAvailable: boolean; isPartner: boolean; isMe: boolean };
    };
    const seenBy = async (person: Person) =>
      data<{ items: SharedMessage[] }>(await call('GET', path, person.token)).items;
    // Ben sees Amara's own profile as a partner's, not as his own.
    expect((await seenBy(ben)).map((item) => item.sharedProfile)).toEqual([
      expect.objectContaining({ id: cleo.id, isAvailable: true, isPartner: false, isMe: false }),
      expect.objectContaining({ id: amara.id, isAvailable: true, isPartner: true, isMe: false }),
    ]);
    const benList = await list(ben);
    expect(benList.items[0]?.lastMessage).toEqual(
      expect.objectContaining({
        text: 'Add me for the viva',
        isSharedPost: false,
        isSharedProfile: true,
      }),
    );

    // Ben blocks Cleo: her card is unavailable to him, and still shows to Amara.
    await t.prisma.userBlock.create({
      data: { blockerId: ben.id, blockedId: cleo.id, source: 'MESSAGES' },
    });
    expect((await seenBy(ben))[0]?.sharedProfile).toEqual({
      id: cleo.id,
      isAvailable: false,
      fullName: null,
      initials: null,
      avatarUrl: null,
      exam: '',
      isPartner: false,
      isMe: false,
    });
    expect((await seenBy(amara))[0]?.sharedProfile).toMatchObject({ isAvailable: true });

    // A closed account is unavailable to everyone.
    await t.prisma.user.update({ where: { id: cleo.id }, data: { status: 'DEACTIVATED' } });
    expect((await seenBy(amara))[0]?.sharedProfile).toMatchObject({ isAvailable: false });
  });

  it('documents every endpoint under the Messages tag', () => {
    const document = SwaggerModule.createDocument(t.app, new DocumentBuilder().build());
    const expected: Record<string, string[]> = {
      '/api/v1/messages/conversations': ['get', 'post'],
      '/api/v1/messages/unread': ['get'],
      '/api/v1/messages/conversations/{id}': ['get', 'patch'],
      '/api/v1/messages/conversations/{id}/messages': ['get', 'post'],
      '/api/v1/messages/conversations/{id}/messages/file': ['post'],
      '/api/v1/messages/conversations/{id}/accept': ['post'],
      '/api/v1/messages/conversations/{id}/decline': ['post'],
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
