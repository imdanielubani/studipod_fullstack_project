import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { Prisma, type FeedCollectionStatus } from '../../../database/prisma/generated/client';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { normaliseCollectionTitle } from '../../feed/feed.constants';
import type { FeedChangeResponse, FeedChangeResult } from './admin-feed-actions.service';
import { AdminFeedChallengesService } from './admin-feed-challenges.service';
import {
  COLLECTION_INCLUDE,
  COLLECTION_POSTS_SELECT,
  collectionPostView,
  collectionView,
  type CollectionView,
} from './admin-feed-collection-views';
import { countTabs, daysAgo, overdueWhere, paging, personWhere } from './admin-feed-lists.service';
import { AdminFeedPeopleService } from './admin-feed-people.service';
import {
  AdminFeedRecorder,
  TOLD_EVERYWHERE,
  TOLD_IN_APP,
  type FeedNoticeKey,
  type PendingNotice,
} from './admin-feed-recorder.service';
import {
  ADMIN_SELECT,
  UNKNOWN_PERSON,
  historyOf,
  withoutOwnReports,
  type Paged,
} from './admin-feed-views';
import {
  COLLECTION_TABS,
  FEED_AUDIT as AUDIT,
  FEED_RULES as RULES,
  itemNumber,
  numberIn,
  type CollectionTab,
} from './admin-feed.constants';
import {
  feedAlreadyDecided,
  feedInvalidField,
  feedInvalidState,
  feedItemNotFound,
} from './admin-feed.errors';
import type { CollectionAction, CollectionsQueryDto } from './dto/admin-feed.dto';

export interface CollectionPage extends Paged<CollectionView, CollectionTab> {
  /** Every collection, before the tab and search. */
  readonly totalInArea: number;
  readonly stats: { thisWeek: number; reported: number; removed: number; overdue: number };
}

/** Payload of removing a collection, read back when the emailed code is confirmed. */
export interface CollectionCodePayload {
  readonly kind: 'collection';
  readonly id: string;
  readonly reason: string;
}

interface Target {
  readonly id: string;
  readonly number: string;
  readonly title: string;
  readonly status: FeedCollectionStatus;
  readonly ownerId: string;
  readonly openReports: number;
}

/** One status change on a collection. */
interface StatusRule {
  readonly from: FeedCollectionStatus;
  readonly to: FeedCollectionStatus;
  readonly verb: string;
  readonly history: string;
  readonly notice: FeedNoticeKey;
  readonly told: string;
  readonly closesReports: boolean;
  readonly blocked: string;
}

const REMOVE: StatusRule = {
  from: 'LIVE',
  to: 'REMOVED',
  verb: 'Removed',
  history: 'Removed',
  notice: 'feed.collection-removed',
  told: TOLD_EVERYWHERE,
  closesReports: true,
  blocked: 'Only live collections can be removed.',
};
const RESTORE: StatusRule = {
  from: 'REMOVED',
  to: 'LIVE',
  verb: 'Restored',
  history: 'Restored',
  notice: 'feed.collection-restored',
  told: TOLD_IN_APP,
  closesReports: false,
  blocked: 'This collection isn’t removed.',
};

const NEWEST = [{ createdAt: 'desc' }, { id: 'desc' }] as const;
const OPEN = { where: { resolvedAt: null }, select: { id: true } } as const;
const TITLE_TAKEN = 'They already have a collection with this name.';
const TITLE_TAKEN_SINCE =
  'They have made another collection with this name since. Rename this one first.';

/**
 * Profile collections in admin Feed: list, open and act on them. Collections show on
 * profiles at once; Feed Moderators only act after reports or when they find one. Removing
 * needs the emailed code, as removing a post does; dismissing, renaming and restoring don't.
 */
