import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import type { Prisma } from '../../../database/prisma/generated/client';
import { NotificationsProducer } from '../../../queues/producers/notifications.producer';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { findTemplate } from '../../email/content/template-registry';
import { caseNumber } from '../../moderation/moderation.constants';
import { findEntry, type NotificationKey } from '../../notifications/notification-catalogue';
import {
  NOTIFICATIONS_AUDIT as AUDIT,
  NOTIFICATION_RULES as RULES,
  deliveryShortId,
  type NotificationChannel,
} from '../../notifications/notifications.constants';
import { notificationNotFound, notResendable } from '../../notifications/notifications.errors';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { userReference } from '../users/admin-users-present';
import { queueUnavailable } from './admin-notifications.errors';
import { startOfToday } from './admin-notifications.shared';

export interface DeliveryItem {
  readonly id: string;
  readonly shortId: string;
  readonly key: string;
  readonly name: string;
  readonly channel: string;
  readonly user: {
    readonly id: string;
    readonly shortId: string;
    readonly name: string;
    /** Their profile photo; null when they have none. */
    readonly photoUrl: string | null;
  } | null;
  readonly status: string;
  readonly reason: string | null;
  readonly attempts: number;
  readonly lastTriedAt: string | null;
  readonly createdAt: string;
  readonly ref: Readonly<Record<string, string>>;
  readonly canSendAgain: boolean;
}

export interface DeliveryDetail extends DeliveryItem {
  readonly why: string;
}

export interface DeliveryPage {
  readonly items: DeliveryItem[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly counts: { readonly today: number; readonly failedToday: number };
}

export interface DeliveriesQuery {
  readonly status?: 'all' | 'failed';
  readonly channel?: NotificationChannel;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

const ROW_SELECT = {
  id: true,
  key: true,
  channel: true,
  status: true,
  reason: true,
  attempts: true,
  lastTriedAt: true,
  createdAt: true,
  ref: true,
  user: { select: { id: true, firstName: true, lastName: true, photoKey: true } },
} as const;

type DeliveryRow = Prisma.NotificationDeliveryGetPayload<{ select: typeof ROW_SELECT }>;

const SHORT_ID = /^msg_([0-9a-f]{1,6})$/i;
const USER_REF = /^usr_([0-9a-f]{1,8})$/i;
const MAX_ID_MATCHES = 500;

const SESSION_VERBS: Partial<Record<NotificationKey, string>> = {
  'session.requested': 'requested',
  'session.accepted': 'accepted',
  'session.declined': 'declined',
  'session.moved': 'moved',
  'session.cancelled': 'cancelled',
  'session.reminder': 'coming up',
  'session.room-open': 'room opened',
  'session.missed': 'missed',
};

/** "SES-41e6": the last 4 hex digits of a session id. */
export const sessionReference = (id: string): string =>
  `SES-${id.replace(/-/g, '').slice(-4).toLowerCase()}`;

/** Messages whose content can be rebuilt from their ids: notifications sent by email or push. */
export function canSendAgain(row: {
  key: string;
  channel: string;
  status: string;
  reason: string | null;
  userId: string | null;
}): boolean {
  const entry = findEntry(row.key);
  if (!entry || !row.userId || row.status !== 'failed') return false;
  if (row.reason === 'invalid-address') return false;
  if (row.channel === 'email') return entry.emailTemplate !== null;
  return row.channel === 'push';
}

/** Settings › Notifications › Delivery log: what was sent, skipped or failed (30 days). */
@Injectable()
export class AdminNotificationDeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly producer: NotificationsProducer,
    private readonly audit: AuditLogService,
    private readonly storage: ObjectStorage,
  ) {}

  private readonly item = (row: DeliveryRow): DeliveryItem =>
    itemOf(row, (key) => this.storage.publicUrlOrNull(key));

