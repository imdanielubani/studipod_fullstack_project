import { Injectable, Logger } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { EMAIL_TEMPLATES, findTemplate } from '../../email/content/template-registry';
import type { TemplateDefinition } from '../../email/content/template-definition';
import { EmailContentService } from '../../email/email-content.service';
import { EmailService } from '../../email/email.service';
import {
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_FIELDS,
  checkTemplate,
  deliveryKeyForEmail,
  entryForEmail,
  findEntry,
  normalisePlaceholders,
  type CatalogueEntry,
} from '../../notifications/notification-catalogue';
import { NotificationSettingsStore } from '../../notifications/notification-settings.store';
import { PushSender } from '../../push-notifications/push-sender';
import {
  NOTIFICATIONS_AUDIT as AUDIT,
  NOTIFICATION_RULES as RULES,
  TEMPLATE_LIMITS,
  type NotificationChannel,
  type NotificationGroup,
  type TemplateChannel,
} from '../../notifications/notifications.constants';
import {
  alwaysOn,
  notificationNotFound,
  testEmailOnly,
  tooLong,
  unknownField,
} from '../../notifications/notifications.errors';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import {
  ACCOUNT_GROUP,
  ADMIN_SELECT,
  changedBy,
  daysAgo,
  maskAddress,
  type ChangedBy,
} from './admin-notifications.shared';
import { testNotSent } from '../emails/admin-emails.errors';

export interface TemplateSummary {
  readonly key: string;
  readonly channel: NotificationChannel;
  readonly name: string;
  readonly sentWhen: string;
  readonly group: NotificationGroup;
  readonly sentLast7Days: number;
  readonly updatedAt: string | null;
  readonly updatedBy: ChangedBy | null;
  readonly isEnabled: boolean;
  readonly isAlwaysOn: boolean;
}

export interface TemplateDetail extends TemplateSummary {
  readonly title: string;
  readonly body: string;
  readonly fields: readonly { key: string; label: string; example: string }[];
  readonly limits: { readonly title: number; readonly body: number };
}

export interface TemplatePage {
  readonly items: TemplateSummary[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  /** False while the API has no VAPID keys: push is skipped as not-set-up. */
  readonly pushAvailable: boolean;
}

export interface TemplatesQuery {
  readonly channel?: NotificationChannel;
  readonly search?: string;
  readonly page?: number;
  readonly pageSize?: number;
}

interface SavedRow {
  readonly isEnabled: boolean;
  readonly updatedAt: Date;
  readonly updatedBy: Parameters<typeof changedBy>[0];
}

type Target =
  | { readonly channel: TemplateChannel; readonly entry: CatalogueEntry }
  | { readonly channel: 'email'; readonly template: TemplateDefinition };

const CANDIDATE_EMAILS = EMAIL_TEMPLATES.filter((template) => template.audience === 'candidate');
const SENT_WINDOW_DAYS = 7;

/**
 * Settings › Notifications › Templates: push and in-app wording (published here), every
 * candidate email (wording stays in Email templates; only on and off here), and tests.
 */
@Injectable()
export class AdminNotificationTemplatesService {
  private readonly logger = new Logger(AdminNotificationTemplatesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: NotificationSettingsStore,
    private readonly emailContent: EmailContentService,
    private readonly mailer: EmailService,
    private readonly audit: AuditLogService,
    private readonly push: PushSender,
  ) {}

  async list(query: TemplatesQuery): Promise<TemplatePage> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? RULES.adminDefaultPageSize;
    const channels: readonly NotificationChannel[] = query.channel
      ? [query.channel]
      : ['email', 'push', 'inApp'];
    const [saved, switches, sent] = await Promise.all([
      this.savedTemplates(),
      this.savedSwitches(),
      this.sentLast7Days(),
    ]);
    const all: TemplateSummary[] = [];
    for (const channel of channels) {
      if (channel === 'email') {
        for (const template of CANDIDATE_EMAILS) {
          all.push(this.emailSummary(template, switches.get(template.key), sent));
        }
      } else {
        for (const entry of NOTIFICATION_CATALOGUE.filter((e) => e.channels.includes(channel))) {
          all.push(this.copySummary(entry, channel, saved.get(`${channel}:${entry.key}`), sent));
        }
      }
    }
    const needle = query.search?.trim().toLowerCase();
    const matching = needle
      ? all.filter(
          (item) =>
            item.name.toLowerCase().includes(needle) || item.key.toLowerCase().includes(needle),
        )
      : all;
    return {
      items: matching.slice((page - 1) * pageSize, page * pageSize),
      total: matching.length,
      page,
      pageSize,
      pushAvailable: this.push.isAvailable(),
    };
  }

