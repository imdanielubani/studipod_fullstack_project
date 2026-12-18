import type { Prisma } from '../../database/prisma/generated/client';
import { FEED_CANDIDATE_RULES as RULES } from '../../modules/feed/feed.constants';
import type { FeedViewer } from './feed-context.service';

// Who may see what in the feed. Pure functions, so the rules are tested without a database.

/**
 * Posts and reels the viewer may open: their own (any status), and other people's live items
 * shared with them: everyone, their study partners when they are one, or an exam in their
 * My exams. Never anyone blocked either way, or an account that isn't active.
 */
export function visibleTo(viewer: FeedViewer): Prisma.FeedPostWhereInput {
  return {
    OR: [
      { authorId: viewer.id },
      {
        status: 'LIVE',
        authorId: { notIn: [...viewer.blockedIds] },
        author: { status: 'ACTIVE' },
        OR: [
          { audience: 'EVERYONE' },
          { audience: 'PARTNERS', authorId: { in: [...viewer.partnerIds] } },
          { audience: 'EXAM', exams: { some: { examId: { in: [...viewer.examIds] } } } },
        ],
      },
    ],
  };
}

/** Went live in the last 24 hours (the viewer's own waiting posts count from posting). */
export function freshFor(viewer: FeedViewer, now: Date): Prisma.FeedPostWhereInput {
  const since = new Date(now.getTime() - RULES.feedLifetimeMs);
  return {
    OR: [
      { publishedAt: { gte: since } },
      { authorId: viewer.id, publishedAt: null, createdAt: { gte: since } },
    ],
  };
}

/** Leaves out people the viewer muted or unfollowed, and items they hid. */
export function notDismissedBy(viewer: FeedViewer): Prisma.FeedPostWhereInput {
  return {
    authorId: { notIn: [...viewer.mutedIds, ...viewer.unfollowedIds] },
    dismissals: { none: { userId: viewer.id } },
  };
}

/** A position in a newest-first list: when it was posted, and its id to break ties. */
export interface FeedCursor {
  readonly at: Date;
  readonly id: string;
}

export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(`${cursor.at.toISOString()}|${cursor.id}`, 'utf8').toString('base64url');
}

/** The cursor in a `cursor` query value; null when it isn't one we made. */
export function decodeCursor(value: string | undefined): FeedCursor | null {
  if (!value) return null;
  const [iso, id] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  const at = new Date(iso ?? '');
  if (Number.isNaN(at.getTime()) || !id || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { at, id };
}

/** Items after the cursor in newest-first order by `createdAt`, then id. */
export function olderThan(cursor: FeedCursor | null): Prisma.FeedPostWhereInput {
  if (!cursor) return {};
  return {
    OR: [{ createdAt: { lt: cursor.at } }, { createdAt: cursor.at, id: { lt: cursor.id } }],
  };
}

export const NEWEST_FIRST = [
  { createdAt: 'desc' },
  { id: 'desc' },
] as const satisfies Prisma.FeedPostOrderByWithRelationInput[];

/** One more than the page, to know whether there is a next one. */
export function pageOf<T extends { id: string; createdAt: Date }>(
  rows: readonly T[],
  size: number,
): { rows: T[]; nextCursor: string | null } {
  const page = rows.slice(0, size);
  const last = page.at(-1);
  return {
    rows: page,
    nextCursor:
      rows.length > size && last ? encodeCursor({ at: last.createdAt, id: last.id }) : null,
  };
}
