import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import type { FeedStoryStatus, Prisma } from '../../../database/prisma/generated/client';
import { ObjectStorage } from '../../../integrations/cloudflare-r2/object-storage';
import { isUuid } from '../../authentication/admin/account/uuid';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { posterContentType } from '../../file-storage/feed-media';
import type { FeedChangeResponse, FeedChangeResult } from './admin-feed-actions.service';
import { AdminFeedChallengesService } from './admin-feed-challenges.service';
import { countTabs, daysAgo, overdueWhere, paging, personWhere } from './admin-feed-lists.service';
import { AdminFeedPeopleService } from './admin-feed-people.service';
import {
  AdminFeedRecorder,
  TOLD_EVERYWHERE,
  TOLD_IN_APP,
  type FeedNoticeKey,
} from './admin-feed-recorder.service';
import {
  STORY_INCLUDE,
  storyView,
  type StoryFilesView,
  type StoryRecord,
  type StoryView,
} from './admin-feed-story-views';
import {
  ADMIN_SELECT,
  UNKNOWN_PERSON,
  historyOf,
  withoutOwnReports,
  type Paged,
} from './admin-feed-views';
import {
  FEED_AUDIT as AUDIT,
  FEED_RULES as RULES,
  STORY_TABS,
  itemNumber,
  numberIn,
  type StoryTab,
} from './admin-feed.constants';
import {
  feedAlreadyDecided,
  feedInvalidField,
  feedInvalidState,
  feedItemNotFound,
} from './admin-feed.errors';
import type { StoriesQueryDto, StoryAction } from './dto/admin-feed.dto';

export interface StoryPage extends Paged<StoryView, StoryTab> {
  /** Every story admin Feed still holds, before the tab and search. */
  readonly totalInArea: number;
  readonly stats: { today: number; reported: number; removed: number; overdue: number };
}

/** Payload of removing a story, read back when the emailed code is confirmed. */
export interface StoryCodePayload {
  readonly kind: 'story';
  readonly id: string;
  readonly reason: string;
}

interface Target {
  readonly id: string;
  readonly number: string;
  readonly status: FeedStoryStatus;
  readonly ownerId: string;
  readonly expiresAt: Date;
  readonly openReports: number;
}

/** One status change on a story. */
interface StatusRule {
  readonly from: FeedStoryStatus;
  readonly to: FeedStoryStatus;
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
  notice: 'feed.removed',
  told: TOLD_EVERYWHERE,
  closesReports: true,
  blocked: 'Only live stories can be removed.',
};
const RESTORE: StatusRule = {
  from: 'REMOVED',
  to: 'LIVE',
  verb: 'Restored',
  history: 'Restored',
  notice: 'feed.restored',
  told: TOLD_IN_APP,
  closesReports: false,
  blocked: 'This story isn’t removed.',
};

const NEWEST = [{ createdAt: 'desc' }, { id: 'desc' }] as const;
const OPEN = { where: { resolvedAt: null }, select: { id: true } } as const;
const EXPIRED = 'This story ran out, so nobody can see it any more.';

/**
 * Stories in admin Feed: list, open and act on them. Stories show to the owner's study
 * partners at once for 24 hours; Feed Moderators only act after reports or when they find
 * one. Removing needs the emailed code, as removing a post does; dismissing and restoring
 * don't. Stories that ran out stay here while reports wait (up to 7 days), then the hourly
 * sweep deletes them.
 */
