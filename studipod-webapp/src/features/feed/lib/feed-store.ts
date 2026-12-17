import { create } from 'zustand';

import { FEED_REELS, MY_POSTS } from './sample-feed';
import type { FeedComment, FeedPost } from './types';

/**
 * What the candidate has done in the Feed during this visit: likes, saves, follows, hidden
 * and reported posts, muted and blocked people, new posts and comments. Kept in memory only
 * (the Feed is not connected to the API yet), so a reload starts again from the sample.
 * Every action returns new objects; nothing is changed in place.
 */
type Flags = Readonly<Record<string, true>>;

type FeedState = {
  /** Likes that differ from the sample (true liked, false unliked). */
  likes: Readonly<Record<string, boolean>>;
  saved: Flags;
  /** People you sent a partner request to from the Feed ("Requested"). */
  requested: Flags;
  hidden: Flags;
  notInterested: Flags;
  reported: Flags;
  reportedPeople: Flags;
  muted: Flags;
  blocked: Flags;
  /** Study partners whose posts you unfollowed (you stay partners). */
  unfollowed: Flags;
  /** Reels you have watched (the grey outline). */
  seenReels: Flags;
  /** Your posts, newest first: the sample ones plus any shared during this visit. */
  myPosts: readonly FeedPost[];
  deleted: Flags;
  /** Comments you added, by post or reel id. */
  addedComments: Readonly<Record<string, readonly FeedComment[]>>;
  deletedComments: Flags;
  recentSearches: readonly string[];
  /** Feed videos start muted; one choice applies to all of them. */
  isMuted: boolean;

  toggleLike: (id: string, isLikedNow: boolean) => void;
  toggleSave: (id: string) => void;
  requestPartner: (personId: string) => void;
  cancelRequest: (personId: string) => void;
  hidePost: (id: string) => void;
  unhidePost: (id: string) => void;
  markNotInterested: (id: string) => void;
  reportPost: (id: string) => void;
  reportPerson: (personId: string) => void;
  mute: (personId: string) => void;
  unmute: (personId: string) => void;
  block: (personId: string) => void;
  unblock: (personId: string) => void;
  unfollow: (personId: string) => void;
  refollow: (personId: string) => void;
  markReelSeen: (id: string) => void;
  addPost: (post: FeedPost) => void;
  updatePost: (post: FeedPost) => void;
  deletePost: (id: string) => void;
  addComment: (targetId: string, comment: FeedComment) => void;
  deleteComment: (commentId: string) => void;
  addRecentSearch: (query: string) => void;
  removeRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  setMuted: (isMuted: boolean) => void;
};

const MAX_RECENT_SEARCHES = 8;

const withFlag = (flags: Flags, id: string): Flags => ({ ...flags, [id]: true });
const withoutFlag = (flags: Flags, id: string): Flags => {
  const { [id]: _removed, ...rest } = flags;
  return rest;
};

const INITIAL_SEEN = Object.fromEntries(
  FEED_REELS.filter((reel) => !reel.isNew).map((reel) => [reel.id, true] as const),
) as Flags;

export const useFeedStore = create<FeedState>((set) => ({
  likes: {},
  saved: {},
  requested: {},
  hidden: {},
  notInterested: {},
  reported: {},
  reportedPeople: {},
  muted: {},
  blocked: {},
  seenReels: INITIAL_SEEN,
  myPosts: MY_POSTS,
  deleted: {},
  addedComments: {},
  deletedComments: {},
  recentSearches: ['oxygen cascade', 'Chidi Okafor', 'ultrasound artefacts', 'mock oral'],
  isMuted: true,

  toggleLike: (id, isLikedNow) =>
    set((state) => ({ likes: { ...state.likes, [id]: !isLikedNow } })),
  toggleSave: (id) =>
    set((state) => ({
      saved: state.saved[id] ? withoutFlag(state.saved, id) : withFlag(state.saved, id),
    })),
  requestPartner: (personId) =>
    set((state) => ({ requested: withFlag(state.requested, personId) })),
  cancelRequest: (personId) =>
    set((state) => ({ requested: withoutFlag(state.requested, personId) })),
  hidePost: (id) => set((state) => ({ hidden: withFlag(state.hidden, id) })),
  unhidePost: (id) => set((state) => ({ hidden: withoutFlag(state.hidden, id) })),
  markNotInterested: (id) => set((state) => ({ notInterested: withFlag(state.notInterested, id) })),
  reportPost: (id) => set((state) => ({ reported: withFlag(state.reported, id) })),
  reportPerson: (personId) =>
    set((state) => ({ reportedPeople: withFlag(state.reportedPeople, personId) })),
  mute: (personId) => set((state) => ({ muted: withFlag(state.muted, personId) })),
  unmute: (personId) => set((state) => ({ muted: withoutFlag(state.muted, personId) })),
  block: (personId) =>
    set((state) => ({
      blocked: withFlag(state.blocked, personId),
      requested: withoutFlag(state.requested, personId),
    })),
  unblock: (personId) => set((state) => ({ blocked: withoutFlag(state.blocked, personId) })),
  unfollowed: {},
  unfollow: (personId) => set((state) => ({ unfollowed: withFlag(state.unfollowed, personId) })),
  refollow: (personId) => set((state) => ({ unfollowed: withoutFlag(state.unfollowed, personId) })),
  markReelSeen: (id) => set((state) => ({ seenReels: withFlag(state.seenReels, id) })),
  addPost: (post) => set((state) => ({ myPosts: [post, ...state.myPosts] })),
  updatePost: (post) =>
    set((state) => ({
      myPosts: state.myPosts.map((entry) => (entry.id === post.id ? post : entry)),
    })),
  deletePost: (id) =>
    set((state) => ({
      deleted: withFlag(state.deleted, id),
      myPosts: state.myPosts.filter((entry) => entry.id !== id),
    })),
  addComment: (targetId, comment) =>
    set((state) => ({
      addedComments: {
        ...state.addedComments,
        [targetId]: [...(state.addedComments[targetId] ?? []), comment],
      },
    })),
  deleteComment: (commentId) =>
    set((state) => ({ deletedComments: withFlag(state.deletedComments, commentId) })),
  addRecentSearch: (query) =>
    set((state) => {
      const trimmed = query.trim();
      if (!trimmed) return {};
      const rest = state.recentSearches.filter(
        (entry) => entry.toLowerCase() !== trimmed.toLowerCase(),
      );
      return { recentSearches: [trimmed, ...rest].slice(0, MAX_RECENT_SEARCHES) };
    }),
  removeRecentSearch: (query) =>
    set((state) => ({ recentSearches: state.recentSearches.filter((entry) => entry !== query) })),
  clearRecentSearches: () => set({ recentSearches: [] }),
  setMuted: (isMuted) => set({ isMuted }),
}));

/** Whether a post or reel is liked now, and its count including your like. */
export function likeState(
  likes: FeedState['likes'],
  id: string,
  baseCount: number,
  isLikedInSample = false,
): { isLiked: boolean; count: number } {
  const override = likes[id];
  const isLiked = override ?? isLikedInSample;
  const delta = Number(isLiked) - Number(isLikedInSample);
  return { isLiked, count: baseCount + delta };
}
