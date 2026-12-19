import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../database/prisma.service';
import type { Prisma } from '../../../database/prisma/generated/client';
import { AdminFeedMediaService } from './admin-feed-media.service';
import { AdminFeedPeopleService } from './admin-feed-people.service';
import {
  ACCESS_TABS,
  ACTIVITY_TABS,
  COMMENT_TABS,
  CONTENT_TABS,
  ENDS_DAYS,
  FEED_RULES as RULES,
  PHOTO_TABS,
  POSTED_DAYS,
  WHEN_DAYS,
  numberIn,
  type AccessTab,
  type ActivityTab,
  type CommentTab,
  type ContentTab,
  type EndsRange,
  type PhotoTab,
  type PostedRange,
} from './admin-feed.constants';
import {
  ACTIVITY_INCLUDE,
  COMMENT_INCLUDE,
  CONTENT_INCLUDE,
  PAUSE_INCLUDE,
  PHOTO_INCLUDE,
  UNKNOWN_PERSON,
  accessView,
  activityView,
  commentView,
  contentView,
  photoView,
  withoutOwnReports,
  type AccessView,
  type ActivityView,
  type CommentView,
  type ContentView,
  type Paged,
  type PhotoView,
} from './admin-feed-views';
import type {
  AccessQueryDto,
  ActivityQueryDto,
  CommentsQueryDto,
  ContentQueryDto,
  PhotosQueryDto,
} from './dto/admin-feed.dto';

export interface ContentPage extends Paged<ContentView, ContentTab> {
  /** Every post (or reel), before the tab, search and filters. */
  readonly totalInArea: number;
  readonly stats: { thisWeek: number; reported: number; overdue: number };
}
export interface CommentPage extends Paged<CommentView, CommentTab> {
  readonly totalInArea: number;
  readonly stats: { thisWeek: number; reported: number; removed: number; overdue: number };
}
export interface PhotoPage extends Paged<PhotoView, PhotoTab> {
  readonly totalInArea: number;
  readonly stats: { thisWeek: number; reported: number; noDescription: number; overdue: number };
}
export interface AccessPage extends Paged<AccessView, AccessTab> {
  readonly totalInArea: number;
  readonly stats: { paused: number; endsThisWeek: number };
}
export interface ActivityPage extends Paged<ActivityView, ActivityTab> {
  readonly totalInArea: number;
  readonly stats: { thisWeek: number };
}
export interface FeedFilters {
  /** Exams posts were shared with, for "Shared with". */
  readonly exams: { id: string; name: string }[];
  /** Main exams of paused candidates, for Posting access › Exam. */
  readonly pauseExams: { id: string; name: string }[];
  /** Administrators who appear in Activity, for Activity › Admin. */
  readonly admins: { id: string; fullName: string }[];
}

const NEWEST = [{ createdAt: 'desc' }, { id: 'desc' }] as const;
const OPEN_REPORT = { resolvedAt: null } as const;

/** Lists of admin Feed: what each tab, search and filter shows, with counts and page stats. */
const ONLY_PHOTOS = { kind: 'PHOTO' } as const satisfies Prisma.FeedPhotoWhereInput;

