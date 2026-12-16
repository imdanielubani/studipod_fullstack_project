import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { RealtimePublisher } from '../../websocket/realtime-publisher';
import { findEntry, hrefFor, renderCopy, type NotificationKey } from './notification-catalogue';
import { NotificationContentService, fullNameOf } from './notification-content.service';
import { NotificationDeliveryLog } from './notification-delivery-log';
import { NotificationSettingsStore } from './notification-settings.store';
import { NOTIFICATION_RULES as RULES } from './notifications.constants';

export interface NotificationActorView {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
}

export interface NotificationView {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
  readonly href: string;
  readonly isUnread: boolean;
  readonly createdAt: string;
  readonly actor: NotificationActorView | null;
}

export interface NotificationPage {
  readonly items: NotificationView[];
  readonly nextCursor: string | null;
  readonly unreadCount: number;
}

export interface CreatedNotification {
  readonly id: string;
  readonly unreadCount: number;
  /** For message notifications: false when an unread one was updated instead. */
  readonly isNew: boolean;
  /** For message notifications: the unread-message email was already planned. */
  readonly emailPlanned: boolean;
}

type Data = Record<string, string | number | boolean>;

const MESSAGE_KEY: NotificationKey = 'message.received';
const GROUP_MESSAGE_KEY: NotificationKey = 'group.message';
const MENTION_KEY: NotificationKey = 'group.mention';
const REACTION_KEY: NotificationKey = 'message.reaction';
/** Notices that stand for a conversation: reading it reads them. */
const CONVERSATION_KEYS: readonly string[] = [MESSAGE_KEY, GROUP_MESSAGE_KEY, MENTION_KEY];
/** People named by a grouped notice, newest last; older ones drop off past this. */
const MAX_GROUPED_ACTORS = 50;

/**
 * In-app notifications (the bell and the Notifications page). Written synchronously by the
 * API (and by the worker for reminders) so the bell is instant even when the worker is down.
 * The words are rendered when read, from the current in-app template.
 */
