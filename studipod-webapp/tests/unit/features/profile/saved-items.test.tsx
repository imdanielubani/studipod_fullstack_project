import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { useSavedItems } from '@/features/profile/components/use-own-posts';
import { isFresh } from '@/features/feed/lib/expiry';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { FEED_POSTS, FEED_REELS } from '@/features/feed/lib/sample-feed';

const INITIAL_FEED = useFeedStore.getState();

beforeEach(() => {
  useFeedStore.setState(INITIAL_FEED, true);
});

describe('saved posts and reels', () => {
  it('keeps what you saved after it leaves the Feed at 24 hours', () => {
    const oldPost = FEED_POSTS.find((post) => !isFresh(post))!;
    const reel = FEED_REELS[0]!;
    act(() => {
      useFeedStore.getState().toggleSave(oldPost.id);
      useFeedStore.getState().toggleSave(reel.id);
    });
    const { result } = renderHook(() => useSavedItems());
    expect(
      result.current.map((item) => (item.kind === 'post' ? item.post.id : item.reel.id)),
    ).toEqual([oldPost.id, reel.id]);
  });
});
