import type { Prisma } from '../../../database/prisma/generated/client';
import {
  ADMIN_SELECT,
  REPORT_SELECT,
  moderationView,
  reportView,
  type FeedHistoryView,
  type FeedModerationView,
  type FeedPersonView,
  type FeedReportView,
} from './admin-feed-views';
import { itemNumber, type StoryStatus } from './admin-feed.constants';

// What admin Feed returns for stories. Like everything in admin Feed, the people who reported
// one are never named.

export const STORY_INCLUDE = {
  moderatedBy: { select: ADMIN_SELECT },
  reports: { select: REPORT_SELECT, orderBy: { createdAt: 'asc' } },
  _count: { select: { views: true } },
} as const satisfies Prisma.FeedStoryInclude;

export type StoryRecord = Prisma.FeedStoryGetPayload<{ include: typeof STORY_INCLUDE }>;

/** The story's photo or video; links are signed and short-lived, null without storage. */
export interface StoryFilesView {
  readonly url: string | null;
  readonly posterUrl: string | null;
}

export interface StoryView {
  readonly id: string;
  /** STORY-12. */
  readonly number: string;
  readonly kind: 'photo' | 'video';
  readonly text: string;
  readonly owner: FeedPersonView;
  readonly status: StoryStatus;
  readonly url: string | null;
  readonly posterUrl: string | null;
  readonly durationSeconds: number | null;
  /** Partners who opened it. */
  readonly viewCount: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly reports: number;
  readonly report: FeedReportView | null;
  readonly isOverdue: boolean;
  /** Who removed it, when and why; only while it is removed. */
  readonly moderation: FeedModerationView | null;
  /** Oldest first. Empty in lists; filled on the item. */
  readonly history: FeedHistoryView[];
}

/**
 * Removed beats everything; a story that ran out is expired (even with reports waiting, as
 * nobody can see it any more); otherwise reported while reports wait.
 */
export function storyStatus(
  record: { status: string; expiresAt: Date; reports: readonly { resolvedAt: Date | null }[] },
  now: Date,
): StoryStatus {
  if (record.status === 'REMOVED') return 'removed';
  if (record.expiresAt.getTime() <= now.getTime()) return 'expired';
  return record.reports.some((report) => report.resolvedAt === null) ? 'reported' : 'live';
}

export function storyView(
  record: StoryRecord,
  owner: FeedPersonView,
  files: StoryFilesView,
  now: Date,
  history: FeedHistoryView[] = [],
): StoryView {
  const status = storyStatus(record, now);
  const report = reportView(record.reports);
  return {
    id: record.id,
    number: itemNumber('STORY', record.number),
    kind: record.kind === 'VIDEO' ? 'video' : 'photo',
    text: record.text ?? '',
    owner,
    status,
    url: files.url,
    posterUrl: files.posterUrl,
    durationSeconds: record.durationSeconds,
    viewCount: record._count.views,
    createdAt: record.createdAt.toISOString(),
    expiresAt: record.expiresAt.toISOString(),
    reports: record.reports.length,
    report,
    isOverdue: status === 'reported' && report !== null && new Date(report.dueAt) < now,
    moderation: moderationView(status === 'removed', record),
    history,
  };
}