@Injectable()
export class AdminFeedListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly people: AdminFeedPeopleService,
    private readonly files: AdminFeedMediaService,
  ) {}

  /** Feed in the sidebar: everything with reports waiting, collections and stories included. */
  async waiting(): Promise<number> {
    const [content, comments, photos, collections, stories] = await Promise.all([
      this.prisma.feedPost.count({
        where: { status: 'LIVE', reports: { some: OPEN_REPORT } },
      }),
      this.prisma.feedComment.count({
        where: { status: 'LIVE', reports: { some: OPEN_REPORT } },
      }),
      this.prisma.feedPhoto.count({
        where: { kind: 'PHOTO', status: 'LIVE', reports: { some: OPEN_REPORT } },
      }),
      this.prisma.feedCollection.count({
        where: { status: 'LIVE', reports: { some: OPEN_REPORT } },
      }),
      this.prisma.feedStory.count({
        where: { status: 'LIVE', reports: { some: OPEN_REPORT } },
      }),
    ]);
    return content + comments + photos + collections + stories;
  }

  async filters(): Promise<FeedFilters> {
    const [exams, pauseExamRows, admins] = await Promise.all([
      this.prisma.catalogueExam.findMany({
        where: { feedPosts: { some: {} } },
        select: { id: true, name: true },
        orderBy: { name: 'asc' },
      }),
      this.prisma.$queryRaw<{ id: string; name: string }[]>`
        SELECT DISTINCT e.id, e.name
        FROM feed_posting_pauses p
        JOIN candidate_onboarding o ON o.user_id = p.user_id
        JOIN catalogue_exams e ON e.id::text = o.answers #>> '{exam,exams,0,examId}'
        ORDER BY e.name`,
      this.prisma.administrator.findMany({
        where: { feedActivity: { some: {} } },
        select: { id: true, firstName: true, lastName: true },
        orderBy: [{ firstName: 'asc' }, { lastName: 'asc' }],
      }),
    ]);
    return {
      exams,
      pauseExams: pauseExamRows,
      admins: admins.map((admin) => ({
        id: admin.id,
        fullName: `${admin.firstName} ${admin.lastName}`.trim(),
      })),
    };
  }

  // ─── Posts and reels ───────────────────────────────────────────────────────────────────

  async content(query: ContentQueryDto): Promise<ContentPage> {
    const now = new Date();
    const kind = query.kind === 'reel' ? 'REEL' : 'POST';
    const area: Prisma.FeedPostWhereInput = { kind };
    const filtered: Prisma.FeedPostWhereInput = {
      AND: [
        area,
        sharedWithWhere(query.sharedWith),
        postedWhere(query.posted, now),
        contentSearch(query.q),
      ],
    };
    const tabs: Record<ContentTab, Prisma.FeedPostWhereInput> = {
      all: {},
      reported: { reports: { some: {} } },
      hidden: { status: 'HIDDEN' },
      removed: { status: 'REMOVED' },
    };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const [counts, records, totalInArea, thisWeek, reported, overdue] = await Promise.all([
      countTabs(CONTENT_TABS, (key) =>
        this.prisma.feedPost.count({ where: { AND: [filtered, tabs[key]] } }),
      ),
      this.prisma.feedPost.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: CONTENT_INCLUDE,
        orderBy: [...NEWEST],
        skip,
        take: pageSize,
      }),
      this.prisma.feedPost.count({ where: area }),
      this.prisma.feedPost.count({ where: { ...area, createdAt: { gte: daysAgo(7, now) } } }),
      this.prisma.feedPost.count({ where: { ...area, ...tabs.reported } }),
      this.prisma.feedPost.count({ where: { ...area, ...overdueWhere(now) } }),
    ]);
    const [people, files] = await Promise.all([
      this.people.load(records.map((record) => record.authorId)),
      Promise.all(records.map((record) => this.files.content(record, now))),
    ]);
    return {
      items: records.map((record, index) =>
        contentView(
          record,
          withoutOwnReports(people.get(record.authorId) ?? UNKNOWN_PERSON, record.reports.length),
          now,
          [],
          files[index],
        ),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { thisWeek, reported, overdue },
    };
  }

  // ─── Comments ──────────────────────────────────────────────────────────────────────────

  async comments(query: CommentsQueryDto): Promise<CommentPage> {
    const now = new Date();
    const filtered: Prisma.FeedCommentWhereInput = {
      AND: [
        query.where && query.where !== 'all'
          ? { post: { kind: query.where === 'reel' ? 'REEL' : 'POST' } }
          : {},
        postedWhere(query.posted, now),
        commentSearch(query.q),
      ],
    };
    const tabs: Record<CommentTab, Prisma.FeedCommentWhereInput> = {
      all: {},
      reported: { reports: { some: {} } },
      removed: { status: 'REMOVED' },
    };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const [counts, records, totalInArea, thisWeek, reported, removed, overdue] = await Promise.all([
      countTabs(COMMENT_TABS, (key) =>
        this.prisma.feedComment.count({ where: { AND: [filtered, tabs[key]] } }),
      ),
      this.prisma.feedComment.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: COMMENT_INCLUDE,
        orderBy: [...NEWEST],
        skip,
        take: pageSize,
      }),
      this.prisma.feedComment.count(),
      this.prisma.feedComment.count({ where: { createdAt: { gte: daysAgo(7, now) } } }),
      this.prisma.feedComment.count({ where: tabs.reported }),
      this.prisma.feedComment.count({ where: tabs.removed }),
      this.prisma.feedComment.count({ where: overdueWhere(now) }),
    ]);
    const people = await this.people.load(records.map((record) => record.authorId));
    return {
      items: records.map((record) =>
        commentView(
          record,
          withoutOwnReports(people.get(record.authorId) ?? UNKNOWN_PERSON, record.reports.length),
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

  // ─── Photos ────────────────────────────────────────────────────────────────────────────

  async photos(query: PhotosQueryDto): Promise<PhotoPage> {
    const now = new Date();
    const filtered: Prisma.FeedPhotoWhereInput = {
      AND: [
        // Videos in a post are moderated with the post.
        ONLY_PHOTOS,
        { post: sharedWithWhere(query.sharedWith) },
        postedWhere(query.posted, now),
        photoSearch(query.q),
      ],
    };
    const tabs: Record<PhotoTab, Prisma.FeedPhotoWhereInput> = {
      all: {},
      reported: { reports: { some: {} } },
      noDescription: { description: null, status: { not: 'REMOVED' } },
      removed: { status: 'REMOVED' },
    };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const [counts, records, totalInArea, thisWeek, reported, noDescription, overdue] =
      await Promise.all([
        countTabs(PHOTO_TABS, (key) =>
          this.prisma.feedPhoto.count({ where: { AND: [filtered, tabs[key]] } }),
        ),
        this.prisma.feedPhoto.findMany({
          where: { AND: [filtered, tabs[tab]] },
          include: PHOTO_INCLUDE,
          orderBy: [...NEWEST],
          skip,
          take: pageSize,
        }),
        this.prisma.feedPhoto.count({ where: ONLY_PHOTOS }),
        this.prisma.feedPhoto.count({
          where: { ...ONLY_PHOTOS, createdAt: { gte: daysAgo(7, now) } },
        }),
        this.prisma.feedPhoto.count({ where: { AND: [ONLY_PHOTOS, tabs.reported] } }),
        this.prisma.feedPhoto.count({ where: { AND: [ONLY_PHOTOS, tabs.noDescription] } }),
        this.prisma.feedPhoto.count({ where: { AND: [ONLY_PHOTOS, overdueWhere(now)] } }),
      ]);
    const [people, files] = await Promise.all([
      this.people.load(records.map((record) => record.post.authorId)),
      Promise.all(records.map((record) => this.files.media(record, now))),
    ]);
    return {
      items: records.map((record, index) =>
        photoView(
          record,
          withoutOwnReports(
            people.get(record.post.authorId) ?? UNKNOWN_PERSON,
            record.reports.length,
          ),
          now,
          [],
          files[index],
        ),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { thisWeek, reported, noDescription, overdue },
    };
  }

  // ─── Posting access ────────────────────────────────────────────────────────────────────

  async access(query: AccessQueryDto): Promise<AccessPage> {
    const now = new Date();
    await this.logEndedPauses(now);
    const examPeople =
      query.exam && query.exam !== 'all' ? await this.peopleWithMainExam(query.exam) : null;
    const filtered: Prisma.FeedPostingPauseWhereInput = {
      AND: [
        examPeople ? { userId: { in: examPeople } } : {},
        endsWhere(query.ends, now),
        query.q ? { user: personWhere(query.q, true) } : {},
      ],
    };
    const paused: Prisma.FeedPostingPauseWhereInput = { endedAt: null, until: { gt: now } };
    const tabs: Record<AccessTab, Prisma.FeedPostingPauseWhereInput> = {
      paused,
      ended: { NOT: paused },
    };
    const tab = query.tab ?? 'paused';
    const { page, pageSize, skip } = paging(query);
    const [counts, records, totalInArea, pausedCount, endsThisWeek] = await Promise.all([
      countTabs(ACCESS_TABS, (key) =>
        this.prisma.feedPostingPause.count({ where: { AND: [filtered, tabs[key]] } }),
      ),
      this.prisma.feedPostingPause.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: PAUSE_INCLUDE,
        orderBy:
          tab === 'paused'
            ? [{ until: 'asc' }, { id: 'asc' }]
            : [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip,
        take: pageSize,
      }),
      this.prisma.feedPostingPause.count(),
      this.prisma.feedPostingPause.count({ where: paused }),
      this.prisma.feedPostingPause.count({
        where: { endedAt: null, until: { gt: now, lte: daysAhead(7, now) } },
      }),
    ]);
    const people = await this.people.load(records.map((record) => record.userId));
    return {
      items: records.map((record) =>
        accessView(record, people.get(record.userId) ?? UNKNOWN_PERSON, now),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { paused: pausedCount, endsThisWeek },
    };
  }

  // ─── Activity ──────────────────────────────────────────────────────────────────────────

  async activity(query: ActivityQueryDto): Promise<ActivityPage> {
    const now = new Date();
    await this.logEndedPauses(now);
    const filtered: Prisma.FeedActivityWhereInput = {
      AND: [
        { createdAt: { gte: daysAgo(WHEN_DAYS[query.when ?? 'week'], now) } },
        query.admin && query.admin !== 'all' ? { administratorId: query.admin } : {},
        activitySearch(query.q),
      ],
    };
    const tabs: Record<ActivityTab, Prisma.FeedActivityWhereInput> = {
      all: {},
      posts: { area: 'POSTS' },
      reels: { area: 'REELS' },
      comments: { area: 'COMMENTS' },
      photos: { area: 'PHOTOS' },
      collections: { area: 'COLLECTIONS' },
      stories: { area: 'STORIES' },
      access: { area: 'ACCESS' },
    };
    const kept = { createdAt: { gte: daysAgo(RULES.activityDays, now) } };
    const tab = query.tab ?? 'all';
    const { page, pageSize, skip } = paging(query);
    const [counts, records, totalInArea, thisWeek] = await Promise.all([
      countTabs(ACTIVITY_TABS, (key) =>
        this.prisma.feedActivity.count({ where: { AND: [filtered, tabs[key]] } }),
      ),
      this.prisma.feedActivity.findMany({
        where: { AND: [filtered, tabs[tab]] },
        include: ACTIVITY_INCLUDE,
        orderBy: [...NEWEST],
        skip,
        take: pageSize,
      }),
      this.prisma.feedActivity.count({ where: kept }),
      this.prisma.feedActivity.count({ where: { createdAt: { gte: daysAgo(7, now) } } }),
    ]);
    const people = await this.people.load(
      records.flatMap((record) => (record.personId ? [record.personId] : [])),
    );
    return {
      items: records.map((record) =>
        activityView(record, record.personId ? (people.get(record.personId)?.exam ?? '') : ''),
      ),
      page,
      pageSize,
      total: counts[tab],
      counts,
      totalInArea,
      stats: { thisWeek },
    };
  }

  /**
   * Pauses that ran to their end get "Pause ended" in Activity, once, dated when they ended.
   * Runs before Posting access and Activity are read.
   */
  async logEndedPauses(now: Date): Promise<void> {
    const ended = await this.prisma.feedPostingPause.findMany({
      where: { endedAt: null, until: { lte: now }, expiryLoggedAt: null },
      select: { id: true, userId: true, startsAt: true, until: true, user: PERSON_NAME },
      take: 200,
    });
    for (const pause of ended) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.feedPostingPause.updateMany({
          where: { id: pause.id, expiryLoggedAt: null },
          data: { expiryLoggedAt: now },
        });
        if (count === 0) return;
        const days = Math.max(
          1,
          Math.round((pause.until.getTime() - pause.startsAt.getTime()) / RULES.dayMs),
        );
        await tx.feedActivity.create({
          data: {
            area: 'ACCESS',
            action: 'Pause ended',
            target: `${pause.user.firstName} ${pause.user.lastName}`.trim(),
            personId: pause.userId,
            administratorId: null,
            reason: 'The pause finished',
            detail: `After ${days} ${days === 1 ? 'day' : 'days'}`,
            told: null,
            confirmedWithCode: false,
            createdAt: pause.until,
          },
        });
      });
    }
  }

  private async peopleWithMainExam(examId: string): Promise<string[]> {
    const rows = await this.prisma.$queryRaw<{ user_id: string }[]>`
      SELECT user_id FROM candidate_onboarding
      WHERE answers #>> '{exam,exams,0,examId}' = ${examId}`;
    return rows.map((row) => row.user_id);
  }
}

