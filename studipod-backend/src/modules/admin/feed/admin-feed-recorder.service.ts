import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../bell/admin-alerts.service';
import type { RequestContext } from '../../../common/utils/request-context';
import type { FeedActivityArea, Prisma } from '../../../database/prisma/generated/client';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import type { NotificationKey } from '../../notifications/notification-catalogue';
import { EventNotifications } from '../../notifications/event-notifications.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { FEED_AUDIT as AUDIT, FEED_RULES as RULES } from './admin-feed.constants';

/** How the person was told, as Activity shows it. */
export const TOLD_IN_APP = 'in a notification';
export const TOLD_EVERYWHERE = 'by email and in the app';

export type FeedNoticeKey = Extract<NotificationKey, `feed.${string}`>;

export interface ActivityInput {
  readonly area: FeedActivityArea;
  readonly action: string;
  readonly target: string;
  readonly itemId: string | null;
  readonly personId: string | null;
  readonly reason: string;
  readonly detail?: string | null;
  readonly told: string | null;
  readonly confirmedWithCode: boolean;
  /** The item's History line, "<word> by <administrator>". */
  readonly historyWord?: string | null;
  readonly historyDetail?: string | null;
}

/** A notice to send once the change is saved. */
export interface PendingNotice {
  readonly key: FeedNoticeKey;
  readonly userIds: readonly string[];
  readonly ref: Readonly<Record<string, string>>;
}

/** "Tue 22 Dec 2026". */
export function formatLongDay(at: Date): string {
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  })
    .format(at)
    .replace(',', '');
}

export function fullNameOf(person: { firstName: string; lastName: string }): string {
  return [person.firstName.trim(), person.lastName.trim()].filter(Boolean).join(' ');
}

/** Writes Feed Activity, the audit trail and the notices for every Feed change. */
@Injectable()
export class AdminFeedRecorder {
  constructor(
    private readonly audit: AuditLogService,
    private readonly events: EventNotifications,
    private readonly alerts: AdminAlerts,
  ) {}

  /** One Activity entry, in the same transaction as the change. Returns its id. */
  async log(
    tx: Prisma.TransactionClient,
    admin: AuthenticatedAdministrator,
    entry: ActivityInput,
  ): Promise<string> {
    const created = await tx.feedActivity.create({
      data: {
        area: entry.area,
        action: entry.action,
        target: entry.target.slice(0, 200),
        itemId: entry.itemId,
        personId: entry.personId,
        administratorId: admin.id,
        reason: entry.reason,
        detail: entry.detail ?? null,
        told: entry.told,
        confirmedWithCode: entry.confirmedWithCode,
        historyWord: entry.historyWord ?? null,
        historyDetail: entry.historyDetail ? entry.historyDetail.slice(0, 700) : null,
      },
      select: { id: true },
    });
    return created.id;
  }

  /** Marks the item's open reports handled; returns who reported them. */
  async resolveReports(
    tx: Prisma.TransactionClient,
    target: Prisma.FeedReportWhereInput,
    now: Date,
    decisionId: string | null = null,
  ): Promise<string[]> {
    const open = await tx.feedReport.findMany({
      where: { ...target, resolvedAt: null },
      select: { id: true, reporterId: true },
    });
    if (open.length === 0) return [];
    await tx.feedReport.updateMany({
      where: { id: { in: open.map((report) => report.id) }, resolvedAt: null },
      data: { resolvedAt: now, decisionId },
    });
    return [...new Set(open.map((report) => report.reporterId))];
  }

  /** After the transaction: the audit entry and every notice. Never throws. */
  async finish(
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    action: (typeof AUDIT)[keyof typeof AUDIT],
    metadata: Record<string, string | number | boolean | null>,
    notices: readonly PendingNotice[],
  ): Promise<void> {
    await this.audit.recordSafely({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata,
    });
    for (const notice of notices) {
      if (notice.userIds.length === 0) continue;
      await this.events.feedNotice(notice.key, notice.userIds, notice.ref);
    }
    // A decision may close reports or take an item down: the Feed badge.
    await this.alerts.feedChanged();
  }

  /**
   * Pause someone's posting for `days` from now, or move the end of the pause they're on.
   * Returns the pause id and the Activity id, for the notice.
   */
  async pause(
    tx: Prisma.TransactionClient,
    admin: AuthenticatedAdministrator,
    person: { id: string; firstName: string; lastName: string },
    days: number,
    reason: string,
    now: Date,
  ): Promise<{ pauseId: string; activityId: string }> {
    const until = new Date(now.getTime() + days * RULES.dayMs);
    const active = await tx.feedPostingPause.findFirst({
      where: { userId: person.id, endedAt: null, until: { gt: now } },
      select: { id: true },
    });
    const pause = active
      ? await tx.feedPostingPause.update({
          where: { id: active.id },
          data: { until, reason, startsAt: now, createdById: admin.id },
          select: { id: true },
        })
      : await tx.feedPostingPause.create({
          data: { userId: person.id, reason, startsAt: now, until, createdById: admin.id },
          select: { id: true },
        });
    const activityId = await this.log(tx, admin, {
      area: 'ACCESS',
      action: 'Paused posting',
      target: fullNameOf(person),
      itemId: null,
      personId: person.id,
      reason,
      detail: `${days} days`,
      told: TOLD_EVERYWHERE,
      confirmedWithCode: true,
    });
    return { pauseId: pause.id, activityId };
  }
}
