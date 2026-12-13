import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { LightMyRequestResponse } from 'fastify';
import { io, type Socket } from 'socket.io-client';
import { appConfig } from '../../src/config/app.config';
import { redisConfig } from '../../src/config/redis.config';
import { CandidateSessionService } from '../../src/gateway/candidate-auth/candidate-session.service';
import { AdminSessionService } from '../../src/modules/authentication/admin/admin-session.service';
import { MessagePresenceService } from '../../src/modules/messaging/message-presence.service';
import { NotificationEvents } from '../../src/modules/notifications/notification-events.service';
import { RealtimeGatewayServer } from '../../src/websocket/gateways/realtime-gateway.server';
import { ChatPresence } from '../../src/websocket/presence';
import {
  createTestApp,
  DASHBOARD_ORIGIN,
  resetState,
  seedAdministrator,
  WEBAPP_ORIGIN,
  type TestApp,
} from './support/test-app';

const API = '/api/v1';
const CONTEXT = { ipAddress: '203.0.113.7', userAgent: 'e2e', requestId: 'e2e', location: null };
const ADMIN = 'grace.hopper@studipod.com';
const PASSWORD = 'violet-harbour-lantern-92';
const EVENT_TIMEOUT_MS = 10_000;

jest.setTimeout(120_000);

let t: TestApp;
let gateway: RealtimeGatewayServer;
let url: string;
let candidateSessions: CandidateSessionService;
const sockets: Socket[] = [];

interface Person {
  id: string;
  token: string;
}

