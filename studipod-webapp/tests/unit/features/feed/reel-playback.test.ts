import { describe, expect, it } from 'vitest';

import {
  hasReachedEnd,
  isOutsideWindow,
  playbackRatio,
  trimWindow,
} from '@/features/feed/components/reels/reel-playback';
import { liveGroups } from '@/features/feed/components/reels/reel-live';
import { withComment } from '@/features/feed/components/reels/reel-comment-input';
import type { FeedComment, FeedPerson, FeedReel } from '@/features/feed/lib/types';

describe('reel trim window', () => {
  it('plays from where the reel was trimmed to where it ends, in seconds', () => {
    expect(trimWindow({ startMs: 2_000, endMs: 12_500 })).toEqual({ start: 2, end: 12.5 });
  });

  it('never plays past the end of the file', () => {
    expect(trimWindow({ startMs: 0, endMs: 60_000 }, 42)).toEqual({ start: 0, end: 42 });
  });

  it('plays the whole file when no end was set, and 30 seconds before it is known', () => {
    expect(trimWindow({}, 18)).toEqual({ start: 0, end: 18 });
    expect(trimWindow({ startMs: 5_000 })).toEqual({ start: 5, end: 35 });
  });

  it('keeps a window that ends before it starts playable', () => {
    expect(trimWindow({ startMs: 10_000, endMs: 4_000 })).toEqual({ start: 10, end: 40 });
  });
});

describe('reel progress and end', () => {
  const window = { start: 2, end: 12 };

  it('turns the video time into how far through the reel it is', () => {
    expect(playbackRatio(2, window)).toBe(0);
    expect(playbackRatio(7, window)).toBe(0.5);
    expect(playbackRatio(1, window)).toBe(0);
    expect(playbackRatio(30, window)).toBe(1);
    expect(playbackRatio(5, { start: 3, end: 3 })).toBe(0);
  });

  it('ends at the trimmed end, just before it, or when the file runs out', () => {
    expect(hasReachedEnd(11.5, window)).toBe(false);
    expect(hasReachedEnd(11.97, window)).toBe(true);
    expect(hasReachedEnd(12.4, window)).toBe(true);
    expect(hasReachedEnd(4, window, true)).toBe(true);
  });

  it('starts again from the trim when the video is outside it', () => {
    expect(isOutsideWindow(0, window)).toBe(true);
    expect(isOutsideWindow(2, window)).toBe(false);
    expect(isOutsideWindow(8, window)).toBe(false);
    expect(isOutsideWindow(12, window)).toBe(true);
  });
});

const person = (id: string) => ({ id, name: id }) as FeedPerson;
const reel = (id: string, authorId: string): FeedReel => ({
  id,
  authorId,
  poster: '',
  alt: '',
  caption: '',
  duration: '0:10',
  likeCount: 0,
  commentCount: 0,
  shareCount: 0,
  comments: [],
  ago: 'now',
  isNew: true,
});

describe('live partner reels', () => {
  it('puts your reels first, oldest first, then each partner with reels', () => {
    const groups = liveGroups(
      [reel('mine-new', 'me'), reel('mine-old', 'me')],
      [
        { person: person('p1'), reels: [reel('r1', 'p1')] },
        { person: person('p2'), reels: [] },
      ],
    );
    expect(groups.map((group) => group.person.id)).toEqual(['me', 'p1']);
    expect(groups[0]?.reels.map((entry) => entry.id)).toEqual(['mine-old', 'mine-new']);
  });

  it('leaves your group out when you have no reels', () => {
    const groups = liveGroups([], [{ person: person('p1'), reels: [reel('r1', 'p1')] }]);
    expect(groups.map((group) => group.person.id)).toEqual(['p1']);
  });
});

describe('a new reel comment', () => {
  const comment = (id: string, replies?: FeedComment[]): FeedComment => ({
    id,
    authorId: 'me',
    text: id,
    ago: 'now',
    likeCount: 0,
    ...(replies ? { replies } : {}),
  });

  it('goes at the end, or under the comment it answers', () => {
    const list = [comment('a'), comment('b', [comment('b1')])];
    expect(withComment(list, comment('c'), undefined).map((entry) => entry.id)).toEqual([
      'a',
      'b',
      'c',
    ]);
    const replied = withComment(list, comment('b2'), 'b');
    expect(replied[1]?.replies?.map((entry) => entry.id)).toEqual(['b1', 'b2']);
    expect(list[1]?.replies).toHaveLength(1);
  });
});
