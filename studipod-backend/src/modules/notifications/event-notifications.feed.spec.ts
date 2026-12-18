import type { PrismaService } from '../../database/prisma.service';
import type { NotificationsProducer } from '../../queues/producers/notifications.producer';
import { EventNotifications } from './event-notifications.service';
import type { NotificationsService } from './notifications.service';

interface Options {
  readonly post?: { authorId: string; kind: string; author?: { status: string } } | null;
  readonly parent?: { authorId: string } | null;
  readonly blocks?: readonly { blockerId: string; blockedId: string }[];
  readonly statuses?: Record<string, string>;
  readonly alreadyLiked?: boolean;
  readonly grouped?: { isNew: boolean } | null;
  readonly fail?: boolean;
}

function setup(options: Options = {}) {
  const post =
    options.post === undefined
      ? { authorId: 'author', kind: 'POST', author: { status: 'ACTIVE' } }
      : options.post;
  const prisma = {
    feedPost: {
      findUnique: jest.fn(() =>
        options.fail ? Promise.reject(new Error('database down')) : Promise.resolve(post),
      ),
    },
    feedComment: {
      findUnique: jest.fn(() =>
        Promise.resolve(options.parent === undefined ? null : options.parent),
      ),
    },
    notification: {
      findFirst: jest.fn(() => Promise.resolve(options.alreadyLiked ? { id: 'n0' } : null)),
    },
    userBlock: { findMany: jest.fn(() => Promise.resolve(options.blocks ?? [])) },
    user: {
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve({ status: options.statuses?.[where.id] ?? 'ACTIVE' }),
      ),
    },
  };
  const notifications = {
    create: jest.fn(() => Promise.resolve({ id: 'n1' })),
    grouped: jest.fn(() =>
      Promise.resolve(options.grouped === undefined ? { isNew: true } : options.grouped),
    ),
  };
  const producer = { deliver: jest.fn(() => Promise.resolve(true)) };
  const notices = new EventNotifications(
    prisma as unknown as PrismaService,
    notifications as unknown as NotificationsService,
    producer as unknown as NotificationsProducer,
  );
  /** Who was told what, from the in-app rows made. */
  const told = () =>
    (notifications.create.mock.calls as unknown as [string, string, Record<string, string>][]).map(
      ([userId, key]) => `${userId}:${key}`,
    );
  return { notices, prisma, notifications, producer, told };
}

describe('EventNotifications: likes in the Feed', () => {
  it('tells the author in one notice per post and queues one push', async () => {
    const { notices, prisma, notifications, producer } = setup({
      post: { authorId: 'author', kind: 'REEL', author: { status: 'ACTIVE' } },
    });
    await notices.feedLiked('p1', 'liker');
    const ref = { postId: 'p1', actorId: 'liker', feedKind: 'reel' };
    expect(notifications.grouped).toHaveBeenCalledWith('author', 'feed.like', 'p1', ref);
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'feed.like',
      userId: 'author',
      ref,
    });
    // Each person counts once on a post, read or not.
    expect(prisma.notification.findFirst).toHaveBeenCalledWith({
      where: {
        userId: 'author',
        type: 'feed.like',
        threadKey: 'p1',
        data: { path: ['actorIds'], string_contains: 'liker' },
      },
      select: { id: true },
    });
  });

  it('adds later likes to the notice without another push within the hour', async () => {
    const { notices, notifications, producer } = setup({ grouped: { isNew: false } });
    await notices.feedLiked('p1', 'liker');
    expect(notifications.grouped).toHaveBeenCalled();
    expect(producer.deliver).not.toHaveBeenCalled();
  });

  it('never tells anyone twice when the same person likes, unlikes and likes again', async () => {
    const { notices, notifications, producer } = setup({ alreadyLiked: true });
    await notices.feedLiked('p1', 'liker');
    expect(notifications.grouped).not.toHaveBeenCalled();
    expect(producer.deliver).not.toHaveBeenCalled();
  });

  it('is silent for your own like, a missing post, an inactive author and blocks', async () => {
    const own = setup();
    await own.notices.feedLiked('p1', 'author');
    expect(own.notifications.grouped).not.toHaveBeenCalled();

    const missing = setup({ post: null });
    await missing.notices.feedLiked('p1', 'liker');
    expect(missing.notifications.grouped).not.toHaveBeenCalled();

    const suspended = setup({
      post: { authorId: 'author', kind: 'POST', author: { status: 'SUSPENDED' } },
    });
    await suspended.notices.feedLiked('p1', 'liker');
    expect(suspended.notifications.grouped).not.toHaveBeenCalled();

    const blocked = setup({ blocks: [{ blockerId: 'author', blockedId: 'liker' }] });
    await blocked.notices.feedLiked('p1', 'liker');
    expect(blocked.notifications.grouped).not.toHaveBeenCalled();
  });

  it('never throws, so the like still succeeds', async () => {
    const { notices, producer } = setup({ fail: true });
    await expect(notices.feedLiked('p1', 'liker')).resolves.toBeUndefined();
    expect(producer.deliver).not.toHaveBeenCalled();
  });
});