// ─── Where clauses ───────────────────────────────────────────────────────────────────────

const PERSON_NAME = { select: { firstName: true, lastName: true } } as const;

export function paging(query: { page?: number; pageSize?: number }) {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? RULES.defaultPageSize;
  return { page, pageSize, skip: (page - 1) * pageSize };
}

export async function countTabs<K extends string>(
  keys: readonly K[],
  count: (key: K) => Promise<number>,
): Promise<Record<K, number>> {
  const values = await Promise.all(keys.map((key) => count(key)));
  return Object.fromEntries(keys.map((key, index) => [key, values[index] ?? 0])) as Record<
    K,
    number
  >;
}

export const daysAgo = (days: number, now: Date) => new Date(now.getTime() - days * RULES.dayMs);
const daysAhead = (days: number, now: Date) => new Date(now.getTime() + days * RULES.dayMs);

/** Live, with an open report more than 4 hours old. */
export function overdueWhere(now: Date) {
  return {
    status: 'LIVE' as const,
    reports: {
      some: {
        resolvedAt: null,
        createdAt: { lt: new Date(now.getTime() - RULES.reportDueHours * RULES.hourMs) },
      },
    },
  };
}

function postedWhere(range: PostedRange | undefined, now: Date) {
  if (!range || range === 'any') return {};
  return { createdAt: { gte: daysAgo(POSTED_DAYS[range], now) } };
}