@Injectable()
export class AdminFeedStoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly people: AdminFeedPeopleService,
    private readonly recorder: AdminFeedRecorder,
    private readonly challenges: AdminFeedChallengesService,
  ) {}

  // ─── Reading ───────────────────────────────────────────────────────────────────────────

  async list(query: StoriesQueryDto): Promise<StoryPage> {
    const now = new Date();
    const filtered = storySearch(query.q);
    const tabs: Record<StoryTab, Prisma.FeedStoryWhereInput> = {
      all: {},
      reported: { reports: { some: {} } },
      removed: { status: 'REMOVED' },
    };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const count = (where: Prisma.FeedStoryWhereInput) => this.prisma.feedStory.count({ where });
    const [counts, records, totalInArea, today, reported, removed, overdue] = await Promise.all([
      countTabs(STORY_TABS, (key) => count({ AND: [filtered, tabs[key]] })),
      this.prisma.feedStory.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: STORY_INCLUDE,
        orderBy: [...NEWEST],
        skip,
        take: pageSize,
      }),
      count({}),
      count({ createdAt: { gte: daysAgo(1, now) } }),
      count(tabs.reported),
      count(tabs.removed),
      count(overdueWhere(now)),
    ]);
    const [people, files] = await Promise.all([
      this.people.load(records.map((record) => record.ownerId)),
      Promise.all(records.map((record) => this.files(record, now))),
    ]);
    return {
      items: records.map((record, index) =>
        storyView(
          record,
          withoutOwnReports(people.get(record.ownerId) ?? UNKNOWN_PERSON, record.reports.length),
          files[index]!,
          now,
        ),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { today, reported, removed, overdue },
    };
  }

  /** One story with its photo or video, reports and history. */
  async item(id: string): Promise<StoryView> {
    const record = isUuid(id)
      ? await this.prisma.feedStory.findUnique({ where: { id }, include: STORY_INCLUDE })
      : null;
    if (!record) throw storyNotFound();
    const now = new Date();
    const [owner, files, activity] = await Promise.all([
      this.people.one(record.ownerId),
      this.files(record, now),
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
    return storyView(
      record,
      withoutOwnReports(owner, record.reports.length),
      files,
      now,
      historyOf('Story', record.createdAt, record.reports, activity),
    );
  }

  // ─── Changing ──────────────────────────────────────────────────────────────────────────

  async act(
    admin: AuthenticatedAdministrator,
    id: string,
    action: StoryAction,
    reason: string,
    context: RequestContext,
  ): Promise<FeedChangeResponse> {
    const target = await this.target(id);
    requireReason(reason);
    switch (action) {
      case 'dismiss':
        return this.dismiss(admin, target, reason, context);
      case 'restore':
        return this.setStatus(admin, target, RESTORE, reason, false, context);
      case 'remove': {
        if (target.status !== REMOVE.from) throw feedInvalidState(REMOVE.blocked);
        const payload: StoryCodePayload = { kind: 'story', id: target.id, reason };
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

  /** Removes the story once the emailed code is confirmed. */
  async confirmed(
    admin: AuthenticatedAdministrator,
    payload: StoryCodePayload,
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
      const reporters = await this.recorder.resolveReports(tx, { storyId: target.id }, now);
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
    return { area: 'stories', id: target.id };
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
    const now = new Date();
    // Bringing back a story that ran out would show nothing: refuse it plainly.
    if (rule.to === 'LIVE' && target.expiresAt.getTime() <= now.getTime()) {
      throw feedInvalidState(EXPIRED);
    }
    const moderation =
      rule.to === 'REMOVED'
        ? { moderatedById: admin.id, moderatedAt: now, moderationReason: reason }
        : { moderatedById: null, moderatedAt: null, moderationReason: null };
    const action = `${rule.verb} story`;
    const { activityId, reporters } = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.feedStory.updateMany({
        where: { id: target.id, status: rule.from },
        data: { status: rule.to, ...moderation },
      });
      if (count === 0) throw feedInvalidState(rule.blocked);
      const reporters = rule.closesReports
        ? await this.recorder.resolveReports(tx, { storyId: target.id }, now)
        : [];
      const activityId = await this.recorder.log(tx, admin, {
        ...this.entry(target, action, reason),
        told: rule.told,
        confirmedWithCode: withCode,
        historyWord: rule.history,
        historyDetail: reason,
      });
      return { activityId, reporters };
    });
    const ref = { feedActivityId: activityId };
    await this.recorder.finish(admin, context, AUDIT.changed, { item: target.number, action }, [
      { key: rule.notice, userIds: [target.ownerId], ref },
      { key: 'feed.report-reviewed', userIds: reporters, ref },
    ]);
    return { area: 'stories', id: target.id };
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────────────────

  private entry(target: Target, action: string, reason: string) {
    return {
      area: 'STORIES' as const,
      action,
      target: target.number,
      itemId: target.id,
      personId: target.ownerId,
      reason,
    };
  }

  private async target(id: string): Promise<Target> {
    if (!isUuid(id)) throw storyNotFound();
    const row = await this.prisma.feedStory.findUnique({
      where: { id },
      select: {
        id: true,
        number: true,
        status: true,
        ownerId: true,
        expiresAt: true,
        reports: OPEN,
      },
    });
    if (!row) throw storyNotFound();
    return {
      id: row.id,
      number: itemNumber('STORY', row.number),
      status: row.status,
      ownerId: row.ownerId,
      expiresAt: row.expiresAt,
      openReports: row.reports.length,
    };
  }

  private async files(record: StoryRecord, now: Date): Promise<StoryFilesView> {
    if (!this.storage.isPrivateConfigured()) return { url: null, posterUrl: null };
    const [url, posterUrl] = await Promise.all([
      this.storage.signedPrivateViewUrl(record.fileKey, record.contentType, now),
      record.posterKey
        ? this.storage.signedPrivateViewUrl(
            record.posterKey,
            posterContentType(record.posterKey),
            now,
          )
        : Promise.resolve(null),
    ]);
    return { url, posterUrl };
  }
}

const storyNotFound = () => feedItemNotFound('We couldn’t find this story.');

function requireReason(reason: string): void {
  if (reason.trim().length < RULES.reasonMin) {
    throw feedInvalidField('reason', 'required', 'Enter a reason before you continue.');
  }
}

function storySearch(q: string | undefined): Prisma.FeedStoryWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const number = numberIn(term);
  return {
    OR: [
      { text: { contains: term, mode: 'insensitive' } },
      { owner: personWhere(term) },
      ...(number !== null ? [{ number }] : []),
    ],
  };
}