describe('EventNotifications: comments and replies in the Feed', () => {
  const comment = (authorId: string, repliedToId: string | null = null) => ({
    postId: 'p1',
    commentId: 'c9',
    authorId,
    repliedToId,
  });

  it('tells the post’s author about a comment, with the post and comment ids', async () => {
    const { notices, notifications, producer } = setup();
    await notices.feedCommented(comment('chidi'));
    const ref = { postId: 'p1', commentId: 'c9', actorId: 'chidi', feedKind: 'post' };
    expect(notifications.create).toHaveBeenCalledWith('author', 'feed.comment', ref);
    expect(producer.deliver).toHaveBeenCalledWith({
      notificationKey: 'feed.comment',
      userId: 'author',
      ref,
    });
  });

  it('tells the person replied to, and the post’s author once with a comment notice', async () => {
    const { notices, told } = setup({ parent: { authorId: 'amara' } });
    await notices.feedCommented(comment('chidi', 'c1'));
    expect(told()).toEqual(['amara:feed.reply', 'author:feed.comment']);
  });

  it('sends only the reply notice when the post’s author wrote the comment replied to', async () => {
    const { notices, told } = setup({ parent: { authorId: 'author' } });
    await notices.feedCommented(comment('chidi', 'c1'));
    expect(told()).toEqual(['author:feed.reply']);
  });

  it('never tells the person who wrote it', async () => {
    const ownPost = setup();
    await ownPost.notices.feedCommented(comment('author'));
    expect(ownPost.told()).toEqual([]);

    const ownComment = setup({ parent: { authorId: 'chidi' } });
    await ownComment.notices.feedCommented(comment('chidi', 'c1'));
    expect(ownComment.told()).toEqual(['author:feed.comment']);

    const replyOnOwnPost = setup({ parent: { authorId: 'amara' } });
    await replyOnOwnPost.notices.feedCommented(comment('author', 'c1'));
    expect(replyOnOwnPost.told()).toEqual(['amara:feed.reply']);
  });

  it('skips anyone blocked either way and anyone who isn’t active', async () => {
    const blocked = setup({
      parent: { authorId: 'amara' },
      blocks: [{ blockerId: 'amara', blockedId: 'chidi' }],
    });
    await blocked.notices.feedCommented(comment('chidi', 'c1'));
    expect(blocked.told()).toEqual(['author:feed.comment']);

    const inactive = setup({ statuses: { author: 'DEACTIVATED' } });
    await inactive.notices.feedCommented(comment('chidi'));
    expect(inactive.told()).toEqual([]);
    expect(inactive.producer.deliver).not.toHaveBeenCalled();
  });

  it('never throws, so the comment is still saved', async () => {
    const { notices, notifications } = setup({ fail: true });
    await expect(notices.feedCommented(comment('chidi'))).resolves.toBeUndefined();
    expect(notifications.create).not.toHaveBeenCalled();
  });
});
