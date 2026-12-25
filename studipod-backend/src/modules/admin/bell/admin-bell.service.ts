import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import { RealtimePublisher } from '../../../websocket/realtime-publisher';
import type { PermissionKey } from '../permissions/permission-catalogue';
import { ADMIN_BELL_RULES as RULES } from './admin-bell.constants';

/** One notice to put in administrators' bells. */
export interface AdminNotice {
  /** What happened, for example "resource.added". */
  readonly type: string;
  readonly title: string;
  readonly body?: string;
  /** A dashboard path, for example "/resources/<id>". */
  readonly link?: string | null;
}

export interface AdminNotificationView {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
  readonly link: string | null;
  readonly readAt: string | null;
  readonly createdAt: string;
}

export interface AdminNotificationPage {
  readonly items: readonly AdminNotificationView[];
  readonly unreadCount: number;
  /** Pass as `before` for older notices; null at the end. */
  readonly nextCursor: string | null;
}

const clip = (value: string, max: number): string =>
  value.length <= max ? value : `${value.slice(0, max - 1).trimEnd()}…`;

/**
 * The admin header bell: notices for administrators, kept per administrator. Any area can
 * raise one for everyone holding a permission (`notifyHolders`); each target gets the
 * `admin-notifications:new` event on the /admin socket. Raising one never fails the caller.
 */
@Injectable()
export class AdminBell {
  private readonly logger = new Logger(AdminBell.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimePublisher,
  ) {}

  /** Active administrators holding the permission (Super Admins hold every one). */
  async holders(permission: PermissionKey): Promise<string[]> {
    const rows = await this.prisma.administrator.findMany({
      where: {
        status: 'ACTIVE',
        removedAt: null,
        roles: { some: { role: { permissions: { some: { permission: { key: permission } } } } } },
      },
      select: { id: true },
    });
    return rows.map((row) => row.id);
  }

  /** Puts the notice in the bell of everyone holding the permission. Never throws. */
  async notifyHolders(permission: PermissionKey, notice: AdminNotice): Promise<number> {
    try {
      return await this.notify(await this.holders(permission), notice);
    } catch (error: unknown) {
      this.logger.error(`Admin notice ${notice.type} was not saved: ${String(error)}`);
      return 0;
    }
  }

  /** Puts the notice in these administrators' bells and tells their open dashboards. */
  async notify(adminIds: readonly string[], notice: AdminNotice): Promise<number> {
    const targets = [...new Set(adminIds)];
    if (targets.length === 0) return 0;
    const rows = await this.prisma.adminNotification.createManyAndReturn({
      data: targets.map((administratorId) => ({
        administratorId,
        type: notice.type,
        title: clip(notice.title, RULES.titleMax),
        body: clip(notice.body ?? '', RULES.bodyMax),
        link: notice.link ?? null,
      })),
      select: { id: true, administratorId: true },
    });
    const unread = await this.unreadCounts(targets);
    for (const row of rows) {
      this.realtime.adminNotificationCreated(
        row.administratorId,
        row.id,
        unread.get(row.administratorId) ?? 1,
      );
    }
    return rows.length;
  }

  async list(adminId: string, before?: string, limit?: number): Promise<AdminNotificationPage> {
    const take = Math.min(Math.max(limit ?? RULES.pageSize, 1), RULES.maxPageSize);
    const cursor = before
      ? await this.prisma.adminNotification.findFirst({
          where: { id: before, administratorId: adminId },
          select: { id: true, createdAt: true },
        })
      : null;
    const rows = await this.prisma.adminNotification.findMany({
      where: {
        administratorId: adminId,
        ...(cursor
          ? {
              OR: [
                { createdAt: { lt: cursor.createdAt } },
                { createdAt: cursor.createdAt, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
    });
    const items = rows.slice(0, take);
    return {
      items: items.map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        link: row.link,
        readAt: row.readAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
      unreadCount: await this.unreadCount(adminId),
      nextCursor: rows.length > take ? (items.at(-1)?.id ?? null) : null,
    };
  }

  /** Marks one notice read; false when it isn't this administrator's. */
  async markRead(adminId: string, id: string, now = new Date()): Promise<number | null> {
    const notice = await this.prisma.adminNotification.findFirst({
      where: { id, administratorId: adminId },
      select: { readAt: true },
    });
    if (!notice) return null;
    if (!notice.readAt) {
      await this.prisma.adminNotification.update({ where: { id }, data: { readAt: now } });
    }
    return this.afterRead(adminId);
  }

  async markAllRead(adminId: string, now = new Date()): Promise<number> {
    await this.prisma.adminNotification.updateMany({
      where: { administratorId: adminId, readAt: null },
      data: { readAt: now },
    });
    return this.afterRead(adminId);
  }

  async unreadCount(adminId: string): Promise<number> {
    return this.prisma.adminNotification.count({
      where: { administratorId: adminId, readAt: null },
    });
  }

  private async afterRead(adminId: string): Promise<number> {
    const unread = await this.unreadCount(adminId);
    this.realtime.adminNotificationRead(adminId, unread);
    return unread;
  }

  private async unreadCounts(adminIds: readonly string[]): Promise<Map<string, number>> {
    const groups = await this.prisma.adminNotification.groupBy({
      by: ['administratorId'],
      where: { administratorId: { in: [...adminIds] }, readAt: null },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.administratorId, group._count._all]));
  }
}
