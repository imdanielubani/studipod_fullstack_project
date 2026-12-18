import type { FeedViewer } from './feed-context.service';
import {
  decodeCursor,
  encodeCursor,
  freshFor,
  notDismissedBy,
  olderThan,
  pageOf,
  visibleTo,
} from './feed-where';

const ID = '0193a0b4-6f1e-7c3a-9d2e-5b8f1a2c3d4e';
const viewer: FeedViewer = {
  id: 'me',
  isEmailVerified: true,
  examIds: ['gb-final-frca'],
  partnerIds: new Set(['partner']),
  requestedIds: new Set(),
  blockedIds: ['blocked'],
  mutedIds: ['muted'],
  unfollowedIds: ['quiet-partner'],
};

describe('feed cursors', () => {
  it('round-trips a position', () => {
    const at = new Date('2026-12-18T09:30:00.000Z');
    expect(decodeCursor(encodeCursor({ at, id: ID }))).toEqual({ at, id: ID });
  });

  it('ignores values we did not make', () => {
    expect(decodeCursor(undefined)).toBeNull();
    expect(decodeCursor('bm90LWEtY3Vyc29y')).toBeNull();
    expect(decodeCursor(Buffer.from(`soon|${ID}`).toString('base64url'))).toBeNull();
  });

  it('asks for older items after the cursor, ties broken by id', () => {
    const at = new Date('2026-12-18T09:30:00.000Z');
    expect(olderThan(null)).toEqual({});
    expect(olderThan({ at, id: ID })).toEqual({
      OR: [{ createdAt: { lt: at } }, { createdAt: at, id: { lt: ID } }],
    });
  });

  it('gives a next cursor only when there is more', () => {
    const rows = [1, 2, 3].map((n) => ({
      id: `${ID.slice(0, -1)}${n}`,
      createdAt: new Date(Date.UTC(2026, 11, 18, 10 - n)),
    }));
    const full = pageOf(rows, 2);
    expect(full.rows).toHaveLength(2);
    expect(decodeCursor(full.nextCursor ?? undefined)).toEqual({
      at: rows[1]!.createdAt,
      id: rows[1]!.id,
    });
    expect(pageOf(rows, 3).nextCursor).toBeNull();
  });
});

describe('visibleTo', () => {
  it('shows the viewer their own posts and only live posts shared with them', () => {
    expect(visibleTo(viewer)).toEqual({
      OR: [
        { authorId: 'me' },
        {
          status: 'LIVE',
          authorId: { notIn: ['blocked'] },
          author: { status: 'ACTIVE' },
          OR: [
            { audience: 'EVERYONE' },
            { audience: 'PARTNERS', authorId: { in: ['partner'] } },
            { audience: 'EXAM', exams: { some: { examId: { in: ['gb-final-frca'] } } } },
          ],
        },
      ],
    });
  });
});

describe('freshFor and notDismissedBy', () => {
  it('keeps the last 24 hours, counting waiting posts from when they were posted', () => {
    const now = new Date('2026-12-18T12:00:00.000Z');
    const since = new Date('2026-12-17T12:00:00.000Z');
    expect(freshFor(viewer, now)).toEqual({
      OR: [
        { publishedAt: { gte: since } },
        { authorId: 'me', publishedAt: null, createdAt: { gte: since } },
      ],
    });
  });

  it('leaves out muted and unfollowed people and hidden posts', () => {
    expect(notDismissedBy(viewer)).toEqual({
      authorId: { notIn: ['muted', 'quiet-partner'] },
      dismissals: { none: { userId: 'me' } },
    });
  });
});
