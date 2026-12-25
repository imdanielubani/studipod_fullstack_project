import { createServer, type Server as HttpServer } from 'node:http';
import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Server, type Namespace, type Socket } from 'socket.io';
import { appConfig } from '../../config/app.config';
import { redisConfig } from '../../config/redis.config';
import { CandidateSessionService } from '../../gateway/candidate-auth/candidate-session.service';
import { AdminSessionService } from '../../modules/authentication/admin/admin-session.service';
import { MessagePresenceService } from '../../modules/messaging/message-presence.service';
import { createAdapterClients, type AdapterClients } from '../adapters/redis-adapter';
import {
  CLIENT_TYPING_EVENT,
  NAMESPACES,
  ONLINE_HEARTBEAT_MS,
  ROOMS,
  TYPING_MIN_INTERVAL_MS,
} from '../events/realtime-events';
import { ChatPresence } from '../presence';
import { tokenOf, unauthorized, watchExpiry, type SocketIdentity } from './socket-auth';

const HEALTH_PATH = '/health';
const PING_INTERVAL_MS = 25_000;
const PING_TIMEOUT_MS = 20_000;
const MAX_MESSAGE_BYTES = 16_384;

const MODERATION_PERMISSIONS = ['moderation.manage', 'moderation.messages'];
const NOTIFICATION_PERMISSION = 'notifications.view';
const GROUPS_PERMISSION = 'groups.view';
const SUPPORT_PERMISSION = 'tickets.view';
const FEED_PERMISSION = 'feed.view';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long a socket remembers who hears its typing in a conversation. */
const TYPING_RECIPIENT_TTL_MS = 60_000;

/** Per socket: the last typing relay and the checked recipient, per conversation. */
interface TypingState {
  readonly lastSentAt: Map<string, number>;
  readonly recipients: Map<string, { readonly id: string | null; readonly at: number }>;
}

/**
 * The Socket.IO gateway process: /chat and /notifications for candidates, /admin for the
 * dashboard. The API and the worker emit through the Valkey adapter, so any number of
 * gateways can run. Clients only listen, except "typing" on /chat, which goes to the other
 * person in that conversation. Opening the first /chat socket or closing the last one
 * tells the people this candidate talks to that their online status changed. Every connection proves itself with the same access
 * token as REST and is dropped a minute after that token expires.
 */
@Injectable()
export class RealtimeGatewayServer implements OnApplicationShutdown {
  private readonly logger = new Logger('RealtimeGateway');
  private http: HttpServer | null = null;
  private io: Server | null = null;
  private clients: AdapterClients | null = null;
  private heartbeat: NodeJS.Timeout | null = null;

  constructor(
    private readonly candidates: CandidateSessionService,
    private readonly admins: AdminSessionService,
    private readonly jwt: JwtService,
    private readonly presence: ChatPresence,
    private readonly messaging: MessagePresenceService,
    @Inject(appConfig.KEY) private readonly app: ConfigType<typeof appConfig>,
    @Inject(redisConfig.KEY) private readonly redis: ConfigType<typeof redisConfig>,
  ) {}

  /** Starts listening; resolves with the port (0 picks a free one, for tests). */
  async listen(port: number, host = this.app.host): Promise<number> {
    const http = createServer((request, response) => {
      if (request.url === HEALTH_PATH) {
        response.writeHead(200, { 'Content-Type': 'application/json' });
        response.end(JSON.stringify({ status: 'ok' }));
        return;
      }
      response.writeHead(404).end();
    });
    const clients = createAdapterClients(this.redis, 'Gateway');
    const io = new Server(http, {
      serveClient: false,
      cors: { origin: [...this.app.cors.allowedOrigins], credentials: true },
      transports: ['websocket', 'polling'],
      pingInterval: PING_INTERVAL_MS,
      pingTimeout: PING_TIMEOUT_MS,
      maxHttpBufferSize: MAX_MESSAGE_BYTES,
    });
    io.adapter(clients.adapter);
    // Only the three namespaces exist; anything else is refused.
    this.candidateNamespace(io.of(NAMESPACES.chat), true);
    this.candidateNamespace(io.of(NAMESPACES.notifications), false);
    this.adminNamespace(io.of(NAMESPACES.admin));
    this.http = http;
    this.io = io;
    this.clients = clients;
    this.heartbeat = setInterval(() => void this.refreshPresence(), ONLINE_HEARTBEAT_MS);
    this.heartbeat.unref();
    await new Promise<void>((resolve, reject) => {
      http.once('error', reject);
      http.listen(port, host, () => resolve());
    });
    const address = http.address();
    const actual = typeof address === 'object' && address ? address.port : port;
    this.logger.log(`Listening on ${host}:${actual}`);
    return actual;
  }

