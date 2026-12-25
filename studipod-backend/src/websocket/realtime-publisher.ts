import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Server } from 'socket.io';
import { redisConfig } from '../config/redis.config';
import { createAdapterClients, type AdapterClients } from './adapters/redis-adapter';
import {
  NAMESPACES,
  ROOMS,
  type AdminEvents,
  type ChatEvents,
  type ConversationEventPayload,
  type MessageEventPayload,
  type Namespace,
  type NotificationEvents,
} from './events/realtime-events';

type AnyEvents = ChatEvents & NotificationEvents & AdminEvents;

/** Sends one event to rooms of a namespace. Never throws. */
export type RealtimeEmit = (
  namespace: Namespace,
  rooms: readonly string[],
  event: keyof AnyEvents,
  payload: AnyEvents[keyof AnyEvents],
) => void;

/** Emits nothing: unit tests, and processes without Valkey. */
export const NOOP_EMIT: RealtimeEmit = () => undefined;

/**
 * How the API and the worker tell connected clients that something changed. It holds no
 * sockets: events go through the Valkey adapter to every gateway replica, which delivers
 * them to the rooms. Events are hints; a lost one only means the client re-syncs later.
 * Publishing never fails the caller.
 */
@Injectable()
export class RealtimePublisher {
  private readonly logger = new Logger(RealtimePublisher.name);

  constructor(private readonly emit: RealtimeEmit = NOOP_EMIT) {}

  messageCreated(userIds: readonly string[], payload: MessageEventPayload): void {
    this.send(NAMESPACES.chat, userIds.map(ROOMS.user), 'message:created', payload);
  }

  messageUpdated(userId: string, payload: MessageEventPayload): void {
    this.send(NAMESPACES.chat, [ROOMS.user(userId)], 'message:updated', payload);
  }

  conversationUpdated(userId: string, payload: ConversationEventPayload): void {
    this.send(NAMESPACES.chat, [ROOMS.user(userId)], 'conversation:updated', payload);
  }

  /** `userId`'s online status, or the setting that shows it, changed. */
  presenceUpdated(userIds: readonly string[], userId: string): void {
    this.send(NAMESPACES.chat, userIds.map(ROOMS.user), 'presence:updated', { userId });
  }

  notificationCreated(userId: string, id: string, unreadCount: number): void {
    this.send(NAMESPACES.notifications, [ROOMS.user(userId)], 'notification:created', {
      id,
      unreadCount,
    });
  }

  notificationRead(userId: string, unreadCount: number): void {
    this.send(NAMESPACES.notifications, [ROOMS.user(userId)], 'notification:read', {
      unreadCount,
    });
  }

  /** Deleted on one device: the person's other tabs and devices drop them too. */
  notificationDeleted(userId: string, ids: readonly string[] | null, unreadCount: number): void {
    this.send(NAMESPACES.notifications, [ROOMS.user(userId)], 'notification:deleted', {
      ids,
      unreadCount,
    });
  }

  sessionUpdated(userIds: readonly string[], sessionId: string): void {
    this.send(NAMESPACES.notifications, userIds.map(ROOMS.user), 'session:updated', {
      sessionId,
    });
  }

  standingUpdated(userId: string): void {
    this.send(NAMESPACES.notifications, [ROOMS.user(userId)], 'standing:updated', {});
  }

  moderationSummary(open: number): void {
    this.send(NAMESPACES.admin, [ROOMS.adminModeration], 'moderation:summary', { open });
  }

  groupsSummary(openReports: number): void {
    this.send(NAMESPACES.admin, [ROOMS.adminGroups], 'groups:summary', { openReports });
  }

  /** Tickets waiting for a first reply changed: the Support badge of admins with tickets.view. */
  supportSummary(waitingFirstReply: number): void {
    this.send(NAMESPACES.admin, [ROOMS.adminSupport], 'support:summary', { waitingFirstReply });
  }

  /** Reported feed items waiting changed: the Feed badge of admins with feed.view. */
  feedSummary(waiting: number): void {
    this.send(NAMESPACES.admin, [ROOMS.adminFeed], 'feed:summary', { waiting });
  }

  /** A new notice in the administrator's header bell. */
  adminNotificationCreated(adminId: string, id: string, unreadCount: number): void {
    this.send(NAMESPACES.admin, [ROOMS.admin(adminId)], 'admin-notifications:new', {
      id,
      unreadCount,
    });
  }

  /** The administrator read notices: their other tabs update the badge. */
  adminNotificationRead(adminId: string, unreadCount: number): void {
    this.send(NAMESPACES.admin, [ROOMS.admin(adminId)], 'admin-notifications:read', {
      unreadCount,
    });
  }

  notificationFailed(deliveryId: string): void {
    this.send(NAMESPACES.admin, [ROOMS.adminNotifications], 'notifications:failed', {
      deliveryId,
    });
  }

  private send<E extends keyof AnyEvents>(
    namespace: Namespace,
    rooms: readonly string[],
    event: E,
    payload: AnyEvents[E],
  ): void {
    if (rooms.length === 0) return;
    try {
      this.emit(namespace, [...new Set(rooms)], event, payload);
    } catch (error: unknown) {
      this.logger.warn(`Realtime event ${event} was dropped: ${String(error)}`);
    }
  }
}

/** A Socket.IO server that never listens, attached to the Valkey adapter, used to emit. */
export function socketEmitter(clients: AdapterClients): RealtimeEmit {
  const io = new Server({ serveClient: false });
  io.adapter(clients.adapter);
  return (namespace, rooms, event, payload) => {
    // While Valkey is down an event can't reach the gateways: drop it.
    if (clients.pub.status !== 'ready') return;
    io.of(namespace)
      .to([...rooms])
      .emit(event, payload);
  };
}

const ADAPTER_CLIENTS = Symbol('REALTIME_ADAPTER_CLIENTS');

/** Provides RealtimePublisher to the API and the worker. */
@Global()
@Module({
  providers: [
    {
      provide: ADAPTER_CLIENTS,
      inject: [redisConfig.KEY],
      useFactory: (config: ConfigType<typeof redisConfig>) =>
        createAdapterClients(config, 'Realtime'),
    },
    {
      provide: RealtimePublisher,
      inject: [ADAPTER_CLIENTS],
      useFactory: (clients: AdapterClients) => new RealtimePublisher(socketEmitter(clients)),
    },
  ],
  exports: [RealtimePublisher],
})
export class RealtimeModule implements OnApplicationShutdown {
  constructor(@Inject(ADAPTER_CLIENTS) private readonly clients: AdapterClients) {}

  async onApplicationShutdown(): Promise<void> {
    await this.clients.close();
  }
}
