import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { PushSender } from '../push-notifications/push-sender';
import {
  groupDigestOf,
  keptReminderTimes,
  offeredReminders,
  remindersOffAfter,
  type GroupDigest,
} from './notification-choices';
import {
  defaultEmail,
  LOCKED_GROUPS,
  quietHoursOf,
  resolveGroups,
  type GroupPreference,
  type QuietHours,
} from './notification-preferences';
import { NotificationSettingsStore } from './notification-settings.store';
import { NOTIFICATION_RULES as RULES, type NotificationGroup } from './notifications.constants';
import { invalidField } from './notifications.errors';

export interface PreferencesView {
  readonly groups: GroupPreference[];
  readonly quietHours: QuietHours | null;
  readonly push: { readonly isAvailable: boolean; readonly publicKey: string | null };
  /** Minutes before a booked session the person gets a reminder, largest first. */
  readonly reminderTimes: number[];
  /** The lead times the reminder rules send now, largest first. */
  readonly availableReminderTimes: number[];
  readonly groupDigest: GroupDigest;
}

export interface PreferencesChange {
  readonly groups?: readonly { group: NotificationGroup; email?: boolean; push?: boolean }[];
  readonly quietHours?: QuietHours | null;
  /** Minutes before a session; each one offered now. Empty: no session reminders. */
  readonly reminderTimes?: readonly number[];
  readonly groupDigest?: GroupDigest;
}

/** What the worker needs to decide whether and when to send. */
export interface DeliveryPreferences {
  readonly groups: GroupPreference[];
  readonly quietHours: QuietHours | null;
  /** Session reminders turned off: "first", "second" and/or "roomOpen". */
  readonly remindersOff: readonly string[];
  readonly groupDigest: GroupDigest;
}

/**
 * Settings › Notifications: email and push per group, quiet hours, which session reminders
 * come and whether group update emails come one by one or in a daily or weekly digest.
 */
@Injectable()
export class NotificationPreferencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushSender,
    private readonly settings: NotificationSettingsStore,
  ) {}

  async get(userId: string): Promise<PreferencesView> {
    const [{ groups, quietHours, remindersOff, groupDigest }, offered] = await Promise.all([
      this.forDelivery(userId),
      this.offered(),
    ]);
    return {
      groups,
      quietHours,
      push: { isAvailable: this.push.isAvailable(), publicKey: this.push.publicKey() },
      reminderTimes: keptReminderTimes(offered, remindersOff),
      availableReminderTimes: offered.map((item) => item.minutes),
      groupDigest,
    };
  }

  async update(userId: string, change: PreferencesChange): Promise<PreferencesView> {
    for (const item of change.groups ?? []) {
      if (LOCKED_GROUPS.has(item.group)) {
        throw invalidField('groups', 'locked', 'Account and safety notices can’t be turned off.');
      }
    }
    if (change.quietHours && change.quietHours.start === change.quietHours.end) {
      throw invalidField('quietHours', 'same', 'Quiet hours need a different start and end.');
    }
    const remindersOff = await this.remindersOffFor(userId, change.reminderTimes);
    await this.prisma.$transaction(async (tx) => {
      for (const item of change.groups ?? []) {
        await tx.notificationPreference.upsert({
          where: { userId_group: { userId, group: item.group } },
          create: {
            userId,
            group: item.group,
            email: item.email ?? defaultEmail(item.group),
            push: item.push ?? true,
          },
          update: {
            ...(item.email === undefined ? {} : { email: item.email }),
            ...(item.push === undefined ? {} : { push: item.push }),
          },
        });
      }
      const saved = {
        ...(change.quietHours === undefined
          ? {}
          : {
              quietStart: change.quietHours?.start ?? null,
              quietEnd: change.quietHours?.end ?? null,
            }),
        ...(remindersOff === undefined ? {} : { remindersOff }),
        ...(change.groupDigest === undefined ? {} : { groupDigest: change.groupDigest }),
      };
      if (Object.keys(saved).length > 0) {
        await tx.notificationSettings.upsert({
          where: { userId },
          create: { userId, ...saved },
          update: saved,
        });
      }
    });
    return this.get(userId);
  }

  async forDelivery(userId: string): Promise<DeliveryPreferences> {
    const [rows, settings] = await Promise.all([
      this.prisma.notificationPreference.findMany({
        where: { userId },
        select: { group: true, email: true, push: true },
      }),
      this.prisma.notificationSettings.findUnique({
        where: { userId },
        select: { quietStart: true, quietEnd: true, remindersOff: true, groupDigest: true },
      }),
    ]);
    return {
      groups: resolveGroups(rows),
      quietHours: quietHoursOf(settings),
      remindersOff: settings?.remindersOff ?? [],
      groupDigest: groupDigestOf(settings?.groupDigest),
    };
  }

  /** The session reminders the administrator's rules send now. */
  private async offered() {
    return offeredReminders((await this.settings.rules()).session, RULES.roomOpenBeforeMs);
  }

  /** The reminders to save as off, or undefined when the change doesn't touch them. */
  private async remindersOffFor(
    userId: string,
    minutes: readonly number[] | undefined,
  ): Promise<string[] | undefined> {
    if (minutes === undefined) return undefined;
    const [offered, saved] = await Promise.all([
      this.offered(),
      this.prisma.notificationSettings.findUnique({
        where: { userId },
        select: { remindersOff: true },
      }),
    ]);
    const off = remindersOffAfter(offered, minutes, saved?.remindersOff ?? []);
    if (!off) {
      throw invalidField(
        'reminderTimes',
        'not_offered',
        'Choose from the reminder times StudiPod sends.',
      );
    }
    return off;
  }
}
