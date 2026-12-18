import type { Prisma } from '../../../database/prisma/generated/client';
import {
  ADMIN_SELECT,
  REPORT_SELECT,
  contentStatus,
  moderationView,
  reportView,
  type FeedHistoryView,
  type FeedModerationView,
  type FeedPersonView,
  type FeedReportView,
} from './admin-feed-views';
import {
  itemNumber,
  type CollectionStatus,
  type ContentKind,
  type ContentStatus,
} from './admin-feed.constants';

// What admin Feed returns for profile collections. Like everything in admin Feed, the people
// who reported one are never named.

const NOT_REMOVED_POST = { post: { status: { not: 'REMOVED' } } } as const;

export const COLLECTION_INCLUDE = {
  moderatedBy: { select: ADMIN_SELECT },
  reports: { select: REPORT_SELECT, orderBy: { createdAt: 'asc' } },
  _count: { select: { posts: { where: NOT_REMOVED_POST } } },
} as const satisfies Prisma.FeedCollectionInclude;

/** The posts in a collection, in the owner's order, with what admin Feed needs to link them. */
export const COLLECTION_POSTS_SELECT = {
  post: {
    select: {
      id: true,
      number: true,
      kind: true,
      text: true,
      status: true,
      reports: { where: { resolvedAt: null }, select: REPORT_SELECT },
    },
  },
} as const satisfies Prisma.FeedCollectionPostSelect;

export type CollectionRecord = Prisma.FeedCollectionGetPayload<{
  include: typeof COLLECTION_INCLUDE;
}>;
export type CollectionPostRecord = Prisma.FeedCollectionPostGetPayload<{
  select: typeof COLLECTION_POSTS_SELECT;
}>;

export interface CollectionPostView {
  readonly id: string;
  /** POST-3121 or REEL-2207. */
  readonly number: string;
  readonly kind: ContentKind;
  readonly text: string;
  readonly status: ContentStatus;
}

export interface CollectionView {
  readonly id: string;
  /** COLLECTION-42. */
  readonly number: string;
  readonly title: string;
  readonly owner: FeedPersonView;
  readonly status: CollectionStatus;
  /** Posts and reels in it that aren't removed. */
  readonly postCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly reports: number;
  readonly report: FeedReportView | null;
  readonly isOverdue: boolean;
  /** Who removed it, when and why; only while it is removed. */
  readonly moderation: FeedModerationView | null;
  /** In the owner's order. Empty in lists; filled on the item. */
  readonly posts: CollectionPostView[];
  /** Oldest first. Empty in lists; filled on the item. */
  readonly history: FeedHistoryView[];
}

export function collectionStatus(record: {
  status: string;
  reports: readonly { resolvedAt: Date | null }[];
}): CollectionStatus {
  if (record.status === 'REMOVED') return 'removed';
  return record.reports.some((report) => report.resolvedAt === null) ? 'reported' : 'live';
}

export function collectionPostView(record: CollectionPostRecord): CollectionPostView {
  const { post } = record;
  const kind: ContentKind = post.kind === 'REEL' ? 'reel' : 'post';
  return {
    id: post.id,
    number: itemNumber(kind === 'reel' ? 'REEL' : 'POST', post.number),
    kind,
    text: post.text,
    status: contentStatus(post),
  };
}

export function collectionView(
  record: CollectionRecord,
  owner: FeedPersonView,
  now: Date,
  posts: CollectionPostView[] = [],
  history: FeedHistoryView[] = [],
): CollectionView {
  const status = collectionStatus(record);
  const report = reportView(record.reports);
  return {
    id: record.id,
    number: itemNumber('COLLECTION', record.number),
    title: record.title,
    owner,
    status,
    postCount: record._count.posts,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    reports: record.reports.length,
    report,
    isOverdue: status === 'reported' && report !== null && new Date(report.dueAt) < now,
    moderation: moderationView(status === 'removed', record),
    posts,
    history,
  };
}
