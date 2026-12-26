import { useMemo } from 'react';

import { profileCollections } from '../../fixtures/feed/profile-data';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { feedPerson, ME_ID } from '@/features/feed/lib/feed-people';
import { postsBy } from '../../fixtures/feed/sample-feed';
import type { FeedMedia, FeedPost } from '@/features/feed/lib/types';
import type { CollectionsApi } from '@/features/feed/api/collections-contract';
import type { ApiMedia, ApiPerson, ApiPost } from '@/features/feed/api/contract';
import { createMockCollectionsApi } from './mock-collections-api';

/**
 * Collections on the sample (development and tests without an API): the in-memory collections
 * API with the backend's rules, over your own sample posts. It starts with the collections the
 * sample builds for you (Reels and your subjects), so they open, change and go away like the
 * ones you make.
 */

type OwnPostsState = {
  myPosts: readonly FeedPost[];
  deleted: Readonly<Record<string, true>>;
};

/** Your posts in the sample, newest first: made this visit, then older ones, none deleted. */
function ownPostsOf({ myPosts, deleted }: OwnPostsState): readonly FeedPost[] {
  const ids = new Set(myPosts.map((post) => post.id));
  return [...myPosts, ...postsBy(ME_ID).filter((post) => !ids.has(post.id))].filter(
    (post) => !deleted[post.id],
  );
}

/** One of your own sample posts as it stands now, or undefined (someone else's or deleted). */
export function findOwnSamplePost(id: string): FeedPost | undefined {
  return ownPostsOf(useFeedStore.getState()).find((post) => post.id === id);
}

/** Your own sample posts for the collection editor to pick from; follows new and deleted posts. */
export function useOwnSamplePosts(): readonly FeedPost[] {
  const myPosts = useFeedStore((state) => state.myPosts);
  const deleted = useFeedStore((state) => state.deleted);
  return useMemo(() => ownPostsOf({ myPosts, deleted }), [myPosts, deleted]);
}

function toApiMedia(media: FeedMedia): ApiMedia {
  const common = { id: media.id, alt: media.alt, width: null, height: null };
  return media.kind === 'photo'
    ? { ...common, kind: 'photo', url: media.src, posterUrl: null, durationSeconds: null }
    : {
        ...common,
        kind: 'video',
        url: media.src ?? null,
        posterUrl: media.poster,
        durationSeconds: null,
      };
}

function self(): ApiPerson {
  const me = feedPerson(ME_ID);
  return {
    id: ME_ID,
    fullName: me.name,
    initials: me.initials,
    avatarUrl: me.photoUrl ?? null,
    profession: me.profession,
    exam: me.exam,
    relationship: 'you',
  };
}

/** What the collections rules read from a post: who made it, its state and its cover. */
function toApiPost(post: FeedPost): ApiPost {
  return {
    id: post.id,
    kind: 'post',
    author: self(),
    caption: post.caption,
    media: post.media.map(toApiMedia),
    video: null,
    aspect: post.aspect,
    audience: post.audience,
    exams: [],
    postedAt: post.postedAt ?? new Date(0).toISOString(),
    likeCount: post.likeCount,
    isLiked: post.isLikedByYou ?? false,
    likedBy: null,
    commentCount: post.commentCount,
    shareCount: post.shareCount,
    isSaved: post.isSavedByYou ?? false,
    isEdited: post.isEdited ?? false,
    commentsOff: post.areCommentsOff ?? false,
    isSeen: true,
    status: post.status ?? 'live',
    moderation: null,
    previewComments: [],
  };
}

export function createSampleCollectionsApi(): CollectionsApi {
  return createMockCollectionsApi({
    meId: ME_ID,
    postById: (id) => {
      const post = findOwnSamplePost(id);
      return post ? toApiPost(post) : undefined;
    },
    collections: profileCollections(feedPerson(ME_ID)).map((collection) => ({
      id: collection.id,
      ownerId: ME_ID,
      title: collection.title,
      postIds: [...collection.postIds],
    })),
  });
}
