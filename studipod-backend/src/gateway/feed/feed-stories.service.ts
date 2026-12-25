import { Injectable } from '@nestjs/common';
import { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { PrismaService } from '../../database/prisma.service';
import type { Prisma } from '../../database/prisma/generated/client';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  FEED_CANDIDATE_RULES,
  FEED_REPORT_REASONS,
  FEED_STORY_RULES as RULES,
  type FeedReportReason,
} from '../../modules/feed/feed.constants';
import { posterContentType } from '../../modules/file-storage/feed-media';
import { FeedContextService, type FeedPersonView, type FeedViewer } from './feed-context.service';
import { FeedPostingService } from './feed-posting.service';
import {
  activeStories,
  canSeeStoriesOf,
  groupByOwner,
  trayOrder,
  trayOwnersOf,
} from './feed-stories.rules';
import {
  feedNotAllowed,
  invalidField,
  personNotFound,
  storyNotFound,
  storyVideoTooLong,
  tooManyStories,
  uploadNotFound,
} from './feed.errors';
import { decodeCursor, encodeCursor } from './feed-where';

/** One story as the viewer sees it. */
export interface FeedStoryView {
  readonly id: string;
  readonly ownerId: string;
  readonly kind: 'photo' | 'video';
  /** Signed and short-lived; null when files can't be shown. */
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly durationSeconds: number | null;
  readonly text: string;
  readonly postedAt: string;
  readonly expiresAt: string;
  /** The viewer opened it (always true on their own). */
  readonly isSeen: boolean;
  readonly isMine: boolean;
  /** Their own stories only: how many partners opened it. */
  readonly viewerCount: number | null;
}

/** One circle in the tray. */
export interface StoryTrayEntryView {
  readonly person: FeedPersonView;
  readonly storyCount: number;
  /** A story they haven't opened: the brand ring. All seen: grey. */
  readonly hasUnseen: boolean;
  /** When the newest story was shared; null when they have none. */
  readonly latestAt: string | null;
}

export interface StoryTrayView {
  /** "Your story", always first, even with no stories. */
  readonly mine: StoryTrayEntryView;
  /** Partners with stories: unseen first, then newest first. */
  readonly people: readonly StoryTrayEntryView[];
}

export interface PersonStoriesView {
  readonly person: FeedPersonView;
  /** Oldest first, the order they play in. */
  readonly stories: readonly FeedStoryView[];
}

export interface StoryViewerView {
  readonly person: FeedPersonView;
  readonly viewedAt: string;
}

export interface StoryViewersView {
  readonly items: readonly StoryViewerView[];
  readonly total: number;
  readonly nextCursor: string | null;
}

export interface NewStoryInput {
  readonly uploadId: string;
  readonly text?: string;
}

const STORY_SELECT = {
  id: true,
  ownerId: true,
  kind: true,
  fileKey: true,
  contentType: true,
  posterKey: true,
  width: true,
  height: true,
  durationSeconds: true,
  text: true,
  createdAt: true,
  expiresAt: true,
} as const satisfies Prisma.FeedStorySelect;

type StoryRecord = Prisma.FeedStoryGetPayload<{ select: typeof STORY_SELECT }>;

/**
 * Stories: one photo or short video shared with study partners for 24 hours. Partners see
 * them in the tray at the top of the Feed and on the profile; nobody else ever does. They go
 * live at once; admin Feed acts on reports.
 */