@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: NotificationContentService,
    private readonly settings: NotificationSettingsStore,
    private readonly log: NotificationDeliveryLog,
    private readonly realtime: RealtimePublisher,
    private readonly storage: ObjectStorage,
  ) {}

  /** A new in-app notification, unless an administrator turned it off. */
  async create(
    userId: string,
    key: NotificationKey,
    data: Data,
  ): Promise<CreatedNotification | null> {
    if (!(await this.enabled(userId, key, data))) return null;
    const row = await this.prisma.notification.create({
      data: { userId, type: key, data },
      select: { id: true },
    });
    await this.log.open({
      key,
      channel: 'inApp',
      userId,
      ref: refOf(data),
      status: 'delivered',
    });
    return this.announce(userId, row.id, true, false);
  }

  /**
   * One unread notification per conversation: a new message updates it (count + 1, latest
   * message) and brings it to the top, or starts a new one.
   */
  async messageReceived(
    userId: string,
    message: { conversationId: string; messageId: string; actorId: string; groupId?: string },
    key: 'message.received' | 'group.message' | 'group.mention' = 'message.received',
  ): Promise<CreatedNotification | null> {
    const now = new Date();
    const unread = await this.prisma.notification.findFirst({
      where: { userId, type: key, threadKey: message.conversationId, readAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, data: true },
    });
    if (unread) {
      const previous = (unread.data ?? {}) as Data;
      const count = typeof previous.count === 'number' ? previous.count + 1 : 2;
      await this.prisma.notification.update({
        where: { id: unread.id },
        data: { data: { ...previous, ...message, count }, createdAt: now },
      });
      return this.announce(userId, unread.id, false, previous.emailPlanned === true);
    }
    if (!(await this.enabled(userId, key, message))) return null;
    const row = await this.prisma.notification.create({
      data: {
        userId,
        type: key,
        threadKey: message.conversationId,
        data: { ...message, count: 1 },
        createdAt: now,
      },
      select: { id: true },
    });
    await this.log.open({
      key,
      channel: 'inApp',
      userId,
      ref: { conversationId: message.conversationId, messageId: message.messageId },
      status: 'delivered',
    });
    return this.announce(userId, row.id, true, false);
  }

  /**
   * One unread notice per `threadKey` (a group for new members, a message for reactions):
   * someone else acting adds them to it ("Sarah Okafor and 2 others") and brings it to the
   * top. `isNew` is true when it was created or its hour had passed, so the caller sends one
   * push per thread per hour (`groupedNoticeWindowMs`).
   */
  async grouped(
    userId: string,
    key: NotificationKey,
    threadKey: string,
    ref: Data & { readonly actorId: string },
    now = new Date(),
  ): Promise<CreatedNotification | null> {
    const unread = await this.prisma.notification.findFirst({
      where: { userId, type: key, threadKey, readAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, data: true },
    });
    if (unread) {
      const previous = (unread.data ?? {}) as Data;
      const actors = mergeActors(previous.actorIds, ref.actorId);
      const startedAt = Date.parse(String(previous.startedAt ?? ''));
      const isNewWindow =
        !Number.isFinite(startedAt) || now.getTime() - startedAt >= RULES.groupedNoticeWindowMs;
      await this.prisma.notification.update({
        where: { id: unread.id },
        data: {
          data: {
            ...previous,
            ...ref,
            actorIds: actors.join(','),
            count: actors.length,
            ...(isNewWindow ? { startedAt: now.toISOString() } : {}),
          },
          createdAt: now,
        },
      });
      return this.announce(userId, unread.id, isNewWindow, false);
    }
    if (!(await this.enabled(userId, key, ref))) return null;
    const row = await this.prisma.notification.create({
      data: {
        userId,
        type: key,
        threadKey,
        data: { ...ref, actorIds: ref.actorId, count: 1, startedAt: now.toISOString() },
        createdAt: now,
      },
      select: { id: true },
    });
    await this.log.open({ key, channel: 'inApp', userId, ref: refOf(ref), status: 'delivered' });
    return this.announce(userId, row.id, true, false);
  }

  /** Remembers that the unread-message email is planned, so it is planned once until read. */
  async markEmailPlanned(notificationId: string): Promise<void> {
    const row = await this.prisma.notification.findUnique({
      where: { id: notificationId },
      select: { data: true },
    });
    if (!row) return;
    await this.prisma.notification.update({
      where: { id: notificationId },
      data: { data: { ...((row.data ?? {}) as Data), emailPlanned: true } },
    });
  }

  /** Reading a conversation reads its message notification (one-to-one or group). */
  async readConversation(userId: string, conversationId: string): Promise<void> {
    const { count } = await this.prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        OR: [
          { type: { in: [...CONVERSATION_KEYS] }, threadKey: conversationId },
          // Reactions are grouped per message; they carry their conversation.
          { type: REACTION_KEY, data: { path: ['conversationId'], equals: conversationId } },
        ],
      },
      data: { readAt: new Date() },
    });
    if (count > 0) this.realtime.notificationRead(userId, await this.unreadCount(userId));
  }

  /** Marks these (or all) notifications read; other tabs and devices hear about it. */
  async markRead(userId: string, ids?: readonly string[]): Promise<void> {
    const where: Prisma.NotificationWhereInput = {
      userId,
      readAt: null,
      ...(ids ? { id: { in: [...ids] } } : {}),
    };
    await this.prisma.notification.updateMany({ where, data: { readAt: new Date() } });
    this.realtime.notificationRead(userId, await this.unreadCount(userId));
  }

  /**
   * Deletes one of this person's notifications; their other tabs and devices drop it too.
   * Returns false when it isn't theirs or is already gone.
   */
  async remove(userId: string, id: string): Promise<boolean> {
    const { count } = await this.prisma.notification.deleteMany({ where: { id, userId } });
    if (count === 0) return false;
    this.realtime.notificationDeleted(userId, [id], await this.unreadCount(userId));
    return true;
  }

  /**
   * "Clear all": deletes every notification of this person, read or not, created at or
   * before `upTo` (what they were looking at), so one that arrives meanwhile stays.
   */
  async clear(userId: string, upTo?: Date): Promise<{ deleted: number; unreadCount: number }> {
    const { count } = await this.prisma.notification.deleteMany({
      where: { userId, ...(upTo ? { createdAt: { lte: upTo } } : {}) },
    });
    const unreadCount = await this.unreadCount(userId);
    if (count > 0) this.realtime.notificationDeleted(userId, null, unreadCount);
    return { deleted: count, unreadCount };
  }

  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** Newest first, `limit` at a time after `cursor` (the last id of the previous page). */
  async list(userId: string, cursor: string | undefined, limit: number): Promise<NotificationPage> {
    let after: { createdAt: Date; id: string } | null = null;
    if (cursor) {
      after = await this.prisma.notification.findFirst({
        where: { id: cursor, userId },
        select: { createdAt: true, id: true },
      });
    }
    const rows = await this.prisma.notification.findMany({
      where: {
        userId,
        ...(after
          ? {
              OR: [
                { createdAt: { lt: after.createdAt } },
                { createdAt: after.createdAt, id: { lt: after.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    });
    const page = rows.slice(0, limit);
    const [items, unreadCount] = await Promise.all([this.views(page), this.unreadCount(userId)]);
    return {
      items,
      nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null,
      unreadCount,
    };
  }

  private async views(
    rows: readonly {
      id: string;
      userId: string;
      type: string;
      data: unknown;
      readAt: Date | null;
      createdAt: Date;
    }[],
  ): Promise<NotificationView[]> {
    const items = rows.map((row) => ({
      key: row.type,
      userId: row.userId,
      data: (row.data ?? {}) as Record<string, unknown>,
    }));
    const lookups = await this.content.load(items);
    const views: NotificationView[] = [];
    for (const [index, row] of rows.entries()) {
      const item = items[index];
      const entry = findEntry(row.type);
      if (!item || !entry) continue;
      const template = await this.settings.template(row.type, 'inApp');
      const { data, actor } = this.content.fields(item, lookups);
      const copy = renderCopy(entry, template ?? { title: entry.name, body: '' }, data);
      views.push({
        id: row.id,
        type: row.type,
        title: copy.title,
        body: copy.body,
        href: hrefFor(row.type, item.data),
        isUnread: row.readAt === null,
        createdAt: row.createdAt.toISOString(),
        actor: actor
          ? {
              id: actor.id,
              name: fullNameOf(actor),
              initials:
                `${actor.firstName.trim().charAt(0)}${actor.lastName.trim().charAt(0)}`.toUpperCase(),
              avatarUrl: this.storage.publicUrlOrNull(actor.photoKey),
            }
          : null,
      });
    }
    return views;
  }

  private async enabled(userId: string, key: NotificationKey, data: object): Promise<boolean> {
    const template = await this.settings.template(key, 'inApp');
    if (template?.isEnabled !== false) return true;
    await this.log.open({
      key,
      channel: 'inApp',
      userId,
      ref: refOf(data as Data),
      status: 'skipped',
      reason: 'turned-off-by-admin',
    });
    return false;
  }

  private async announce(
    userId: string,
    id: string,
    isNew: boolean,
    emailPlanned: boolean,
  ): Promise<CreatedNotification> {
    const unreadCount = await this.unreadCount(userId);
    this.realtime.notificationCreated(userId, id, unreadCount);
    return { id, unreadCount, isNew, emailPlanned };
  }
}

/** The distinct people of a grouped notice, newest last, at most 50. */
export function mergeActors(saved: unknown, actorId: string): string[] {
  const previous = typeof saved === 'string' && saved ? saved.split(',') : [];
  return [...previous.filter((id) => id !== actorId), actorId].slice(-MAX_GROUPED_ACTORS);
}

/** Only the ids of a notification's data, for the delivery log. */
export function refOf(data: Readonly<Record<string, unknown>>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(data).filter(
      (entry): entry is [string, string] => entry[0].endsWith('Id') && typeof entry[1] === 'string',
    ),
  );
}