@Injectable()
export class AdminFeedCollectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: AdminFeedPeopleService,
    private readonly recorder: AdminFeedRecorder,
    private readonly challenges: AdminFeedChallengesService,
  ) {}

  // ─── Reading ───────────────────────────────────────────────────────────────────────────

  async list(query: CollectionsQueryDto): Promise<CollectionPage> {
    const now = new Date();
    const filtered = collectionSearch(query.q);
    const tabs: Record<CollectionTab, Prisma.FeedCollectionWhereInput> = {
      all: {},
      reported: { reports: { some: {} } },
      removed: { status: 'REMOVED' },
    };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const count = (where: Prisma.FeedCollectionWhereInput) =>
      this.prisma.feedCollection.count({ where });
    const [counts, records, totalInArea, thisWeek, reported, removed, overdue] = await Promise.all([
      countTabs(COLLECTION_TABS, (key) => count({ AND: [filtered, tabs[key]] })),
      this.prisma.feedCollection.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: COLLECTION_INCLUDE,
        orderBy: [...NEWEST],
        skip,
        take: pageSize,
      }),
      count({}),
      count({ createdAt: { gte: daysAgo(7, now) } }),
      count(tabs.reported),
      count(tabs.removed),
      count(overdueWhere(now)),
    ]);
    const people = await this.people.load(records.map((record) => record.ownerId));
    return {
      items: records.map((record) =>
        collectionView(
          record,
          withoutOwnReports(people.get(record.ownerId) ?? UNKNOWN_PERSON, record.reports.length),
          now,
        ),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { thisWeek, reported, removed, overdue },
    };
  }

  /** One collection with its posts, reports and history. */
  async item(id: string): Promise<CollectionView> {
    const record = isUuid(id)
      ? await this.prisma.feedCollection.findUnique({ where: { id }, include: COLLECTION_INCLUDE })
      : null;
    if (!record) throw collectionNotFound();
    const [owner, posts, activity] = await Promise.all([
      this.people.one(record.ownerId),
      this.prisma.feedCollectionPost.findMany({
        where: { collectionId: record.id },
        orderBy: [{ position: 'asc' }, { addedAt: 'asc' }],
        select: COLLECTION_POSTS_SELECT,
      }),
      this.prisma.feedActivity.findMany({
        where: { itemId: record.id },
        orderBy: { createdAt: 'asc' },
        select: {
          createdAt: true,
          historyWord: true,
          historyDetail: true,
          reason: true,
          administrator: { select: ADMIN_SELECT },
        },
      }),
    ]);
    return collectionView(
      record,
      withoutOwnReports(owner, record.reports.length),
      new Date(),
      posts.map(collectionPostView),
      historyOf('Collection', record.createdAt, record.reports, activity),
    );
  }

  // ─── Changing ──────────────────────────────────────────────────────────────────────────

  async act(
    admin: AuthenticatedAdministrator,
    id: string,
    action: CollectionAction,
    input: { readonly reason: string; readonly title?: string },
    context: RequestContext,
  ): Promise<FeedChangeResponse> {
    const target = await this.target(id);
    requireReason(input.reason);
    switch (action) {
      case 'dismiss':
        return this.dismiss(admin, target, input.reason, context);
      case 'rename':
        return this.rename(admin, target, input.title ?? '', input.reason, context);
      case 'restore':
        return this.setStatus(admin, target, RESTORE, input.reason, false, context);
      case 'remove': {
        if (target.status !== REMOVE.from) throw feedInvalidState(REMOVE.blocked);
        const payload: CollectionCodePayload = {
          kind: 'collection',
          id: target.id,
          reason: input.reason,
        };
        return {
          challenge: await this.challenges.start(
            admin,
            'REMOVE',
            { ...payload },
            `removing ${target.number}`,
            context,
          ),
        };
      }
    }
  }

  /** Removes the collection once the emailed code is confirmed. */
  async confirmed(
    admin: AuthenticatedAdministrator,
    payload: CollectionCodePayload,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const target = await this.target(payload.id);
    requireReason(payload.reason);
    return this.setStatus(admin, target, REMOVE, payload.reason, true, context);
  }

  private async dismiss(
    admin: AuthenticatedAdministrator,
    target: Target,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    if (target.status !== 'LIVE' || target.openReports === 0) throw feedAlreadyDecided();
    const now = new Date();
    const { activityId, reporters } = await this.prisma.$transaction(async (tx) => {
      const reporters = await this.recorder.resolveReports(tx, { collectionId: target.id }, now);
      if (reporters.length === 0) throw feedAlreadyDecided();
      const activityId = await this.recorder.log(tx, admin, {
        ...this.entry(target, 'Dismissed reports', reason),
        told: null,
        confirmedWithCode: false,
        historyWord: 'Reports dismissed',
        historyDetail: reason,
      });
      return { activityId, reporters };
    });
    await this.recorder.finish(
      admin,
      context,
      AUDIT.changed,
      { item: target.number, action: 'Dismissed reports' },
      [{ key: 'feed.report-reviewed', userIds: reporters, ref: { feedActivityId: activityId } }],
    );
    return { area: 'collections', id: target.id };
  }

  /**
   * A neutral name instead of the reported one. Ends the open reports. The owner is told in
   * the app while it is live; a removed one can be renamed before it is restored.
   */
  private async rename(
    admin: AuthenticatedAdministrator,
    target: Target,
    rawTitle: string,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    const title = normaliseCollectionTitle(rawTitle);
    if (title.length === 0) {
      throw feedInvalidField('title', 'required', 'Enter the new name before you continue.');
    }
    if (title.toLowerCase() === target.title.toLowerCase()) {
      throw feedInvalidField('title', 'unchanged', 'Enter a name that is different from now.');
    }
    if (target.status === 'LIVE') await this.assertTitleFree(target, title, TITLE_TAKEN);
    const isLive = target.status === 'LIVE';
    const now = new Date();
    const { activityId, reporters } = await this.titleSaving(TITLE_TAKEN, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.feedCollection.updateMany({
          where: { id: target.id, status: target.status },
          data: { title, updatedAt: now },
        });
        if (count === 0) throw feedInvalidState('This collection changed. Open it again.');
        const reporters = await this.recorder.resolveReports(tx, { collectionId: target.id }, now);
        const activityId = await this.recorder.log(tx, admin, {
          ...this.entry(target, 'Renamed collection', reason),
          detail: `To “${title}”`.slice(0, 160),
          told: isLive ? TOLD_IN_APP : null,
          confirmedWithCode: false,
          historyWord: 'Renamed',
          historyDetail: `From “${target.title}” to “${title}”. ${reason}`,
        });
        return { activityId, reporters };
      }),
    );
    const ref = { feedActivityId: activityId };
    const notices: PendingNotice[] = [{ key: 'feed.report-reviewed', userIds: reporters, ref }];
    if (isLive) {
      notices.push({ key: 'feed.collection-renamed', userIds: [target.ownerId], ref });
    }
    await this.recorder.finish(
      admin,
      context,
      AUDIT.changed,
      { item: target.number, action: 'Renamed collection' },
      notices,
    );
    return { area: 'collections', id: target.id };
  }

  /** Remove (after the code) or restore, only from the status the rule starts from. */
  private async setStatus(
    admin: AuthenticatedAdministrator,
    target: Target,
    rule: StatusRule,
    reason: string,
    withCode: boolean,
    context: RequestContext,
  ): Promise<FeedChangeResult> {
    if (target.status !== rule.from) throw feedInvalidState(rule.blocked);
    if (rule.to === 'LIVE') await this.assertTitleFree(target, target.title, TITLE_TAKEN_SINCE);
    const now = new Date();
    const moderation =
      rule.to === 'REMOVED'
        ? { moderatedById: admin.id, moderatedAt: now, moderationReason: reason }
        : { moderatedById: null, moderatedAt: null, moderationReason: null };
    const action = `${rule.verb} collection`;
    const { activityId, reporters } = await this.titleSaving(TITLE_TAKEN_SINCE, () =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.feedCollection.updateMany({
          where: { id: target.id, status: rule.from },
          data: { status: rule.to, ...moderation },
        });
        if (count === 0) throw feedInvalidState(rule.blocked);
        const reporters = rule.closesReports
          ? await this.recorder.resolveReports(tx, { collectionId: target.id }, now)
          : [];
        const activityId = await this.recorder.log(tx, admin, {
          ...this.entry(target, action, reason),
          told: rule.told,
          confirmedWithCode: withCode,
          historyWord: rule.history,
          historyDetail: reason,
        });
        return { activityId, reporters };
      }),
    );
    const ref = { feedActivityId: activityId };
    await this.recorder.finish(admin, context, AUDIT.changed, { item: target.number, action }, [
      { key: rule.notice, userIds: [target.ownerId], ref },
      { key: 'feed.report-reviewed', userIds: reporters, ref },
    ]);
    return { area: 'collections', id: target.id };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────────────────

  private entry(target: Target, action: string, reason: string) {
    return {
      area: 'COLLECTIONS' as const,
      action,
      target: target.number,
      itemId: target.id,
      personId: target.ownerId,
      reason,
    };
  }

  private async target(id: string): Promise<Target> {
    if (!isUuid(id)) throw collectionNotFound();
    const row = await this.prisma.feedCollection.findUnique({
      where: { id },
      select: { id: true, number: true, title: true, status: true, ownerId: true, reports: OPEN },
    });
    if (!row) throw collectionNotFound();
    return {
      id: row.id,
      number: itemNumber('COLLECTION', row.number),
      title: row.title,
      status: row.status,
      ownerId: row.ownerId,
      openReports: row.reports.length,
    };
  }

  /** Titles are unique among the owner's live collections, whatever the case (citext). */
  private async assertTitleFree(target: Target, title: string, message: string): Promise<void> {
    const taken = await this.prisma.feedCollection.count({
      where: { ownerId: target.ownerId, title, status: 'LIVE', id: { not: target.id } },
    });
    if (taken > 0) throw feedInvalidState(message);
  }

  /** The owner saving the same name at the same moment: told as a taken name. */
  private async titleSaving<T>(message: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw feedInvalidState(message);
      }
      throw error;
    }
  }
}

const collectionNotFound = () => feedItemNotFound('We couldn’t find this collection.');

function requireReason(reason: string): void {
  if (reason.trim().length < RULES.reasonMin) {
    throw feedInvalidField('reason', 'required', 'Enter a reason before you continue.');
  }
}

function collectionSearch(q: string | undefined): Prisma.FeedCollectionWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const number = numberIn(term);
  return {
    OR: [
      { title: { contains: term, mode: 'insensitive' } },
      { owner: personWhere(term) },
      ...(number !== null ? [{ number }] : []),
    ],
  };
}