  async close(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.heartbeat = null;
    const io = this.io;
    this.io = null;
    if (io) {
      for (const socket of io.of(NAMESPACES.chat).sockets.values()) {
        const identity = socket.data as SocketIdentity;
        await this.presence.remove(identity.userId, socket.id);
      }
      await new Promise<void>((resolve) => {
        void io.close(() => resolve());
      });
    }
    this.http = null;
    await this.clients?.close();
    this.clients = null;
  }

  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  private candidateNamespace(namespace: Namespace, tracksPresence: boolean): void {
    namespace.use((socket, next) => {
      void this.authenticateCandidate(socket).then(
        () => next(),
        () => next(unauthorized()),
      );
    });
    namespace.on('connection', (socket) => {
      const identity = socket.data as SocketIdentity;
      void socket.join(ROOMS.user(identity.userId));
      watchExpiry(socket, identity.expiresAt);
      if (!tracksPresence) return;
      void this.presence.add(identity.userId, socket.id).then((isFirst) => {
        if (isFirst) void this.announcePresence(identity.userId);
      });
      const typing: TypingState = { lastSentAt: new Map(), recipients: new Map() };
      socket.on(CLIENT_TYPING_EVENT, (payload: unknown) => {
        void this.relayTyping(identity.userId, payload, typing);
      });
      socket.on('disconnect', () => {
        void this.presence.remove(identity.userId, socket.id).then((wasLast) => {
          if (wasLast) void this.announcePresence(identity.userId);
        });
      });
    });
  }

  private adminNamespace(namespace: Namespace): void {
    namespace.use((socket, next) => {
      void this.authenticateAdmin(socket).then(
        (permissions) => {
          (socket.data as SocketIdentity & { permissions: readonly string[] }).permissions =
            permissions;
          next();
        },
        () => next(unauthorized()),
      );
    });
    namespace.on('connection', (socket) => {
      const identity = socket.data as SocketIdentity & { permissions: readonly string[] };
      const rooms = [ROOMS.admin(identity.userId), ROOMS.adminBroadcast];
      if (identity.permissions.some((key) => MODERATION_PERMISSIONS.includes(key))) {
        rooms.push(ROOMS.adminModeration);
      }
      if (identity.permissions.includes(NOTIFICATION_PERMISSION)) {
        rooms.push(ROOMS.adminNotifications);
      }
      if (identity.permissions.includes(GROUPS_PERMISSION)) rooms.push(ROOMS.adminGroups);
      if (identity.permissions.includes(SUPPORT_PERMISSION)) rooms.push(ROOMS.adminSupport);
      if (identity.permissions.includes(FEED_PERMISSION)) rooms.push(ROOMS.adminFeed);
      void socket.join(rooms);
      watchExpiry(socket, identity.expiresAt);
    });
  }

  private async authenticateCandidate(socket: Socket): Promise<void> {
    const token = tokenOf(socket);
    const candidate = token ? await this.candidates.authenticate(token) : null;
    if (!token || !candidate) throw unauthorized();
    socket.data = {
      userId: candidate.id,
      expiresAt: this.expiryOf(token),
    } satisfies SocketIdentity;
  }

  private async authenticateAdmin(socket: Socket): Promise<readonly string[]> {
    const token = tokenOf(socket);
    const admin = token ? await this.admins.authenticate(token) : null;
    if (!token || !admin) throw unauthorized();
    socket.data = { userId: admin.id, expiresAt: this.expiryOf(token) } satisfies SocketIdentity;
    return admin.permissions;
  }

  /** When the (already verified) token expires, in ms since the epoch. */
  private expiryOf(token: string): number | null {
    const claims: unknown = this.jwt.decode(token);
    const exp =
      claims && typeof claims === 'object' ? (claims as { exp?: unknown }).exp : undefined;
    return typeof exp === 'number' ? exp * 1000 : null;
  }

  /** Stamps "last seen" and tells the people this candidate talks to (if they share it). */
  private async announcePresence(userId: string): Promise<void> {
    try {
      await this.messaging.touchLastSeen(userId);
      if (!(await this.messaging.showsOnline(userId))) return;
      const audience = await this.messaging.audience(userId);
      if (audience.length === 0) return;
      this.io
        ?.of(NAMESPACES.chat)
        .to(audience.map(ROOMS.user))
        .emit('presence:updated', { userId });
    } catch (error: unknown) {
      this.logger.warn(`Presence change was not announced: ${String(error)}`);
    }
  }

  /** "typing" from a client: checked, throttled, then sent to the other person only. */
  private async relayTyping(userId: string, payload: unknown, state: TypingState): Promise<void> {
    const conversationId =
      payload && typeof payload === 'object'
        ? (payload as { conversationId?: unknown }).conversationId
        : undefined;
    if (typeof conversationId !== 'string' || !UUID_PATTERN.test(conversationId)) return;
    const now = Date.now();
    const last = state.lastSentAt.get(conversationId) ?? 0;
    if (now - last < TYPING_MIN_INTERVAL_MS) return;
    state.lastSentAt.set(conversationId, now);
    try {
      let recipient = state.recipients.get(conversationId);
      if (!recipient || now - recipient.at > TYPING_RECIPIENT_TTL_MS) {
        recipient = { id: await this.messaging.typingRecipient(userId, conversationId), at: now };
        state.recipients.set(conversationId, recipient);
      }
      if (!recipient.id) return;
      this.io?.of(NAMESPACES.chat).to(ROOMS.user(recipient.id)).emit('typing', { conversationId });
    } catch (error: unknown) {
      this.logger.warn(`Typing was not relayed: ${String(error)}`);
    }
  }

  private async refreshPresence(): Promise<void> {
    const io = this.io;
    if (!io) return;
    const userIds = [...io.of(NAMESPACES.chat).sockets.values()].map(
      (socket) => (socket.data as SocketIdentity).userId,
    );
    await this.presence.refresh(userIds);
  }
}
