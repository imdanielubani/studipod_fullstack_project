import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { NotificationSettingsStore } from '../../notifications/notification-settings.store';
import { NOTIFICATIONS_AUDIT as AUDIT } from '../../notifications/notifications.constants';
import {
  invalidField,
  notificationNotFound,
  reminderOrder,
} from '../../notifications/notifications.errors';
import {
  REMINDER_RULE_KEYS,
  checkRule,
  resolveRule,
  type BillingRule,
  type DigestsRule,
  type InactivityRule,
  type ReminderRuleKey,
  type SessionRule,
  type SetupRule,
} from '../../notifications/reminder-rules';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_SELECT, changedBy, type ChangedBy } from './admin-notifications.shared';

interface Stamp {
  readonly updatedAt: string | null;
  readonly updatedBy: ChangedBy | null;
}

export interface ReminderRulesView {
  readonly session: SessionRule & Stamp;
  readonly inactivity: InactivityRule & Stamp;
  /** Shown for planning: billing doesn't exist yet, so nothing is ever sent. */
  readonly billing: BillingRule & Stamp & { readonly isLive: false };
  /** Getting started: finish setting up, exam countdown, availability nudge. */
  readonly setup: SetupRule & Stamp;
  /** Updates: new people on your exam, new exams, weekly summary. */
  readonly digests: DigestsRule & Stamp;
}

/** Settings › Notifications › Reminder rules. */
@Injectable()
export class AdminReminderRulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: NotificationSettingsStore,
    private readonly audit: AuditLogService,
  ) {}

  async get(): Promise<ReminderRulesView> {
    const rows = await this.prisma.reminderRule.findMany({
      select: { key: true, settings: true, updatedAt: true, updatedBy: { select: ADMIN_SELECT } },
    });
    const byKey = new Map(rows.map((row) => [row.key, row]));
    const view = <K extends ReminderRuleKey>(key: K) => {
      const row = byKey.get(key);
      return {
        ...resolveRule(key, row?.settings),
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: changedBy(row?.updatedBy),
      };
    };
    return {
      session: view('session'),
      inactivity: view('inactivity'),
      billing: { ...view('billing'), isLive: false },
      setup: view('setup'),
      digests: view('digests'),
    };
  }

  /**
   * Saves one rule. Fields left out keep their current value. New session timings apply to
   * sessions booked or moved from now on; reminders already planned keep their time.
   */
  async update(
    key: string,
    body: { settings: Record<string, unknown>; reason?: string },
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<ReminderRulesView> {
    if (!(REMINDER_RULE_KEYS as readonly string[]).includes(key)) {
      throw notificationNotFound('reminder rule');
    }
    const ruleKey = key as ReminderRuleKey;
    const reason = body.reason?.trim();
    if (ruleKey === 'session' && !reason) {
      throw invalidField('reason', 'required', 'Say why you are changing the session reminders.');
    }
    const current = await this.prisma.reminderRule.findUnique({
      where: { key: ruleKey },
      select: { settings: true },
    });
    const next = { ...resolveRule(ruleKey, current?.settings), ...body.settings };
    const problem = checkRule(ruleKey, next);
    if (problem?.problem === 'order') throw reminderOrder(problem.field);
    if (problem) {
      throw invalidField(
        `settings.${problem.field}`,
        'invalid',
        'Some settings are missing or invalid.',
      );
    }
    await this.prisma.reminderRule.upsert({
      where: { key: ruleKey },
      create: { key: ruleKey, settings: next, updatedById: admin.id },
      update: { settings: next, updatedById: admin.id },
    });
    this.settings.invalidate();
    await this.audit.record({
      action: AUDIT.rulesUpdated,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata: { rule: ruleKey, settings: next, ...(reason ? { reason } : {}) },
    });
    return this.get();
  }
}
