import type { LightMyRequestResponse } from 'fastify';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { EventNotifications } from '../../src/modules/notifications/event-notifications.service';
import { createTestApp, resetState, WEBAPP_ORIGIN, type TestApp } from './support/test-app';
import { givePlus } from './support/billing-helpers';

// Notices about things people do, against the database: study group changes, @mentions,
// reactions, a partner waiting in the room and a partner request about to expire.

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const FRCA = 'gb-final-frca';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

jest.setTimeout(180_000);

let t: TestApp;
let candidateSessions: CandidateSessionService;
let events: EventNotifications;

interface Person {
  id: string;
  token: string;
}
interface Notice {
  type: string;
  title: string;
  body: string;
  href: string;
  isUnread: boolean;
}
interface Group {
  id: string;
  conversationId: string | null;
}
interface Message {
  id: string;
  mentions: { userId: string; name: string; isMe: boolean }[];
}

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
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body as Record<string, unknown> }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;
const inbox = async (person: Person) =>
  data<{ items: Notice[] }>(await call('GET', '/notifications', person.token)).items;

async function candidate(firstName: string, lastName: string, plan = 'FREE'): Promise<Person> {
  const user = await t.prisma.user.create({
    data: {
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.com`,
      firstName,
      lastName,
      emailVerifiedAt: new Date(),
    },
  });
  if (plan === 'PLUS') await givePlus(t.prisma, user.id);
  const token = (await candidateSessions.start(user, CONTEXT, { persistent: true })).view
    .accessToken;
  return { id: user.id, token };
}

async function groupWith(owner: Person, members: Person[]): Promise<Group> {
  const created = await call('POST', '/groups', owner.token, {
    name: 'Final FRCA, Sep 2027',
    visibility: 'open',
    examId: FRCA,
  });
  expect(created.statusCode).toBe(201);
  const group = data<Group>(created);
  for (const member of members) {
    expect((await call('POST', `/groups/${group.id}/join`, member.token)).statusCode).toBe(200);
  }
  return group;
}

async function send(from: Person, conversationId: string, body: object): Promise<Message> {
  const response = await call(
    'POST',
    `/messages/conversations/${conversationId}/messages`,
    from.token,
    body,
  );
  expect(response.statusCode).toBe(201);
  return data<Message>(response);
}

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
  events = t.app.get(EventNotifications);
}, 60_000);
afterAll(async () => {
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});

describe('Event notices: study groups', () => {
  it('tells leads about new members, grouped into one notice per group', async () => {
    const owner = await candidate('Chiamaka', 'Eze', 'PLUS');
    const chidi = await candidate('Chidi', 'Okafor');
    const amara = await candidate('Amara', 'Nwosu');
    await groupWith(owner, [chidi, amara]);

    const joined = (await inbox(owner)).filter((n) => n.type === 'group.member-joined');
    expect(joined).toHaveLength(1);
    expect(joined[0]).toMatchObject({
      title: 'New member in Final FRCA, Sep 2027',
      body: 'Amara Nwosu and 1 other joined Final FRCA, Sep 2027.',
    });
    expect((await inbox(chidi)).some((n) => n.type === 'group.member-joined')).toBe(false);
  });

  it('tells people about role changes, a new owner, removal and deletion', async () => {
    const owner = await candidate('Chiamaka', 'Eze', 'PLUS');
    const chidi = await candidate('Chidi', 'Okafor');
    const amara = await candidate('Amara', 'Nwosu');
    const tunde = await candidate('Tunde', 'Bakare');
    const group = await groupWith(owner, [chidi, amara, tunde]);

    await call('PATCH', `/groups/${group.id}/members/${chidi.id}`, owner.token, {
      role: 'moderator',
    });
    expect((await inbox(chidi))[0]).toMatchObject({
      type: 'group.made-moderator',
      body: 'You’re now a moderator of Final FRCA, Sep 2027. You can invite people and remove members.',
      href: `/groups/${group.id}`,
    });
    // The same role again changes nothing and says nothing.
    await call('PATCH', `/groups/${group.id}/members/${chidi.id}`, owner.token, {
      role: 'moderator',
    });
    expect((await inbox(chidi)).filter((n) => n.type === 'group.made-moderator')).toHaveLength(1);
    await call('PATCH', `/groups/${group.id}/members/${chidi.id}`, owner.token, {
      role: 'member',
    });
    expect((await inbox(chidi))[0]?.type).toBe('group.no-longer-moderator');

    expect(
      (await call('DELETE', `/groups/${group.id}/members/${tunde.id}`, owner.token)).statusCode,
    ).toBe(204);
    expect((await inbox(tunde))[0]).toMatchObject({
      type: 'group.removed',
      body: 'You were removed from Final FRCA, Sep 2027. You can still join other groups.',
      href: '/groups',
    });

    await call('POST', `/groups/${group.id}/transfer`, owner.token, { userId: amara.id });
    expect((await inbox(amara))[0]).toMatchObject({
      type: 'group.made-owner',
      title: 'You’re a study group admin now',
    });

    expect((await call('DELETE', `/groups/${group.id}`, amara.token)).statusCode).toBe(204);
    for (const person of [owner, chidi]) {
      expect((await inbox(person))[0]).toMatchObject({
        type: 'group.deleted',
        body: 'Final FRCA, Sep 2027 was deleted and its chat is closed.',
      });
    }
    // The person who deleted it is not told about their own action.
    expect((await inbox(amara)).some((n) => n.type === 'group.deleted')).toBe(false);
  });
});

describe('Event notices: mentions and reactions', () => {
  it('stores mentions, shows them on the message and tells muted members', async () => {
    const owner = await candidate('Chiamaka', 'Eze', 'PLUS');
    const chidi = await candidate('Chidi', 'Okafor');
    const amara = await candidate('Amara', 'Nwosu');
    const group = await groupWith(owner, [chidi, amara]);
    const conversationId = group.conversationId ?? '';
    await call('PATCH', `/messages/conversations/${conversationId}`, chidi.token, {
      isMuted: true,
    });

    const sent = await send(owner, conversationId, {
      text: '@Chidi Okafor can you bring the airway notes?',
      mentions: [chidi.id],
    });
    expect(sent.mentions).toEqual([{ userId: chidi.id, name: 'Chidi Okafor', isMe: false }]);

    const [mention] = await inbox(chidi);
    expect(mention).toMatchObject({
      type: 'group.mention',
      title: 'Chiamaka Eze mentioned you in Final FRCA, Sep 2027',
      href: `/messages/${conversationId}`,
    });
    const amaraNotices = await inbox(amara);
    expect(amaraNotices.map((n) => n.type)).toContain('group.message');
    expect(amaraNotices.map((n) => n.type)).not.toContain('group.mention');

    // A mention the text doesn't contain, or of someone outside the group, is dropped.
    const ignored = await send(owner, conversationId, {
      text: 'No names here',
      mentions: [amara.id],
    });
    expect(ignored.mentions).toEqual([]);

    const badId = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      owner.token,
      { text: 'Hi', mentions: ['not-a-uuid'] },
    );
    expect(badId.statusCode).toBe(400);
  });

  it('groups reactions per message, never for your own and clears on read', async () => {
    const owner = await candidate('Chiamaka', 'Eze', 'PLUS');
    const chidi = await candidate('Chidi', 'Okafor');
    const amara = await candidate('Amara', 'Nwosu');
    const group = await groupWith(owner, [chidi, amara]);
    const conversationId = group.conversationId ?? '';
    const message = await send(owner, conversationId, { text: 'Mock exam on Saturday.' });
    const path = `/messages/conversations/${conversationId}/messages/${message.id}/reaction`;

    await call('PUT', path, owner.token, { emoji: '👍' });
    expect((await inbox(owner)).some((n) => n.type === 'message.reaction')).toBe(false);
    await call('PUT', path, chidi.token, { emoji: '👍' });
    // One of the six reactions Messages offers.
    expect((await call('PUT', path, amara.token, { emoji: '❤️' })).statusCode).toBe(200);

    const reactions = (await inbox(owner)).filter((n) => n.type === 'message.reaction');
    expect(reactions).toHaveLength(1);
    expect(reactions[0]).toMatchObject({
      title: 'Amara Nwosu and 1 other reacted to your message',
      body: '❤️ Mock exam on Saturday.',
      isUnread: true,
    });

    await call('POST', `/messages/conversations/${conversationId}/read`, owner.token);
    const read = (await inbox(owner)).find((n) => n.type === 'message.reaction');
    expect(read?.isUnread).toBe(false);
  });
});

describe('Event notices: sessions and partner requests', () => {
  async function confirmedSession(organiser: Person, invitee: Person, startsAt: Date) {
    return t.prisma.studySession.create({
      data: {
        organiserId: organiser.id,
        title: 'Pharmacology practice',
        subject: 'Pharmacology',
        examId: FRCA,
        status: 'CONFIRMED',
        startsAt,
        endsAt: new Date(startsAt.getTime() + 60 * MINUTE),
        minutes: 60,
        participants: {
          create: [
            { userId: organiser.id, role: 'ORGANISER', response: 'ACCEPTED' },
            { userId: invitee.id, role: 'INVITEE', response: 'ACCEPTED' },
          ],
        },
      },
    });
  }

  it('records joining the room and tells a partner who isn’t there yet, once', async () => {
    const sarah = await candidate('Sarah', 'Kelly');
    const chidi = await candidate('Chidi', 'Okafor');
    const session = await confirmedSession(sarah, chidi, new Date(Date.now() - 3 * MINUTE));

    const joined = await call('POST', `/sessions/${session.id}/room/join`, sarah.token);
    expect(joined.statusCode).toBe(200);
    expect(data<{ isFirstJoin: boolean }>(joined).isFirstJoin).toBe(true);
    const again = await call('POST', `/sessions/${session.id}/room/join`, sarah.token);
    expect(data<{ isFirstJoin: boolean }>(again).isFirstJoin).toBe(false);

    expect(await events.partnerWaiting(session.id, sarah.id, new Date())).toBe(1);
    expect(await events.partnerWaiting(session.id, sarah.id, new Date())).toBe(0);
    expect((await inbox(chidi))[0]).toMatchObject({
      type: 'session.partner-waiting',
      title: 'Sarah Kelly is waiting for you',
      href: `/sessions/${session.id}`,
    });
    expect((await inbox(sarah)).some((n) => n.type === 'session.partner-waiting')).toBe(false);
  });

  it('refuses the room before it opens and to people not in the session', async () => {
    const sarah = await candidate('Sarah', 'Kelly');
    const chidi = await candidate('Chidi', 'Okafor');
    const outsider = await candidate('Tunde', 'Bakare');
    const later = await confirmedSession(sarah, chidi, new Date(Date.now() + 5 * HOUR));
    const early = await call('POST', `/sessions/${later.id}/room/join`, sarah.token);
    expect(early.statusCode).toBe(409);
    expect(early.json<{ error: { code: string } }>().error.code).toBe('sessions.room_closed');
    expect((await call('POST', `/sessions/${later.id}/room/join`, outsider.token)).statusCode).toBe(
      404,
    );
  });

  it('reminds the recipient a day before a partner request expires, once', async () => {
    const amara = await candidate('Amara', 'Nwosu');
    const chidi = await candidate('Chidi', 'Okafor');
    const now = new Date();
    await t.prisma.connectionRequest.create({
      data: {
        senderId: amara.id,
        recipientId: chidi.id,
        examId: FRCA,
        matchPercent: 80,
        createdAt: new Date(now.getTime() - 6 * 24 * HOUR),
        expiresAt: new Date(now.getTime() + 20 * HOUR),
      },
    });
    expect(await events.requestsExpiring(now)).toEqual({ reminded: 1 });
    expect(await events.requestsExpiring(now)).toEqual({ reminded: 0 });
    expect((await inbox(chidi))[0]).toMatchObject({
      type: 'partner.request-expiring',
      body: 'Amara Nwosu’s request expires tomorrow. Accept or decline it in Find partners.',
      href: '/partners?tab=requests',
    });
    expect(await inbox(amara)).toHaveLength(0);
  });
});
