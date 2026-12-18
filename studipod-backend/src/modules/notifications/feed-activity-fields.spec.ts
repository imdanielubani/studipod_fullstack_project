import type { PrismaService } from '../../database/prisma.service';
import {
  feedActivityFields,
  loadFeedActivityLookups,
  type FeedActivityLookups,
} from './feed-activity-fields';
import { feedFields } from './feed-notice-fields';

const lookups: FeedActivityLookups = {
  posts: new Map([
    ['p1', { kind: 'POST', text: 'My oxygen cascade\nnotes for Thursday', status: 'LIVE' }],
    ['r1', { kind: 'REEL', text: '', status: 'LIVE' }],
    ['gone', { kind: 'POST', text: 'Answers to the live paper', status: 'REMOVED' }],
  ]),
  comments: new Map([
    ['c1', { text: 'Brilliant, saving this for Thursday.', status: 'LIVE' }],
    ['c2', { text: 'Buy the answers here', status: 'REMOVED' }],
  ]),
};

describe('feedActivityFields', () => {
  it('names the item and gives one line of the caption and the comment', () => {
    expect(feedActivityFields('feed.comment', { postId: 'p1', commentId: 'c1' }, lookups)).toEqual({
      feedItem: 'post',
      postPreview: 'My oxygen cascade notes for Thursday',
      commentPreview: 'Brilliant, saving this for Thursday.',
    });
    expect(feedActivityFields('feed.like', { postId: 'r1' }, lookups)).toMatchObject({
      feedItem: 'reel',
      postPreview: '',
    });
  });

  it('repeats nothing StudiPod removed, and nothing from a deleted comment', () => {
    expect(feedActivityFields('feed.like', { postId: 'gone' }, lookups).postPreview).toBe('');
    expect(
      feedActivityFields('feed.reply', { postId: 'p1', commentId: 'c2' }, lookups).commentPreview,
    ).toBe('');
    expect(
      feedActivityFields('feed.reply', { postId: 'p1', commentId: 'deleted' }, lookups)
        .commentPreview,
    ).toBe('');
  });

  it('gives a liked comment its words, and none once it is removed or deleted', () => {
    expect(
      feedActivityFields('feed.comment-like', { postId: 'p1', commentId: 'c1' }, lookups),
    ).toMatchObject({ feedItem: 'post', commentPreview: 'Brilliant, saving this for Thursday.' });
    for (const commentId of ['c2', 'deleted']) {
      expect(
        feedActivityFields('feed.comment-like', { postId: 'p1', commentId }, lookups)
          .commentPreview,
      ).toBe('');
    }
  });

  it('falls back to the kind kept on the notice, and adds nothing for other keys', () => {
    expect(feedActivityFields('feed.like', { postId: 'x', feedKind: 'reel' }, undefined)).toEqual({
      feedItem: 'reel',
      commentPreview: '',
    });
    expect(feedActivityFields('feed.removed', { postId: 'p1' }, lookups)).toEqual({});
    expect(feedFields('feed.like', { postId: 'p1' }, undefined, null).feedItem).toBe('post');
  });
});

describe('loadFeedActivityLookups', () => {
  it('reads only the posts and comments that feed activity notices refer to', async () => {
    const prisma = {
      feedPost: {
        findMany: jest.fn(() =>
          Promise.resolve([{ id: 'p1', kind: 'POST', text: 'Notes', status: 'LIVE' }]),
        ),
      },
      feedComment: {
        findMany: jest.fn(() => Promise.resolve([{ id: 'c1', text: 'Nice', status: 'LIVE' }])),
      },
    };
    const result = await loadFeedActivityLookups(prisma as unknown as PrismaService, [
      { key: 'feed.comment', data: { postId: 'p1', commentId: 'c1' } },
      { key: 'feed.removed', data: { postId: 'p2' } },
    ]);
    expect(prisma.feedPost.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['p1'] } },
      select: { id: true, kind: true, text: true, status: true },
    });
    expect(result.posts.get('p1')?.text).toBe('Notes');
    expect(result.comments.get('c1')?.text).toBe('Nice');
  });

  it('asks nothing when no notice needs it', async () => {
    const prisma = { feedPost: { findMany: jest.fn() }, feedComment: { findMany: jest.fn() } };
    const result = await loadFeedActivityLookups(prisma as unknown as PrismaService, [
      { key: 'message.received', data: { messageId: 'm1' } },
    ]);
    expect(prisma.feedPost.findMany).not.toHaveBeenCalled();
    expect(prisma.feedComment.findMany).not.toHaveBeenCalled();
    expect(result.posts.size).toBe(0);
  });
});