function sharedWithWhere(sharedWith: string | undefined): Prisma.FeedPostWhereInput {
  if (!sharedWith || sharedWith === 'all') return {};
  if (sharedWith === 'everyone') return { audience: 'EVERYONE' };
  if (sharedWith === 'partners') return { audience: 'PARTNERS' };
  // One of the exams it is shared with (the first is also kept on the post).
  return {
    audience: 'EXAM',
    OR: [{ examId: sharedWith }, { exams: { some: { examId: sharedWith } } }],
  };
}

/** The pause ends, or ended, within the range of now, either way. */
function endsWhere(range: EndsRange | undefined, now: Date): Prisma.FeedPostingPauseWhereInput {
  if (!range || range === 'any') return {};
  const window = { gte: daysAgo(ENDS_DAYS[range], now), lte: daysAhead(ENDS_DAYS[range], now) };
  return { OR: [{ endedAt: null, until: window }, { endedAt: window }] };
}

/** Every word in the first or last name; with `withEmail`, or the email. */
export function personWhere(q: string, withEmail = false): Prisma.UserWhereInput {
  const term = q.trim();
  const words = term.split(/\s+/).filter(Boolean);
  const byName: Prisma.UserWhereInput = {
    AND: words.map((word) => ({
      OR: [
        { firstName: { contains: word, mode: 'insensitive' as const } },
        { lastName: { contains: word, mode: 'insensitive' as const } },
      ],
    })),
  };
  return withEmail ? { OR: [byName, { email: { contains: term, mode: 'insensitive' } }] } : byName;
}

