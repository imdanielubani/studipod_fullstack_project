import type { AdminAlerts } from '../../modules/admin/bell/admin-alerts.service';
import { ApiException } from '../../common/exceptions/api.exception';
import type { PrismaService } from '../../database/prisma.service';
import type { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import {
  FEED_CANDIDATE_ERROR_CODES as CODES,
  FEED_STORY_RULES as RULES,
} from '../../modules/feed/feed.constants';
import type { FeedContextService, FeedViewer } from './feed-context.service';
import type { FeedPostingService } from './feed-posting.service';
import { FeedStoriesService } from './feed-stories.service';

const ME = '0193a0b4-0000-7000-8000-00000000000a';
const PARTNER = '0193a0b4-0000-7000-8000-00000000000b';
const STRANGER = '0193a0b4-0000-7000-8000-00000000000c';
const STORY = '0193a0b4-0000-7000-8000-0000000000d1';
const UPLOAD = '0193a0b4-0000-7000-8000-0000000000e1';

const viewer: FeedViewer = {
  id: ME,
  isEmailVerified: true,
  examIds: [],
  partnerIds: new Set([PARTNER]),
  requestedIds: new Set(),
  blockedIds: [],
  mutedIds: [],
  unfollowedIds: [],
};

function setup() {
  const prisma = {
    feedStory: {
      count: jest.fn(() => Promise.resolve(0)),
      findFirst: jest.fn((): Promise<unknown> => Promise.resolve(null)),
      findMany: jest.fn((): Promise<unknown[]> => Promise.resolve([])),
      delete: jest.fn(() => Promise.resolve({})),
    },
    feedUpload: { findFirst: jest.fn((): Promise<unknown> => Promise.resolve(null)) },
    feedStoryView: { upsert: jest.fn(() => Promise.resolve({})) },
    feedReport: {
      findUnique: jest.fn((): Promise<unknown> => Promise.resolve(null)),
      upsert: jest.fn(() => Promise.resolve({})),
    },
  };
  const storage = { deletePrivateObjectSafely: jest.fn(() => Promise.resolve()) };
  const context = {
    viewer: jest.fn(() => Promise.resolve(viewer)),
    people: jest.fn(() => Promise.resolve(new Map())),
    fileUrl: jest.fn(() => Promise.resolve('https://files.example/signed')),
  };
  const posting = { requireCanPost: jest.fn(() => Promise.resolve(viewer)) };
  const alerts = { feedReported: jest.fn(() => Promise.resolve()) };
  const service = new FeedStoriesService(
    prisma as unknown as PrismaService,
    storage as unknown as ObjectStorage,
    context as unknown as FeedContextService,
    posting as unknown as FeedPostingService,
    alerts as unknown as AdminAlerts,
  );
  return { service, prisma, storage, posting, alerts };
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

describe('FeedStoriesService', () => {
  it('refuses someone who isn’t a study partner without looking up stories', async () => {
    const { service, prisma } = setup();
    expect(await codeOf(service.personStories(ME, STRANGER))).toBe(CODES.notFound);
    expect(prisma.feedStory.findMany).not.toHaveBeenCalled();
  });

  it('refuses a new story after the daily limit', async () => {
    const { service, prisma } = setup();
    prisma.feedStory.count.mockResolvedValue(RULES.maxPerDay);
    expect(await codeOf(service.create(ME, { uploadId: UPLOAD }))).toBe(CODES.tooManyStories);
  });

  it('refuses an upload that isn’t the candidate’s', async () => {
    const { service } = setup();
    expect(await codeOf(service.create(ME, { uploadId: UPLOAD }))).toBe(CODES.uploadNotFound);
  });

  it('refuses a video longer than a story allows', async () => {
    const { service, prisma } = setup();
    prisma.feedUpload.findFirst.mockResolvedValue({
      id: UPLOAD,
      kind: 'VIDEO',
      durationSeconds: RULES.videoMaxSeconds + 1,
    });
    expect(await codeOf(service.create(ME, { uploadId: UPLOAD }))).toBe(CODES.videoTooLong);
  });

  it('checks the candidate can post before anything else', async () => {
    const { service, posting, prisma } = setup();
    posting.requireCanPost.mockRejectedValue(
      new ApiException({ status: 403, code: CODES.emailNotVerified, message: 'no' }),
    );
    expect(await codeOf(service.create(ME, { uploadId: UPLOAD }))).toBe(CODES.emailNotVerified);
    expect(prisma.feedUpload.findFirst).not.toHaveBeenCalled();
  });

  it('won’t let the owner report their own story', async () => {
    const { service, prisma } = setup();
    prisma.feedStory.findFirst.mockResolvedValue({ ownerId: ME });
    expect(await codeOf(service.report(ME, STORY, 'spam', undefined))).toBe(CODES.notAllowed);
    expect(prisma.feedReport.upsert).not.toHaveBeenCalled();
  });

  it('records a partner’s report once, as a story report', async () => {
    const { service, prisma, alerts } = setup();
    prisma.feedStory.findFirst.mockResolvedValue({ ownerId: PARTNER });
    await service.report(ME, STORY, 'spam', '  selling notes ');
    expect(alerts.feedReported).toHaveBeenCalledWith(
      { type: 'story', id: STORY },
      'Spam or advertising',
    );
    expect(prisma.feedReport.upsert).toHaveBeenCalledWith({
      where: { reporterId_storyId: { reporterId: ME, storyId: STORY } },
      create: expect.objectContaining({
        targetType: 'STORY',
        storyId: STORY,
        reason: 'Spam or advertising',
        note: 'selling notes',
      }) as unknown,
      update: {},
    });
  });

  it('doesn’t count the owner opening their own story', async () => {
    const { service, prisma } = setup();
    prisma.feedStory.findFirst.mockResolvedValue({ ownerId: ME });
    await service.markViewed(ME, STORY);
    expect(prisma.feedStoryView.upsert).not.toHaveBeenCalled();
  });

  it('deletes the candidate’s own story with its files', async () => {
    const { service, prisma, storage } = setup();
    prisma.feedStory.findFirst.mockResolvedValue({
      fileKey: 'feed/me/a.mp4',
      posterKey: 'feed/me/a-poster.jpg',
    });
    await service.remove(ME, STORY);
    expect(prisma.feedStory.delete).toHaveBeenCalledWith({ where: { id: STORY } });
    expect(storage.deletePrivateObjectSafely).toHaveBeenCalledTimes(2);
  });

  it('gives no ring for someone who isn’t a partner', async () => {
    const { service, prisma } = setup();
    await expect(service.ringFor(viewer, STRANGER)).resolves.toEqual({
      storyCount: 0,
      hasUnseen: false,
    });
    expect(prisma.feedStory.count).not.toHaveBeenCalled();
  });
});
