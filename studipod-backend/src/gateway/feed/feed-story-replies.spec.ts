import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import { repliableStory, storyReplyCards, unavailableStory } from './feed-story-replies';

const ME = '0193a0b4-0000-7000-8000-00000000000a';
const PARTNER = '0193a0b4-0000-7000-8000-00000000000b';
const STRANGER = '0193a0b4-0000-7000-8000-00000000000c';
const PHOTO = '0193a0b4-0000-7000-8000-0000000000d1';
const VIDEO = '0193a0b4-0000-7000-8000-0000000000d2';
const GONE = '0193a0b4-0000-7000-8000-0000000000d3';
const EXPIRES = new Date('2026-12-20T10:00:00.000Z');

interface StoryRow {
  id: string;
  ownerId: string;
  kind: 'PHOTO' | 'VIDEO';
  fileKey: string;
  contentType: string;
  posterKey: string | null;
  expiresAt: Date;
}

const photo: StoryRow = {
  id: PHOTO,
  ownerId: PARTNER,
  kind: 'PHOTO',
  fileKey: 'feed/partner/photo.jpg',
  contentType: 'image/jpeg',
  posterKey: null,
  expiresAt: EXPIRES,
};
const video: StoryRow = {
  id: VIDEO,
  ownerId: PARTNER,
  kind: 'VIDEO',
  fileKey: 'feed/partner/clip.mp4',
  contentType: 'video/mp4',
  posterKey: 'feed/partner/clip.jpg',
  expiresAt: EXPIRES,
};

function setup(stories: StoryRow[], blocked: string[] = []) {
  const findMany = jest.fn((args: { where: { AND: unknown[] } }) => {
    void args;
    return Promise.resolve(stories);
  });
  const prisma = {
    user: {
      findUniqueOrThrow: jest.fn(() =>
        Promise.resolve({ emailVerifiedAt: new Date(), onboarding: null }),
      ),
    },
    partnership: {
      findMany: jest.fn(() => Promise.resolve([{ userAId: ME, userBId: PARTNER }])),
    },
    connectionRequest: { findMany: jest.fn(() => Promise.resolve([])) },
    userBlock: {
      findMany: jest.fn(() =>
        Promise.resolve(blocked.map((id) => ({ blockerId: ME, blockedId: id }))),
      ),
    },
    feedMute: { findMany: jest.fn(() => Promise.resolve([])) },
    feedUnfollow: { findMany: jest.fn(() => Promise.resolve([])) },
    feedStory: { findMany },
  };
  const storage = {
    isPrivateConfigured: jest.fn(() => true),
    signedPrivateViewUrl: jest.fn((key: string) => Promise.resolve(`https://files.example/${key}`)),
  };
  return {
    prisma: prisma as unknown as PrismaService,
    storage: storage as unknown as ObjectStorage,
    findMany,
    signed: storage.signedPrivateViewUrl,
    configured: storage.isPrivateConfigured,
  };
}

describe('repliableStory', () => {
  it('asks only for live stories that have not run out, from active accounts', async () => {
    const { prisma, findMany } = setup([photo]);
    expect(await repliableStory(prisma, ME, PHOTO)).toEqual({ id: PHOTO, ownerId: PARTNER });
    const where = findMany.mock.calls[0]![0].where.AND[1] as Record<string, unknown>;
    expect(where).toMatchObject({ status: 'LIVE', owner: { status: 'ACTIVE' } });
    expect((where.expiresAt as { gt: unknown }).gt).toBeInstanceOf(Date);
  });

  it('refuses a story of someone who is not a partner', async () => {
    const { prisma } = setup([{ ...photo, ownerId: STRANGER }]);
    expect(await repliableStory(prisma, ME, PHOTO)).toBeNull();
  });

  it('refuses a partner’s story across a block', async () => {
    const { prisma } = setup([photo], [PARTNER]);
    expect(await repliableStory(prisma, ME, PHOTO)).toBeNull();
  });

  it('finds nothing for a story that ran out or was removed', async () => {
    const { prisma } = setup([]);
    expect(await repliableStory(prisma, ME, GONE)).toBeNull();
  });
});

describe('storyReplyCards', () => {
  it('shows the photo, or the video’s cover still, signed', async () => {
    const { prisma, storage, signed } = setup([photo, video]);
    const cards = await storyReplyCards(prisma, storage, ME, [PHOTO, VIDEO, PHOTO]);
    expect(cards.get(PHOTO)).toEqual({
      id: PHOTO,
      isAvailable: true,
      kind: 'photo',
      imageUrl: 'https://files.example/feed/partner/photo.jpg',
      ownerId: PARTNER,
      expiresAt: EXPIRES.toISOString(),
    });
    expect(cards.get(VIDEO)).toMatchObject({
      kind: 'video',
      imageUrl: 'https://files.example/feed/partner/clip.jpg',
    });
    expect(signed).toHaveBeenCalledWith('feed/partner/photo.jpg', 'image/jpeg', expect.any(Date));
    expect(signed).toHaveBeenCalledWith('feed/partner/clip.jpg', 'image/jpeg', expect.any(Date));
  });

  it('marks stories that ran out, were removed or can’t be seen unavailable, with no link', async () => {
    const { prisma, storage, signed } = setup([{ ...photo, ownerId: STRANGER }]);
    const cards = await storyReplyCards(prisma, storage, ME, [PHOTO, GONE]);
    expect(cards.get(PHOTO)).toEqual(unavailableStory(PHOTO));
    expect(cards.get(GONE)).toEqual(unavailableStory(GONE));
    expect(signed).not.toHaveBeenCalled();
  });

  it('shows no picture when files can’t be signed, or a video has no cover', async () => {
    const { prisma, storage, configured } = setup([{ ...video, posterKey: null }, photo]);
    expect((await storyReplyCards(prisma, storage, ME, [VIDEO])).get(VIDEO)).toMatchObject({
      isAvailable: true,
      imageUrl: null,
    });
    configured.mockReturnValue(false);
    expect((await storyReplyCards(prisma, storage, ME, [PHOTO])).get(PHOTO)).toMatchObject({
      isAvailable: true,
      imageUrl: null,
    });
  });

  it('asks nothing for no stories', async () => {
    const { prisma, storage, findMany } = setup([photo]);
    expect((await storyReplyCards(prisma, storage, ME, [])).size).toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });
});