  async detail(channel: string, key: string): Promise<TemplateDetail> {
    const target = this.target(channel, key);
    if (target.channel === 'email') throw notificationNotFound('push or in-app message');
    return this.copyDetail(target.entry, target.channel);
  }

  async publish(
    channel: string,
    key: string,
    body: { title: string; body: string; reason: string },
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<TemplateDetail> {
    const target = this.target(channel, key);
    if (target.channel === 'email') throw notificationNotFound('push or in-app message');
    const copy = {
      title: normalisePlaceholders(body.title.trim()),
      body: normalisePlaceholders(body.body.trim()),
    };
    const problem = checkTemplate(target.channel, copy);
    if (problem?.problem === 'unknown_field') throw unknownField(problem.field, problem.name);
    if (problem?.problem === 'too_long') throw tooLong(problem.field, problem.max);
    await this.prisma.notificationTemplate.upsert({
      where: { key_channel: { key: target.entry.key, channel: target.channel } },
      create: { key: target.entry.key, channel: target.channel, ...copy, updatedById: admin.id },
      update: { ...copy, updatedById: admin.id },
    });
    this.settings.invalidate();
    await this.record(AUDIT.templatePublished, admin, context, {
      key: target.entry.key,
      channel: target.channel,
      reason: body.reason,
    });
    return this.copyDetail(target.entry, target.channel);
  }

  /** Turns a push or in-app message, or a candidate email, off or on. */
  async setEnabled(
    channel: string,
    key: string,
    isEnabled: boolean,
    reason: string | undefined,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<TemplateSummary> {
    const target = this.target(channel, key);
    if (this.isAlwaysOn(target)) throw alwaysOn();
    if (target.channel === 'email') {
      await this.prisma.notificationSwitch.upsert({
        where: { channel_key: { channel: 'email', key: target.template.key } },
        create: { channel: 'email', key: target.template.key, isEnabled, updatedById: admin.id },
        update: { isEnabled, updatedById: admin.id },
      });
    } else {
      const current = await this.settings.template(target.entry.key, target.channel);
      const defaults = target.entry.defaults[target.channel] ?? { title: '', body: '' };
      await this.prisma.notificationTemplate.upsert({
        where: { key_channel: { key: target.entry.key, channel: target.channel } },
        create: {
          key: target.entry.key,
          channel: target.channel,
          title: current?.title ?? defaults.title,
          body: current?.body ?? defaults.body,
          isEnabled,
          updatedById: admin.id,
        },
        update: { isEnabled, updatedById: admin.id },
      });
    }
    this.settings.invalidate();
    await this.record(isEnabled ? AUDIT.turnedOn : AUDIT.turnedOff, admin, context, {
      key,
      channel: target.channel,
      ...(reason ? { reason } : {}),
    });
    return this.summaryOf(target);
  }

  /** Emails a test with sample details to the signed-in administrator. */
  async sendTest(
    channel: string,
    key: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
  ): Promise<{ sentTo: string }> {
    const target = this.target(channel, key);
    if (target.channel !== 'email') throw testEmailOnly();
    const email = await this.emailContent.preview(target.template);
    try {
      await this.mailer.send({
        to: admin.email,
        subject: `[Test] ${email.subject}`,
        html: email.html,
        text: email.text,
      });
    } catch (error: unknown) {
      this.logger.error(`Test email ${key} could not be sent: ${String(error)}`);
      throw testNotSent();
    }
    await this.record(AUDIT.testSent, admin, context, { key, channel: 'email' });
    return { sentTo: maskAddress(admin.email) };
  }

  private target(channel: string, key: string): Target {
    if (channel === 'email') {
      const template = findTemplate(key);
      if (!template || template.audience !== 'candidate') throw notificationNotFound();
      return { channel, template };
    }
    if (channel === 'push' || channel === 'inApp') {
      const entry = findEntry(key);
      if (!entry || !entry.channels.includes(channel)) throw notificationNotFound();
      return { channel, entry };
    }
    throw notificationNotFound();
  }

  /** Safety notices, and emails people need for their account (codes, links), stay on. */
  private isAlwaysOn(target: Target): boolean {
    if (target.channel !== 'email') return target.entry.isAlwaysOn;
    const entry = entryForEmail(target.template.key);
    return !entry || entry.isAlwaysOn;
  }

  private async summaryOf(target: Target): Promise<TemplateSummary> {
    const sent = await this.sentLast7Days();
    if (target.channel === 'email') {
      const row = await this.prisma.notificationSwitch.findUnique({
        where: { channel_key: { channel: 'email', key: target.template.key } },
        select: { isEnabled: true, updatedAt: true, updatedBy: { select: ADMIN_SELECT } },
      });
      return this.emailSummary(target.template, row ?? undefined, sent);
    }
    return this.copySummary(
      target.entry,
      target.channel,
      (await this.savedTemplates()).get(`${target.channel}:${target.entry.key}`),
      sent,
    );
  }

  private async copyDetail(
    entry: CatalogueEntry,
    channel: TemplateChannel,
  ): Promise<TemplateDetail> {
    const [saved, sent, current] = await Promise.all([
      this.savedTemplates(),
      this.sentLast7Days(),
      this.settings.template(entry.key, channel),
    ]);
    const row = saved.get(`${channel}:${entry.key}`);
    const defaults = entry.defaults[channel] ?? { title: entry.name, body: '' };
    return {
      ...this.copySummary(entry, channel, row, sent),
      title: row?.title ?? current?.title ?? defaults.title,
      body: row?.body ?? current?.body ?? defaults.body,
      fields: NOTIFICATION_FIELDS.map((field) => ({ ...field })),
      limits: TEMPLATE_LIMITS[channel],
    };
  }

  private copySummary(
    entry: CatalogueEntry,
    channel: TemplateChannel,
    row: (SavedRow & { title: string; body: string }) | undefined,
    sent: ReadonlyMap<string, number>,
  ): TemplateSummary {
    return {
      key: entry.key,
      channel,
      name: entry.name,
      sentWhen: entry.sentWhen,
      group: entry.group,
      sentLast7Days: sent.get(`${channel}:${entry.key}`) ?? 0,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: changedBy(row?.updatedBy),
      isEnabled: entry.isAlwaysOn || (row?.isEnabled ?? true),
      isAlwaysOn: entry.isAlwaysOn,
    };
  }

  private emailSummary(
    template: TemplateDefinition,
    row: SavedRow | undefined,
    sent: ReadonlyMap<string, number>,
  ): TemplateSummary {
    const entry = entryForEmail(template.key);
    const isAlwaysOn = !entry || entry.isAlwaysOn;
    return {
      key: template.key,
      channel: 'email',
      name: template.name,
      sentWhen: template.description,
      group: entry?.group ?? ACCOUNT_GROUP,
      sentLast7Days: sent.get(`email:${deliveryKeyForEmail(template.key)}`) ?? 0,
      updatedAt: row?.updatedAt.toISOString() ?? null,
      updatedBy: changedBy(row?.updatedBy),
      isEnabled: isAlwaysOn || (row?.isEnabled ?? true),
      isAlwaysOn,
    };
  }

  private async savedTemplates() {
    const rows = await this.prisma.notificationTemplate.findMany({
      select: {
        key: true,
        channel: true,
        title: true,
        body: true,
        isEnabled: true,
        updatedAt: true,
        updatedBy: { select: ADMIN_SELECT },
      },
    });
    return new Map(rows.map((row) => [`${row.channel}:${row.key}`, row]));
  }

  private async savedSwitches() {
    const rows = await this.prisma.notificationSwitch.findMany({
      where: { channel: 'email' },
      select: { key: true, isEnabled: true, updatedAt: true, updatedBy: { select: ADMIN_SELECT } },
    });
    return new Map(rows.map((row) => [row.key, row]));
  }

  /** Delivered in the last 7 days, by channel and delivery key. */
  private async sentLast7Days(): Promise<Map<string, number>> {
    const rows = await this.prisma.notificationDelivery.groupBy({
      by: ['channel', 'key'],
      where: { status: 'delivered', createdAt: { gte: daysAgo(SENT_WINDOW_DAYS) } },
      _count: { _all: true },
    });
    return new Map(rows.map((row) => [`${row.channel}:${row.key}`, row._count._all]));
  }

  private async record(
    action: string,
    admin: AuthenticatedAdministrator,
    context: RequestContext,
    metadata: Record<string, string>,
  ): Promise<void> {
    await this.audit.record({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: admin.id,
      email: admin.email,
      context,
      metadata,
    });
  }
}
