import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { appConfig } from '../../config/app.config';
import { PrismaService } from '../../database/prisma.service';
import type { GroupDigestJob } from '../../queues/jobs/notification-jobs';
import { NotificationsProducer } from '../../queues/producers/notifications.producer';
import type { DigestUpdate } from '../email/content/event-email-templates';
import { isInvalidAddress } from '../email/email-delivery-recorder';
import { EmailContentService } from '../email/email-content.service';
import { EmailService } from '../email/email.service';
import { findEntry, renderCopy } from './notification-catalogue';
import {
  DIGEST_MAX_ITEMS,
  digestDue,
  groupDigestOf,
  type GroupDigest,
} from './notification-choices';
import { NotificationContentService, timeZoneOf } from './notification-content.service';
import { channelAllowed } from './notification-preferences';
import { NotificationPreferencesService } from './notification-preferences.service';
import { NotificationSettingsStore } from './notification-settings.store';
import { localNow } from './scheduled-notices.rules';

const TEMPLATE = 'candidate.group-digest';
/** Notices about a group the person is no longer in: kept even though they aren't a member. */
const NOT_MEMBER_KEYS: ReadonlySet<string> = new Set([
  'group.invited',
  'group.removed',
  'group.deleted',
]);
const PERIOD_WORDS: Record<GroupDigestJob['period'], string> = {
  daily: 'since yesterday',
  weekly: 'this week',
  instant: 'recently',
};

interface HeldItem {
  readonly id: string;
  readonly key: string;
  readonly ref: Readonly<Record<string, string>>;
}

export type DigestOutcome =
  | { readonly status: 'sent'; readonly updates: number }
  | { readonly status: 'empty' | 'skipped' | 'failed'; readonly updates: 0 };

/**
 * Settings › Notifications › Email digest for study group updates. With "daily" or "weekly"
 * chosen, the worker holds each study group update email (never in-app or push) instead of
 * sending it, and the hourly run sends one digest at 08:00 in the person's time zone (UTC when
 * unknown), daily or on Mondays. Nothing is held while email is off for study groups. Going
 * back to "instant" sends what was held in the next hourly run, so nothing is lost.
 */
