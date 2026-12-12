import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { findEntry, type TemplateCopy } from './notification-catalogue';
import type { TemplateChannel } from './notifications.constants';
import {
  REMINDER_RULE_KEYS,
  REMINDER_RULE_DEFAULTS,
  resolveRule,
  type ReminderRules,
} from './reminder-rules';

/** How long saved templates, switches and rules are reused before reading them again. */
const CACHE_MS = 30_000;

export interface ResolvedTemplate extends TemplateCopy {
  readonly isEnabled: boolean;
}

interface Snapshot {
  readonly templates: ReadonlyMap<string, { title: string; body: string; isEnabled: boolean }>;
  readonly switches: ReadonlyMap<string, boolean>;
  readonly rules: ReminderRules;
  readonly at: number;
}

const templateId = (key: string, channel: string) => `${channel}:${key}`;

/**
 * What administrators changed in Notifications: published push and in-app words, messages
 * turned off and the reminder rules. Cached for 30 seconds; when the database can't be read,
 * the defaults (everything on) are used so safety messages still go out.
 */
@Injectable()
export class NotificationSettingsStore {
  private readonly logger = new Logger(NotificationSettingsStore.name);
  private snapshot: Snapshot | null = null;

  constructor(private readonly prisma: PrismaService) {}

  invalidate(): void {
    this.snapshot = null;
  }

  /** The words and on/off state of a push or in-app template (defaults when nothing saved). */
  async template(key: string, channel: TemplateChannel): Promise<ResolvedTemplate | null> {
    const entry = findEntry(key);
    const defaults = entry?.defaults[channel];
    if (!entry || !defaults) return null;
    const saved = (await this.load()).templates.get(templateId(key, channel));
    return {
      title: saved?.title ?? defaults.title,
      body: saved?.body ?? defaults.body,
      isEnabled: entry.isAlwaysOn || (saved?.isEnabled ?? true),
    };
  }

  /** Whether an email that isn't always on is turned on. */
  async emailEnabled(templateKey: string): Promise<boolean> {
    return (await this.load()).switches.get(templateId(templateKey, 'email')) ?? true;
  }

  async rules(): Promise<ReminderRules> {
    return (await this.load()).rules;
  }

  private async load(): Promise<Snapshot> {
    const cached = this.snapshot;
    if (cached && Date.now() - cached.at < CACHE_MS) return cached;
    try {
      const [templates, switches, rules] = await Promise.all([
        this.prisma.notificationTemplate.findMany({
          select: { key: true, channel: true, title: true, body: true, isEnabled: true },
        }),
        this.prisma.notificationSwitch.findMany({
          select: { key: true, channel: true, isEnabled: true },
        }),
        this.prisma.reminderRule.findMany({ select: { key: true, settings: true } }),
      ]);
      const savedRules = new Map(rules.map((row) => [row.key, row.settings]));
      const snapshot: Snapshot = {
        templates: new Map(templates.map((row) => [templateId(row.key, row.channel), row])),
        switches: new Map(switches.map((row) => [templateId(row.key, row.channel), row.isEnabled])),
        rules: Object.fromEntries(
          REMINDER_RULE_KEYS.map((key) => [key, resolveRule(key, savedRules.get(key))]),
        ) as unknown as ReminderRules,
        at: Date.now(),
      };
      this.snapshot = snapshot;
      return snapshot;
    } catch (error: unknown) {
      this.logger.error(
        `Notification settings could not be read; using defaults: ${String(error)}`,
      );
      return (
        cached ?? {
          templates: new Map(),
          switches: new Map(),
          rules: REMINDER_RULE_DEFAULTS,
          at: 0,
        }
      );
    }
  }
}