function call(
  method: 'GET' | 'POST',
  path: string,
  token?: string,
  body?: Record<string, unknown>,
  origin = WEBAPP_ORIGIN,
): Promise<LightMyRequestResponse> {
  return t.app.inject({
    method,
    url: `${API}${path}`,
    headers: {
      origin,
      'x-request-id': `e2e-${Math.random().toString(36).slice(2, 10)}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { payload: body }),
  });
}
const data = <T>(response: LightMyRequestResponse): T => response.json<{ data: T }>().data;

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

function connect(namespace: string, token?: string): Socket {
  const socket = io(`${url}${namespace}`, {
    auth: token ? { token } : {},
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  sockets.push(socket);
  return socket;
}

function connected(socket: Socket): Promise<void> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', (error) => reject(error));
  });
}

function refused(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    socket.once('connect', () => reject(new Error('connected')));
    socket.once('connect_error', (error) => resolve(error.message));
  });
}

/** Resolves true if `event` arrives within `ms`, false otherwise. */
function arrives(socket: Socket, event: string, ms = 1_500): Promise<boolean> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      socket.off(event, onEvent);
      resolve(false);
    }, ms);
    const onEvent = () => {
      clearTimeout(timer);
      resolve(true);
    };
    socket.once(event, onEvent);
  });
}

/** Two partners with a conversation; returns its id. */
async function partners(first: Person, second: Person): Promise<string> {
  const [userAId, userBId] = first.id < second.id ? [first.id, second.id] : [second.id, first.id];
  await t.prisma.partnership.create({ data: { userAId, userBId } });
  const opened = await call('POST', '/messages/conversations', first.token, {
    partnerId: second.id,
  });
  return data<{ id: string }>(opened).id;
}

function next<T>(socket: Socket, event: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`No ${event} event`)), EVENT_TIMEOUT_MS);
    socket.once(event, (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function adminToken(): Promise<string> {
  await seedAdministrator(t, { email: ADMIN, password: PASSWORD });
  const challenge = await call(
    'POST',
    '/admin/auth/sign-in',
    undefined,
    { email: ADMIN, password: PASSWORD },
    DASHBOARD_ORIGIN,
  );
  const verified = await call(
    'POST',
    '/admin/auth/sign-in/verify',
    undefined,
    {
      challengeId: data<{ challengeId: string }>(challenge).challengeId,
      code: t.email.lastCodeFor(ADMIN),
    },
    DASHBOARD_ORIGIN,
  );
  return data<{ accessToken: string }>(verified).accessToken;
}

beforeAll(async () => {
  t = await createTestApp();
  candidateSessions = t.app.get(CandidateSessionService);
  gateway = new RealtimeGatewayServer(
    candidateSessions,
    t.app.get(AdminSessionService),
    t.app.get(JwtService, { strict: false }),
    t.app.get(ChatPresence, { strict: false }),
    t.app.get(MessagePresenceService, { strict: false }),
    t.app.get<ConfigType<typeof appConfig>>(appConfig.KEY),
    t.app.get<ConfigType<typeof redisConfig>>(redisConfig.KEY),
  );
  const port = await gateway.listen(0, '127.0.0.1');
  url = `http://127.0.0.1:${port}`;
}, 60_000);
afterAll(async () => {
  await gateway.close();
  await t.app.close();
});
beforeEach(async () => {
  await resetState(t);
});
afterEach(() => {
  for (const socket of sockets.splice(0)) socket.disconnect();
});

describe('Realtime gateway', () => {
  it('answers its health check', async () => {
    const response = await fetch(`${url}/health`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('refuses connections without a valid token', async () => {
    expect(await refused(connect('/chat'))).toBe('unauthorized');
    expect(await refused(connect('/notifications', 'not-a-token'))).toBe('unauthorized');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    // A candidate token doesn't open the admin namespace.
    expect(await refused(connect('/admin', chiamaka.token))).toBe('unauthorized');
  });

  it('tells the recipient about a new message, marks it delivered, and counts the bell', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const [userAId, userBId] =
      daniel.id < chiamaka.id ? [daniel.id, chiamaka.id] : [chiamaka.id, daniel.id];
    await t.prisma.partnership.create({ data: { userAId, userBId } });
    const opened = await call('POST', '/messages/conversations', daniel.token, {
      partnerId: chiamaka.id,
    });
    const conversationId = data<{ id: string }>(opened).id;

    const chat = connect('/chat', chiamaka.token);
    const bell = connect('/notifications', chiamaka.token);
    const senderChat = connect('/chat', daniel.token);
    await Promise.all([connected(chat), connected(bell), connected(senderChat)]);

    const created = next<{ conversationId: string; messageId: string }>(chat, 'message:created');
    const notified = next<{ id: string; unreadCount: number }>(bell, 'notification:created');
    const delivered = next<{ conversationId: string; messageId: string }>(
      senderChat,
      'message:updated',
    );
    const sent = await call(
      'POST',
      `/messages/conversations/${conversationId}/messages`,
      daniel.token,
      { text: 'Shall we go through receptor theory tonight?' },
    );
    expect(sent.statusCode).toBe(201);
    const messageId = data<{ id: string; status: string }>(sent).id;

    expect(await created).toEqual({ conversationId, messageId });
    const notice = await notified;
    expect(notice.unreadCount).toBe(1);
    expect(await delivered).toEqual({ conversationId, messageId });
    const stored = await t.prisma.message.findUniqueOrThrow({ where: { id: messageId } });
    expect(stored.deliveredAt).not.toBeNull();

    // Reading on one device clears the bell on the others.
    const read = next<{ unreadCount: number }>(bell, 'notification:read');
    await call('POST', '/notifications/read', chiamaka.token, {});
    expect(await read).toEqual({ unreadCount: 0 });
  });

  it('puts moderators in the moderation room', async () => {
    const token = await adminToken();
    const admin = connect('/admin', token);
    await connected(admin);
    const summary = next<{ open: number }>(admin, 'moderation:summary');
    await t.app.get(NotificationEvents, { strict: false }).moderationChanged();
    expect(await summary).toEqual({ open: 0 });
  });

  it('puts admins with groups.view in the groups room', async () => {
    const token = await adminToken();
    const admin = connect('/admin', token);
    await connected(admin);
    const summary = next<{ openReports: number }>(admin, 'groups:summary');
    await t.app.get(NotificationEvents, { strict: false }).groupReportsChanged();
    expect(await summary).toEqual({ openReports: 0 });
  });

  it('passes typing to the other person only, at most every two seconds', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    const tunde = await candidate('Tunde', 'Bakare');
    const conversationId = await partners(daniel, chiamaka);
    const sender = connect('/chat', daniel.token);
    const receiver = connect('/chat', chiamaka.token);
    const outsider = connect('/chat', tunde.token);
    await Promise.all([connected(sender), connected(receiver), connected(outsider)]);

    const typing = next<{ conversationId: string }>(receiver, 'typing');
    const leaked = arrives(outsider, 'typing');
    sender.emit('typing', { conversationId });
    expect(await typing).toEqual({ conversationId });
    expect(await leaked).toBe(false);

    // Straight away again: dropped.
    const again = arrives(receiver, 'typing', 1_000);
    sender.emit('typing', { conversationId });
    expect(await again).toBe(false);

    // Someone outside the conversation can't type into it.
    const intruded = arrives(receiver, 'typing');
    outsider.emit('typing', { conversationId });
    expect(await intruded).toBe(false);
  });

  it('tells the people you talk to when you come online, and shows it in the list', async () => {
    const daniel = await candidate('Daniel', 'Ubani');
    const chiamaka = await candidate('Chiamaka', 'Eze');
    await partners(daniel, chiamaka);
    const watcher = connect('/chat', chiamaka.token);
    await connected(watcher);

    const cameOnline = next<{ userId: string }>(watcher, 'presence:updated');
    const daniels = connect('/chat', daniel.token);
    await connected(daniels);
    expect(await cameOnline).toEqual({ userId: daniel.id });

    type List = { items: { partner: { presence: { isOnline: boolean } | null } }[] };
    const online = data<List>(await call('GET', '/messages/conversations', chiamaka.token));
    expect(online.items[0]?.partner.presence?.isOnline).toBe(true);

    const wentOffline = next<{ userId: string }>(watcher, 'presence:updated');
    daniels.disconnect();
    expect(await wentOffline).toEqual({ userId: daniel.id });
    const offline = data<{
      items: { partner: { presence: { isOnline: boolean; lastSeenAt: string | null } | null } }[];
    }>(await call('GET', '/messages/conversations', chiamaka.token));
    expect(offline.items[0]?.partner.presence?.isOnline).toBe(false);
    expect(typeof offline.items[0]?.partner.presence?.lastSeenAt).toBe('string');
  });
});