  async list(query: DeliveriesQuery, now = new Date()): Promise<DeliveryPage> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.adminDefaultPageSize;
    const where = await this.whereFor(query);
    const today = startOfToday(now);
    const [rows, total, todayCount, failedToday] = await Promise.all([
      this.prisma.notificationDelivery.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: ROW_SELECT,
      }),
      this.prisma.notificationDelivery.count({ where }),
      this.prisma.notificationDelivery.count({ where: { createdAt: { gte: today } } }),
      this.prisma.notificationDelivery.count({
        where: { createdAt: { gte: today }, status: 'failed' },
      }),
    ]);
    return {
      items: rows.map(this.item),
      total,
      page,
      pageSize,
      counts: { today: todayCount, failedToday },
    };
  }

  async detail(id: string): Promise<DeliveryDetail> {
    const row = await this.find(id);
    return { ...this.item(row), why: await this.why(row) };
  }

  /** Queues the message again on the same row; the worker writes the outcome. */
  async sendAgain(
    id: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<DeliveryItem> {
    const row = await this.find(id);
    const userId = row.user?.id ?? null;
    if (!canSendAgain({ ...row, userId }) || !userId) {
      throw notResendable(
        row.reason === 'invalid-address'
          ? 'The email address doesn’t work, so this can’t be sent again.'
          : 'This message can’t be sent again: its content isn’t kept or it didn’t fail.',
      );
    }
    const { count } = await this.prisma.notificationDelivery.updateMany({
      where: { id: row.id, status: 'failed' },
      data: { status: 'sending', reason: null },
    });
    if (count === 0) throw notResendable('This message is already being sent again.');
    const queued = await this.producer.deliver({
      notificationKey: row.key,
      userId,
      ref: refOf(row.ref),
      channels: [row.channel as NotificationChannel],
      deliveryId: row.id,
    });
    if (!queued) {
      await this.prisma.notificationDelivery.update({
        where: { id: row.id },
        data: { status: row.status, reason: row.reason },
      });
      throw queueUnavailable();
    }
    await this.audit.record({
      action: AUDIT.sentAgain,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { deliveryId: row.id, shortId: deliveryShortId(row.id), key: row.key },
    });
    return this.item(await this.find(row.id));
  }

  private async find(id: string): Promise<DeliveryRow> {
    const row = isUuid(id)
      ? await this.prisma.notificationDelivery.findUnique({ where: { id }, select: ROW_SELECT })
      : null;
    if (!row) throw notificationNotFound('message');
    return row;
  }

  private async whereFor(query: DeliveriesQuery): Promise<Prisma.NotificationDeliveryWhereInput> {
    const and: Prisma.NotificationDeliveryWhereInput[] = [];
    if (query.status === 'failed') and.push({ status: 'failed' });
    if (query.channel) and.push({ channel: query.channel });
    const search = query.search?.trim();
    if (search) and.push(await this.searchFor(search));
    return and.length > 0 ? { AND: and } : {};
  }

  /** Message name, "msg_…", a person's name or "usr_…". */
  private async searchFor(search: string): Promise<Prisma.NotificationDeliveryWhereInput> {
    const shortId = SHORT_ID.exec(search)?.[1];
    if (shortId) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM notification_deliveries
        WHERE replace(id::text, '-', '') LIKE ${`%${shortId.toLowerCase()}`}
        ORDER BY created_at DESC LIMIT ${MAX_ID_MATCHES}`;
      return { id: { in: rows.map((row) => row.id) } };
    }
    const userRef = USER_REF.exec(search)?.[1];
    if (userRef) {
      const rows = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM users
        WHERE replace(id::text, '-', '') LIKE ${`%${userRef.toLowerCase()}`}
        LIMIT ${MAX_ID_MATCHES}`;
      return { userId: { in: rows.map((row) => row.id) } };
    }
    const needle = search.toLowerCase();
    const keys = new Set<string>();
    for (const key of await this.knownKeys()) {
      if (key.toLowerCase().includes(needle) || nameOf(key).toLowerCase().includes(needle)) {
        keys.add(key);
      }
    }
    const words = search.split(/\s+/).filter(Boolean);
    return {
      OR: [
        ...(keys.size > 0 ? [{ key: { in: [...keys] } }] : []),
        {
          user: {
            AND: words.map((word) => ({
              OR: [
                { firstName: { contains: word, mode: 'insensitive' as const } },
                { lastName: { contains: word, mode: 'insensitive' as const } },
              ],
            })),
          },
        },
      ],
    };
  }

  private async knownKeys(): Promise<string[]> {
    const rows = await this.prisma.notificationDelivery.findMany({
      distinct: ['key'],
      select: { key: true },
    });
    return rows.map((row) => row.key);
  }

  /** One line on why it was sent, from the ids it was sent with. */
  private async why(row: DeliveryRow): Promise<string> {
    const ref = refOf(row.ref);
    const entry = findEntry(row.key);
    if (ref.sessionId) {
      const verb = entry ? SESSION_VERBS[entry.key] : undefined;
      return `Session ${sessionReference(ref.sessionId)} ${verb ?? 'changed'}`;
    }
    if (ref.conversationId) return 'A new message in a conversation';
    if (ref.caseId) {
      const record = await this.prisma.moderationCase.findUnique({
        where: { id: ref.caseId },
        select: { number: true },
      });
      return record ? `Report ${caseNumber(record.number)} was reviewed` : 'A report was reviewed';
    }
    if (ref.appealId) return 'An appeal was answered';
    if (ref.decisionId) return 'A moderation decision was made';
    return entry?.sentWhen ?? findTemplate(row.key)?.description ?? nameOf(row.key);
  }
}

function nameOf(key: string): string {
  return findEntry(key)?.name ?? findTemplate(key)?.name ?? key;
}

function refOf(value: Prisma.JsonValue): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((pair): pair is [string, string] => typeof pair[1] === 'string'),
  );
}

function itemOf(row: DeliveryRow, photoUrl: (key: string | null) => string | null): DeliveryItem {
  const user = row.user;
  return {
    id: row.id,
    shortId: deliveryShortId(row.id),
    key: row.key,
    name: nameOf(row.key),
    channel: row.channel,
    user: user
      ? {
          id: user.id,
          shortId: userReference(user.id),
          name: `${user.firstName} ${user.lastName}`.trim(),
          photoUrl: photoUrl(user.photoKey),
        }
      : null,
    status: row.status,
    reason: row.reason,
    attempts: row.attempts,
    lastTriedAt: row.lastTriedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    ref: refOf(row.ref),
    canSendAgain: canSendAgain({ ...row, userId: user?.id ?? null }),
  };
}
