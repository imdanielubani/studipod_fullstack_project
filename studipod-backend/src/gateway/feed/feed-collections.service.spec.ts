import type { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { ApiException } from '../../common/exceptions/api.exception';
import type { PrismaService } from '../../database/prisma.service';
import { Prisma } from '../../database/prisma/generated/client';
import type { FeedContextService, FeedViewer } from './feed-context.service';
import { FEED_COLLECTION_ERROR_CODES as CODES } from './feed-collections.rules';
import { FeedCollectionsService } from './feed-collections.service';
import type { FeedPresenterService } from './feed-presenter.service';

const NOW = new Date('2026-12-18T12:00:00Z');
const AMARA = '0193a0b4-0000-7000-8000-00000000000a';
const KWAME = '0193a0b4-0000-7000-8000-00000000000b';
const POST_A = '0193a0b4-0000-7000-8000-0000000000a1';
const POST_B = '0193a0b4-0000-7000-8000-0000000000a2';

const viewerOf = (id: string, blockedIds: string[] = []): FeedViewer => ({
  id,
  isEmailVerified: true,
  examIds: [],
  partnerIds: new Set(),
  requestedIds: new Set(),
  blockedIds,
  mutedIds: [],
  unfollowedIds: [],
});

const collection = (
  id: string,
  ownerId: string,
  title = 'Physics notes',
  status: 'LIVE' | 'REMOVED' = 'LIVE',
) => ({
  id,
  number: 1,
  ownerId,
  title,
  status,
  moderatedById: null,
  moderatedAt: null,
  moderationReason: null,
  createdAt: NOW,
  updatedAt: NOW,
});

function setup(options: { blockedIds?: string[]; viewerId?: string } = {}) {
  const prisma = {
    user: { count: jest.fn(() => Promise.resolve(1)) },
    feedPost: {
      findMany: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
    },
    feedCollection: {
      count: jest.fn(() => Promise.resolve(0)),
      findMany: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
      findUnique: jest.fn((): Promise<unknown> => Promise.resolve(null)),
      create: jest.fn((args: { data: { ownerId: string; title: string } }) =>
        Promise.resolve(collection('c-new', args.data.ownerId, args.data.title)),
      ),
      delete: jest.fn(() => Promise.resolve()),
    },
    feedCollectionPost: {
      count: jest.fn(() => Promise.resolve(1)),
      findMany: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
    },
    feedReport: {
      findUnique: jest.fn((): Promise<unknown> => Promise.resolve(null)),
      upsert: jest.fn(() => Promise.resolve({})),
    },
  };
  const context = {
    viewer: jest.fn((id: string) =>
      Promise.resolve(viewerOf(options.viewerId ?? id, options.blockedIds)),
    ),
    fileUrl: jest.fn(() => Promise.resolve('https://files.example/signed')),
  };
  const presenter = { posts: jest.fn(() => Promise.resolve([])) };
  const alerts = { feedReported: jest.fn(() => Promise.resolve()) };
  const service = new FeedCollectionsService(
    prisma as unknown as PrismaService,
    context as unknown as FeedContextService,
    presenter as unknown as FeedPresenterService,
    alerts as unknown as AdminAlerts,
  );
  return { service, prisma, context, presenter, alerts };
}

async function codeOf(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof ApiException) return error.code;
    throw error;
  }
  throw new Error('Expected it to fail');
}