function contentSearch(q: string | undefined): Prisma.FeedPostWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const number = numberIn(term);
  return {
    OR: [
      { text: { contains: term, mode: 'insensitive' } },
      { author: personWhere(term) },
      ...(number !== null ? [{ number }] : []),
    ],
  };
}

function commentSearch(q: string | undefined): Prisma.FeedCommentWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const number = numberIn(term);
  return {
    OR: [
      { text: { contains: term, mode: 'insensitive' } },
      { author: personWhere(term) },
      ...(number !== null ? [{ number }] : []),
    ],
  };
}

function photoSearch(q: string | undefined): Prisma.FeedPhotoWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const number = numberIn(term);
  return {
    OR: [
      { fileName: { contains: term, mode: 'insensitive' } },
      { post: { author: personWhere(term) } },
      ...(number !== null ? [{ number }] : []),
    ],
  };
}

function activitySearch(q: string | undefined): Prisma.FeedActivityWhereInput {
  const term = q?.trim();
  if (!term) return {};
  const words = term.split(/\s+/).filter(Boolean);
  return {
    OR: [
      { target: { contains: term, mode: 'insensitive' } },
      { person: personWhere(term) },
      {
        administrator: {
          AND: words.map((word) => ({
            OR: [
              { firstName: { contains: word, mode: 'insensitive' as const } },
              { lastName: { contains: word, mode: 'insensitive' as const } },
            ],
          })),
        },
      },
    ],
  };
}
