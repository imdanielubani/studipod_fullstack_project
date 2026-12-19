import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { FeedStorySweeper, sweepableStories } from './feed-story-sweeper.service';
import { FEED_STORY_RULES as RULES } from './feed.constants';

const NOW = new Date('2026-12-19T12:00:00Z');

describe('sweepableStories', () => {
  it('takes run-out stories without open reports, or past the 7 days kept for reports', () => {
    const where = sweepableStories(NOW, RULES.reportedKeepMs);
    expect(where.expiresAt).toEqual({ lte: NOW });
    expect(where.OR).toEqual([
      { reports: { none: { resolvedAt: null } } },
      { expiresAt: { lte: new Date(NOW.getTime() - RULES.reportedKeepMs) } },
    ]);
  });
});

describe('FeedStorySweeper', () => {
  it('deletes run-out stories with their file and cover still', async () => {
    const rows = [
      { id: 's1', fileKey: 'feed/a/1.jpg', posterKey: null },
      { id: 's2', fileKey: 'feed/a/2.mp4', posterKey: 'feed/a/2-poster.jpg' },
    ];
    const prisma = {
      feedStory: {
        findMany: jest.fn().mockResolvedValueOnce(rows).mockResolvedValue([]),
        deleteMany: jest.fn(() => Promise.resolve({ count: rows.length })),
      },
    };
    const storage = { deletePrivateObjectSafely: jest.fn(() => Promise.resolve()) };
    const sweeper = new FeedStorySweeper(
      prisma as unknown as PrismaService,
      storage as unknown as ObjectStorage,
    );

    const result = await sweeper.sweep(NOW);

    expect(result).toEqual({ deleted: 2 });
    expect(prisma.feedStory.deleteMany).toHaveBeenCalledWith({
      where: { id: { in: ['s1', 's2'] } },
    });
    expect(storage.deletePrivateObjectSafely.mock.calls.map((call: unknown[]) => call[0])).toEqual([
      'feed/a/1.jpg',
      'feed/a/2.mp4',
      'feed/a/2-poster.jpg',
    ]);
  });

  it('does nothing when no story ran out', async () => {
    const prisma = {
      feedStory: { findMany: jest.fn(() => Promise.resolve([])), deleteMany: jest.fn() },
    };
    const storage = { deletePrivateObjectSafely: jest.fn() };
    const sweeper = new FeedStorySweeper(
      prisma as unknown as PrismaService,
      storage as unknown as ObjectStorage,
    );
    await expect(sweeper.sweep(NOW)).resolves.toEqual({ deleted: 0 });
    expect(prisma.feedStory.deleteMany).not.toHaveBeenCalled();
  });
});