@Injectable()
export class FeedStoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly context: FeedContextService,
    private readonly posting: FeedPostingService,
    private readonly alerts: AdminAlerts,
  ) {}

  // ─── Reading ───────────────────────────────────────────────────────────────────────────

  async tray(userId: string): Promise<StoryTrayView> {
    const viewer = await this.context.viewer(userId);
    const now = new Date();
    const owners = trayOwnersOf(viewer);
    const rows = await this.prisma.feedStory.findMany({
      where: { AND: [{ ownerId: { in: [userId, ...owners] } }, activeStories(now)] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: RULES.trayMaxStories,
      select: {
        ownerId: true,
        createdAt: true,
        views: { where: { viewerId: userId }, select: { viewerId: true } },
      },
    });
    const groups = groupByOwner(
      rows.map((row) => ({
        ownerId: row.ownerId,
        createdAt: row.createdAt,
        isSeen: row.ownerId === userId || row.views.length > 0,
      })),
    );
    const others = trayOrder(groups.filter((group) => group.ownerId !== userId));
    const people = await this.context.people(viewer, [
      userId,
      ...others.map((group) => group.ownerId),
    ]);
    const me = people.get(userId);
    if (!me) throw personNotFound();
    const mine = groups.find((group) => group.ownerId === userId);
    return {
      mine: {
        person: me,
        storyCount: mine?.storyCount ?? 0,
        hasUnseen: false,
        latestAt: mine ? mine.latestAt.toISOString() : null,
      },
      people: others.flatMap((group) => {
        const person = people.get(group.ownerId);
        if (!person) return [];
        return [
          {
            person,
            storyCount: group.storyCount,
            hasUnseen: group.unseenCount > 0,
            latestAt: group.latestAt.toISOString(),
          },
        ];
      }),
    };
  }

  /** Someone's stories that haven't run out, oldest first. Partners and the owner only. */
  async personStories(userId: string, personId: string): Promise<PersonStoriesView> {
    const viewer = await this.context.viewer(userId);
    if (!canSeeStoriesOf(viewer, personId)) throw storyNotFound();
    const now = new Date();
    const records = await this.prisma.feedStory.findMany({
      where: { AND: [{ ownerId: personId }, activeStories(now)] },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: STORY_SELECT,
    });
    const people = await this.context.people(viewer, [personId]);
    const person = people.get(personId);
    if (!person) throw storyNotFound();
    return { person, stories: await this.views(viewer, records, now) };
  }

  /** How many stories the person has for the viewer, and whether any is unopened. */
  async ringFor(
    viewer: FeedViewer,
    personId: string,
  ): Promise<{ storyCount: number; hasUnseen: boolean }> {
    if (!canSeeStoriesOf(viewer, personId)) return { storyCount: 0, hasUnseen: false };
    const where = { AND: [{ ownerId: personId }, activeStories(new Date())] };
    const [storyCount, unseen] = await Promise.all([
      this.prisma.feedStory.count({ where }),
      personId === viewer.id
        ? Promise.resolve(0)
        : this.prisma.feedStory.count({
            where: { AND: [...where.AND, { views: { none: { viewerId: viewer.id } } }] },
          }),
    ]);
    return { storyCount, hasUnseen: unseen > 0 };
  }

  /** Who opened the viewer's own story, newest first, leaving out blocks either way. */
  async viewers(
    userId: string,
    storyId: string,
    cursor: string | undefined,
  ): Promise<StoryViewersView> {
    const viewer = await this.context.viewer(userId);
    const story = await this.prisma.feedStory.findFirst({
      where: { id: storyId, ownerId: userId, status: 'LIVE' },
      select: { id: true },
    });
    if (!story) throw storyNotFound();
    const after = decodeCursor(cursor);
    if (cursor && !after) throw invalidField('cursor', 'isCursor', 'This page link has expired.');
    const where: Prisma.FeedStoryViewWhereInput = {
      storyId,
      viewerId: { notIn: [...viewer.blockedIds] },
      viewer: { status: 'ACTIVE' },
    };
    const size = RULES.viewersPageSize;
    const [rows, total] = await Promise.all([
      this.prisma.feedStoryView.findMany({
        where: {
          ...where,
          ...(after
            ? {
                OR: [
                  { createdAt: { lt: after.at } },
                  { createdAt: after.at, viewerId: { lt: after.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { viewerId: 'desc' }],
        take: size + 1,
        select: { viewerId: true, createdAt: true },
      }),
      this.prisma.feedStoryView.count({ where }),
    ]);
    const page = rows.slice(0, size);
    const people = await this.context.people(
      viewer,
      page.map((row) => row.viewerId),
    );
    const last = page.at(-1);
    return {
      items: page.flatMap((row) => {
        const person = people.get(row.viewerId);
        return person ? [{ person, viewedAt: row.createdAt.toISOString() }] : [];
      }),
      total,
      nextCursor:
        rows.length > size && last ? encodeCursor({ at: last.createdAt, id: last.viewerId }) : null,
    };
  }

  // ─── Sharing ───────────────────────────────────────────────────────────────────────────

  /** Shares an uploaded photo or video as a story. It goes live at once for 24 hours. */
  async create(userId: string, input: NewStoryInput): Promise<FeedStoryView> {
    const now = new Date();
    const viewer = await this.posting.requireCanPost(userId, now);
    const recent = await this.prisma.feedStory.count({
      where: { ownerId: userId, createdAt: { gt: new Date(now.getTime() - RULES.lifetimeMs) } },
    });
    if (recent >= RULES.maxPerDay) throw tooManyStories(RULES.maxPerDay);
    const upload = await this.prisma.feedUpload.findFirst({
      where: {
        id: input.uploadId,
        ownerId: userId,
        createdAt: { gte: new Date(now.getTime() - FEED_CANDIDATE_RULES.uploadLifetimeMs) },
      },
    });
    if (!upload) throw uploadNotFound();
    if (
      upload.kind === 'VIDEO' &&
      upload.durationSeconds !== null &&
      upload.durationSeconds > RULES.videoMaxSeconds
    ) {
      throw storyVideoTooLong(RULES.videoMaxSeconds);
    }
    const text = input.text?.trim() ?? '';
    const record = await this.prisma.$transaction(async (tx) => {
      const used = await tx.feedUpload.deleteMany({ where: { id: upload.id, ownerId: userId } });
      // Another request shared the same upload in the meantime.
      if (used.count !== 1) throw uploadNotFound();
      return tx.feedStory.create({
        data: {
          ownerId: userId,
          kind: upload.kind,
          fileKey: upload.fileKey,
          contentType: upload.contentType,
          sizeBytes: upload.sizeBytes,
          width: upload.width,
          height: upload.height,
          posterKey: upload.posterKey,
          durationSeconds: upload.durationSeconds,
          text: text || null,
          expiresAt: new Date(now.getTime() + RULES.lifetimeMs),
          createdAt: now,
        },
        select: STORY_SELECT,
      });
    });
    const [view] = await this.views(viewer, [record], now);
    return view!;
  }

  /** Deletes the candidate's own story with its file, views and reports. */
  async remove(userId: string, storyId: string): Promise<void> {
    const story = await this.prisma.feedStory.findFirst({
      where: { id: storyId, ownerId: userId },
      select: { fileKey: true, posterKey: true },
    });
    if (!story) throw storyNotFound();
    await this.prisma.feedStory.delete({ where: { id: storyId } });
    for (const key of [story.fileKey, story.posterKey]) {
      if (key) await this.storage.deletePrivateObjectSafely(key);
    }
  }

  /** The viewer opened a partner's story. Opening twice, or your own, is harmless. */
  async markViewed(userId: string, storyId: string): Promise<void> {
    const { viewer, ownerId } = await this.visibleStory(userId, storyId);
    if (ownerId === viewer.id) return;
    await this.prisma.feedStoryView.upsert({
      where: { storyId_viewerId: { storyId, viewerId: userId } },
      create: { storyId, viewerId: userId },
      update: {},
    });
  }

  /**
   * Reports a partner's story to admin Feed. Reporting it again keeps the first report. The
   * owner is never told who reported it.
   */
  async report(
    userId: string,
    storyId: string,
    reason: FeedReportReason,
    note: string | undefined,
  ): Promise<void> {
    const { ownerId } = await this.visibleStory(userId, storyId);
    if (ownerId === userId) throw feedNotAllowed('You can’t report your own story.');
    const existed = await this.prisma.feedReport.findUnique({
      where: { reporterId_storyId: { reporterId: userId, storyId } },
      select: { id: true },
    });
    await this.prisma.feedReport.upsert({
      where: { reporterId_storyId: { reporterId: userId, storyId } },
      create: {
        targetType: 'STORY',
        storyId,
        reporterId: userId,
        reason: FEED_REPORT_REASONS[reason],
        note: note?.trim() ? note.trim() : null,
      },
      update: {},
    });
    if (!existed) {
      await this.alerts.feedReported({ type: 'story', id: storyId }, FEED_REPORT_REASONS[reason]);
    }
  }

  // ─── Helpers ───────────────────────────────────────────────────────────────────────────

  /** A live story the viewer may see now, or not found. */
  private async visibleStory(
    userId: string,
    storyId: string,
  ): Promise<{ viewer: FeedViewer; ownerId: string }> {
    const viewer = await this.context.viewer(userId);
    const story = await this.prisma.feedStory.findFirst({
      where: { AND: [{ id: storyId }, activeStories(new Date())] },
      select: { ownerId: true },
    });
    if (!story || !canSeeStoriesOf(viewer, story.ownerId)) throw storyNotFound();
    return { viewer, ownerId: story.ownerId };
  }

  private async views(
    viewer: FeedViewer,
    records: readonly StoryRecord[],
    now: Date,
  ): Promise<FeedStoryView[]> {
    if (records.length === 0) return [];
    const ids = records.map((record) => record.id);
    const mine = records.some((record) => record.ownerId === viewer.id);
    const [seen, counts] = await Promise.all([
      this.prisma.feedStoryView.findMany({
        where: { storyId: { in: ids }, viewerId: viewer.id },
        select: { storyId: true },
      }),
      mine
        ? this.prisma.feedStoryView.groupBy({
            by: ['storyId'],
            where: {
              storyId: { in: ids },
              viewerId: { notIn: [...viewer.blockedIds] },
              viewer: { status: 'ACTIVE' },
            },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);
    const seenIds = new Set(seen.map((row) => row.storyId));
    const viewerCounts = new Map(counts.map((row) => [row.storyId, row._count._all]));
    return Promise.all(
      records.map(async (record) => {
        const isMine = record.ownerId === viewer.id;
        const [url, posterUrl] = await Promise.all([
          this.context.fileUrl(record.fileKey, record.contentType, now),
          record.posterKey
            ? this.context.fileUrl(record.posterKey, posterContentType(record.posterKey), now)
            : Promise.resolve(null),
        ]);
        return {
          id: record.id,
          ownerId: record.ownerId,
          kind: record.kind === 'VIDEO' ? ('video' as const) : ('photo' as const),
          url,
          posterUrl,
          width: record.width,
          height: record.height,
          durationSeconds: record.durationSeconds,
          text: record.text ?? '',
          postedAt: record.createdAt.toISOString(),
          expiresAt: record.expiresAt.toISOString(),
          isSeen: isMine || seenIds.has(record.id),
          isMine,
          viewerCount: isMine ? (viewerCounts.get(record.id) ?? 0) : null,
        };
      }),
    );
  }
}