describe('FeedCollectionsService', () => {
  describe('create', () => {
    it('stores a trimmed title and the posts in the order picked', async () => {
      const { service, prisma } = setup();
      prisma.feedPost.findMany.mockResolvedValueOnce([{ id: POST_A }, { id: POST_B }]);
      const view = await service.create(AMARA, {
        title: '  Physics   notes ',
        postIds: [POST_B, POST_A, POST_B],
      });
      expect(prisma.feedCollection.create).toHaveBeenCalledWith({
        data: {
          ownerId: AMARA,
          title: 'Physics notes',
          posts: {
            create: [
              { postId: POST_B, position: 1 },
              { postId: POST_A, position: 2 },
            ],
          },
        },
      });
      expect(view).toMatchObject({ title: 'Physics notes', isMine: true, postCount: 0 });
    });

    it('counts and checks names only against live collections', async () => {
      const { service, prisma } = setup();
      await service.create(AMARA, { title: 'Notes', postIds: [] });
      expect(prisma.feedCollection.count).toHaveBeenNthCalledWith(1, {
        where: { ownerId: AMARA, status: 'LIVE' },
      });
      expect(prisma.feedCollection.count).toHaveBeenNthCalledWith(2, {
        where: { ownerId: AMARA, title: 'Notes', status: 'LIVE' },
      });
    });

    it('refuses a 21st collection', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.count.mockResolvedValueOnce(20);
      expect(await codeOf(service.create(AMARA, { title: 'More', postIds: [] }))).toBe(
        CODES.limitReached,
      );
      expect(prisma.feedCollection.create).not.toHaveBeenCalled();
    });

    it('refuses a name the candidate already uses', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
      expect(await codeOf(service.create(AMARA, { title: 'physics NOTES', postIds: [] }))).toBe(
        CODES.nameTaken,
      );
    });

    it('turns a racing duplicate into "name taken"', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.create.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: 'x' }),
      );
      expect(await codeOf(service.create(AMARA, { title: 'Notes', postIds: [] }))).toBe(
        CODES.nameTaken,
      );
    });

    it('only takes the candidate’s own posts that were not removed', async () => {
      const { service, prisma } = setup();
      prisma.feedPost.findMany.mockResolvedValueOnce([{ id: POST_A }]);
      expect(
        await codeOf(service.create(AMARA, { title: 'Notes', postIds: [POST_A, POST_B] })),
      ).toBe('VALIDATION_FAILED');
      expect(prisma.feedPost.findMany).toHaveBeenCalledWith({
        where: {
          id: { in: [POST_A, POST_B] },
          authorId: AMARA,
          status: { not: 'REMOVED' },
        },
        select: { id: true },
      });
    });
  });

  describe('list', () => {
    it('shows the owner every collection, others only ones with posts they may see', async () => {
      const rows = [collection('c-1', AMARA, 'Empty'), collection('c-2', AMARA, 'Full')];
      const links = [{ collectionId: 'c-2', postId: POST_A }];

      const owner = setup();
      owner.prisma.feedCollection.findMany.mockResolvedValueOnce(rows);
      owner.prisma.feedCollectionPost.findMany.mockResolvedValueOnce(links);
      const mine = await owner.service.list(AMARA, AMARA);
      expect(mine.items.map((item) => item.title)).toEqual(['Empty', 'Full']);

      const other = setup();
      other.prisma.feedCollection.findMany.mockResolvedValueOnce(rows);
      other.prisma.feedCollectionPost.findMany.mockResolvedValueOnce(links);
      other.prisma.feedPost.findMany.mockResolvedValueOnce([
        {
          id: POST_A,
          kind: 'POST',
          videoKey: null,
          videoContentType: null,
          posterKey: null,
          photos: [{ kind: 'PHOTO', fileKey: 'a.jpg', contentType: 'image/jpeg', posterKey: null }],
        },
      ]);
      const theirs = await other.service.list(KWAME, AMARA);
      expect(theirs.items).toEqual([
        expect.objectContaining({
          title: 'Full',
          isMine: false,
          postCount: 1,
          postIds: [POST_A],
          cover: { kind: 'photo', url: 'https://files.example/signed', posterUrl: null },
        }),
      ]);
    });

    it('leaves out removed collections, for their owner too', async () => {
      const { service, prisma } = setup();
      await service.list(AMARA, AMARA);
      expect(prisma.feedCollection.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { ownerId: AMARA, status: 'LIVE' } }),
      );
    });

    it('is "not found" when either blocked the other', async () => {
      const { service, prisma } = setup({ blockedIds: [AMARA] });
      expect(await codeOf(service.list(KWAME, AMARA))).toBe('feed.not_found');
      expect(prisma.feedCollection.findMany).not.toHaveBeenCalled();
    });

    it('is "not found" for an account that is not active', async () => {
      const { service, prisma } = setup();
      prisma.user.count.mockResolvedValueOnce(0);
      expect(await codeOf(service.list(KWAME, AMARA))).toBe('feed.not_found');
    });
  });

  describe('get', () => {
    it('hides someone else’s collection with nothing the viewer may see', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      expect(await codeOf(service.get(KWAME, 'c-1', undefined))).toBe('feed.not_found');
    });

    it('pages the posts in the owner’s order', async () => {
      const { service, prisma, presenter } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      prisma.feedCollectionPost.findMany.mockResolvedValueOnce([
        { collectionId: 'c-1', postId: POST_B },
        { collectionId: 'c-1', postId: POST_A },
      ]);
      prisma.feedPost.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([{ id: POST_A }, { id: POST_B }]);
      const page = await service.get(AMARA, 'c-1', undefined);
      expect(presenter.posts).toHaveBeenCalledWith(
        expect.anything(),
        [{ id: POST_B }, { id: POST_A }],
        { withComments: false },
      );
      expect(page.nextCursor).toBeNull();
      expect(page.collection.postIds).toEqual([POST_B, POST_A]);
    });

    it('is "not found" once removed, for its owner too', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValue(
        collection('c-1', AMARA, 'Notes', 'REMOVED'),
      );
      expect(await codeOf(service.get(AMARA, 'c-1', undefined))).toBe('feed.not_found');
      expect(await codeOf(service.get(KWAME, 'c-1', undefined))).toBe('feed.not_found');
      expect(await codeOf(service.update(AMARA, 'c-1', { title: 'Back' }))).toBe('feed.not_found');
      expect(await codeOf(service.remove(AMARA, 'c-1'))).toBe('feed.not_found');
    });

    it('refuses a cursor it did not make', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      expect(await codeOf(service.get(AMARA, 'c-1', 'bm9wZQ'))).toBe('VALIDATION_FAILED');
    });
  });

  describe('update and remove', () => {
    it('treat someone else’s collection as not there', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValue(collection('c-1', AMARA));
      expect(await codeOf(service.update(KWAME, 'c-1', { title: 'Mine now' }))).toBe(
        'feed.not_found',
      );
      expect(await codeOf(service.remove(KWAME, 'c-1'))).toBe('feed.not_found');
      expect(prisma.feedCollection.delete).not.toHaveBeenCalled();
    });

    it('deletes the owner’s collection', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      await service.remove(AMARA, 'c-1');
      expect(prisma.feedCollection.delete).toHaveBeenCalledWith({ where: { id: 'c-1' } });
    });
  });

  describe('report', () => {
    it('keeps one report per person, with the reason’s words and the note', async () => {
      const { service, prisma, alerts } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      await service.report(KWAME, 'c-1', 'harassment', '  Names a classmate. ');
      // The first report tells Feed administrators; a repeat would not.
      expect(alerts.feedReported).toHaveBeenCalledWith(
        { type: 'collection', id: 'c-1' },
        'Harassment or bullying',
      );
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      prisma.feedReport.findUnique.mockResolvedValueOnce({ id: 'r-1' });
      await service.report(KWAME, 'c-1', 'harassment', '  Names a classmate. ');
      expect(alerts.feedReported).toHaveBeenCalledTimes(1);
      expect(prisma.feedReport.upsert).toHaveBeenCalledWith({
        where: { reporterId_collectionId: { reporterId: KWAME, collectionId: 'c-1' } },
        create: {
          targetType: 'COLLECTION',
          collectionId: 'c-1',
          reporterId: KWAME,
          reason: 'Harassment or bullying',
          note: 'Names a classmate.',
        },
        update: {},
      });
    });

    it('refuses the candidate’s own collection', async () => {
      const { service, prisma } = setup();
      prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      expect(await codeOf(service.report(AMARA, 'c-1', 'spam', undefined))).toBe(
        'feed.not_allowed',
      );
      expect(prisma.feedReport.upsert).not.toHaveBeenCalled();
    });

    it('is "not found" when blocked, removed, or with nothing the reporter may see', async () => {
      const blocked = setup({ blockedIds: [AMARA] });
      blocked.prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      expect(await codeOf(blocked.service.report(KWAME, 'c-1', 'spam', undefined))).toBe(
        'feed.not_found',
      );

      const removed = setup();
      removed.prisma.feedCollection.findUnique.mockResolvedValueOnce(
        collection('c-1', AMARA, 'Notes', 'REMOVED'),
      );
      expect(await codeOf(removed.service.report(KWAME, 'c-1', 'spam', undefined))).toBe(
        'feed.not_found',
      );

      const empty = setup();
      empty.prisma.feedCollection.findUnique.mockResolvedValueOnce(collection('c-1', AMARA));
      empty.prisma.feedCollectionPost.count.mockResolvedValueOnce(0);
      expect(await codeOf(empty.service.report(KWAME, 'c-1', 'spam', undefined))).toBe(
        'feed.not_found',
      );
      for (const { prisma } of [blocked, removed, empty]) {
        expect(prisma.feedReport.upsert).not.toHaveBeenCalled();
      }
    });

    it('refuses a reason that doesn’t fit a title', async () => {
      const { service, prisma } = setup();
      expect(await codeOf(service.report(KWAME, 'c-1', 'falseInfo', undefined))).toBe(
        'VALIDATION_FAILED',
      );
      expect(prisma.feedCollection.findUnique).not.toHaveBeenCalled();
    });
  });
});