@Injectable()
export class GroupDigestService {
  private readonly logger = new Logger(GroupDigestService.name);
  private readonly webappUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly producer: NotificationsProducer,
    private readonly preferences: NotificationPreferencesService,
    private readonly settings: NotificationSettingsStore,
    private readonly content: NotificationContentService,
    private readonly emailContent: EmailContentService,
    private readonly mailer: EmailService,
    @Inject(appConfig.KEY) app: ConfigType<typeof appConfig>,
  ) {
    this.webappUrl = app.webappUrl.replace(/\/+$/, '');
  }

  /**
   * Holds a study group email for the person's digest. True when held (they chose daily or
   * weekly); false when it should be sent now. The caller already checked email is on.
   */
  async hold(userId: string, key: string, ref: Readonly<Record<string, string>>): Promise<boolean> {
    const { groupDigest } = await this.preferences.forDelivery(userId);
    if (groupDigest === 'instant') return false;
    await this.prisma.groupDigestItem.create({ data: { userId, key, ref: { ...ref } } });
    return true;
  }

  /** Hourly: queues a digest for everyone whose held updates are due now. */
  async queueDue(now: Date): Promise<number> {
    const holders = await this.prisma.groupDigestItem.groupBy({
      by: ['userId'],
      where: { createdAt: { lte: now } },
    });
    if (holders.length === 0) return 0;
    const userIds = holders.map((row) => row.userId);
    const [settings, onboarding] = await Promise.all([
      this.prisma.notificationSettings.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, groupDigest: true },
      }),
      this.prisma.candidateOnboarding.findMany({
        where: { userId: { in: userIds } },
        select: { userId: true, answers: true },
      }),
    ]);
    const digests = new Map(settings.map((row) => [row.userId, groupDigestOf(row.groupDigest)]));
    const zones = new Map(onboarding.map((row) => [row.userId, timeZoneOf(row.answers)]));
    let queued = 0;
    for (const userId of userIds) {
      const digest: GroupDigest = digests.get(userId) ?? 'instant';
      if (!digestDue(digest, localNow(now, zones.get(userId) ?? null))) continue;
      const ok = await this.producer.groupDigest({
        userId,
        until: now.toISOString(),
        period: digest,
      });
      if (ok) queued += 1;
    }
    return queued;
  }

  /**
   * Sends one digest of what was held up to `until`, then deletes it. Updates about groups
   * the person left, naming someone blocked either way, or turned off by an administrator
   * are left out; nothing is sent when none is left, the account isn't active or email is
   * now off for study groups (then what was held is discarded). A failed send throws so the
   * job is tried again, and nothing is deleted.
   */
  async send(
    userId: string,
    until: Date,
    period: GroupDigestJob['period'],
  ): Promise<DigestOutcome> {
    const rows = await this.prisma.groupDigestItem.findMany({
      where: { userId, createdAt: { lte: until } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true, key: true, ref: true },
    });
    if (rows.length === 0) return { status: 'empty', updates: 0 };
    const held: HeldItem[] = rows.map((row) => ({ id: row.id, key: row.key, ref: refOf(row.ref) }));
    const discard = () =>
      this.prisma.groupDigestItem.deleteMany({ where: { id: { in: held.map((i) => i.id) } } });

    const person = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { email: true, status: true, firstName: true },
    });
    const { groups } = await this.preferences.forDelivery(userId);
    if (person?.status !== 'ACTIVE' || !channelAllowed(groups, 'groups', 'email')) {
      await discard();
      return { status: 'skipped', updates: 0 };
    }
    const kept = await this.stillRelevant(userId, held);
    if (kept.length === 0) {
      await discard();
      return { status: 'skipped', updates: 0 };
    }
    const updates = await this.render(userId, kept.slice(0, DIGEST_MAX_ITEMS));
    const message = await this.emailContent.compose(TEMPLATE, person.email, {
      updateCount: `${kept.length} ${kept.length === 1 ? 'update' : 'updates'}`,
      period: PERIOD_WORDS[period],
      updates: JSON.stringify(updates),
      moreCount: String(Math.max(0, kept.length - DIGEST_MAX_ITEMS)),
      link: `${this.webappUrl}/groups`,
      firstName: person.firstName.trim(),
    });
    try {
      await this.mailer.send({
        ...message,
        tracking: { templateKey: TEMPLATE, userId, ref: { count: String(kept.length) } },
      });
    } catch (error: unknown) {
      if (!isInvalidAddress(error)) throw error;
      this.logger.warn('A study group digest went to an address that doesn’t exist');
      await discard();
      return { status: 'failed', updates: 0 };
    }
    await discard();
    return { status: 'sent', updates: kept.length };
  }

  /** Updates still worth telling: the group email is on, still a member, no block. */
  private async stillRelevant(userId: string, held: readonly HeldItem[]): Promise<HeldItem[]> {
    const groupIds = [...new Set(held.map((item) => item.ref.groupId).filter(isString))];
    const actorIds = [...new Set(held.map((item) => item.ref.actorId).filter(isString))];
    const [memberships, blocks] = await Promise.all([
      this.prisma.groupMember.findMany({
        where: { userId, groupId: { in: groupIds }, group: { deletedAt: null } },
        select: { groupId: true },
      }),
      actorIds.length === 0
        ? Promise.resolve([])
        : this.prisma.userBlock.findMany({
            where: {
              OR: [
                { blockerId: userId, blockedId: { in: actorIds } },
                { blockedId: userId, blockerId: { in: actorIds } },
              ],
            },
            select: { blockerId: true, blockedId: true },
          }),
    ]);
    const memberOf = new Set(memberships.map((row) => row.groupId));
    const blocked = new Set(blocks.flatMap((row) => [row.blockerId, row.blockedId]));
    const kept: HeldItem[] = [];
    for (const item of held) {
      const entry = findEntry(item.key);
      if (!entry || entry.group !== 'groups' || !entry.emailTemplate) continue;
      if (!(await this.settings.emailEnabled(entry.emailTemplate))) continue;
      const { groupId, actorId } = item.ref;
      if (!NOT_MEMBER_KEYS.has(item.key) && (!groupId || !memberOf.has(groupId))) continue;
      if (actorId && blocked.has(actorId)) continue;
      kept.push(item);
    }
    return kept;
  }

  /** Each update as its group, the in-app words (editable in admin Templates) and a link. */
  private async render(userId: string, items: readonly HeldItem[]): Promise<DigestUpdate[]> {
    const contentItems = items.map((item) => ({ key: item.key, userId, data: item.ref }));
    const lookups = await this.content.load(contentItems);
    const updates: DigestUpdate[] = [];
    for (const item of contentItems) {
      const entry = findEntry(item.key);
      if (!entry) continue;
      const { data } = this.content.fields(item, lookups);
      const template = await this.settings.template(entry.key, 'inApp');
      const copy = renderCopy(entry, template ?? { title: entry.name, body: '' }, data);
      updates.push({
        groupName: data.groupName ?? 'A study group',
        text: copy.body,
        link: data.link ?? `${this.webappUrl}/groups`,
      });
    }
    return updates;
  }
}

const isString = (value: unknown): value is string => typeof value === 'string' && value !== '';

function refOf(value: unknown): Readonly<Record<string, string>> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(
      (pair): pair is [string, string] => typeof pair[1] === 'string',
    ),
  );
}
