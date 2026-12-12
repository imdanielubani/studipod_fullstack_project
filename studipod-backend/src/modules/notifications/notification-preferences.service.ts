import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { PushSender } from '../push-notifications/push-sender';
import {
  LOCKED_GROUPS,
  quietHoursOf,
  resolveGroups,
  type GroupPreference,
  type QuietHours,
} from './notification-preferences';
import type { NotificationGroup } from './notifications.constants';
import { invalidField } from './notifications.errors';

export interface PreferencesView {
  readonly groups: GroupPreference[];
  readonly quietHours: QuietHours | null;
  readonly push: { readonly isAvailable: boolean; readonly publicKey: string | null };
}

export interface PreferencesChange {
  readonly groups?: readonly { group: NotificationGroup; email?: boolean; push?: boolean }[];
  readonly quietHours?: QuietHours | null;
}

/** What the worker needs to decide whether and when to send. */
export interface DeliveryPreferences {
  readonly groups: GroupPreference[];
  readonly quietHours: QuietHours | null;
}

/** Settings › Notifications: email and push per group, and quiet hours. */
@Injectable()
export class NotificationPreferencesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushSender,
  ) {}

  async get(userId: string): Promise<PreferencesView> {
    const { groups, quietHours } = await this.forDelivery(userId);
    return {
      groups,
      quietHours,
      push: { isAvailable: this.push.isAvailable(), publicKey: this.push.publicKey() },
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
    await this.prisma.$transaction(async (tx) => {
      for (const item of change.groups ?? []) {
        await tx.notificationPreference.upsert({
          where: { userId_group: { userId, group: item.group } },
          create: {
            userId,
            group: item.group,
            email: item.email ?? true,
            push: item.push ?? true,
          },
          update: {
            ...(item.email === undefined ? {} : { email: item.email }),
            ...(item.push === undefined ? {} : { push: item.push }),
          },
        });
      }
      if (change.quietHours !== undefined) {
        const quiet = {
          quietStart: change.quietHours?.start ?? null,
          quietEnd: change.quietHours?.end ?? null,
        };
        await tx.notificationSettings.upsert({
          where: { userId },
          create: { userId, ...quiet },
          update: quiet,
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
        select: { quietStart: true, quietEnd: true },
      }),
    ]);
    return { groups: resolveGroups(rows), quietHours: quietHoursOf(settings) };
  }
}
