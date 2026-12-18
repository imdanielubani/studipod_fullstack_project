import { create } from 'zustand';

import { isFeedLive } from '../api';
import { apiId as apiIdOf } from '../api/adapt';
import { syncBlock, syncCancelRequest, syncFeed, syncLike, syncPartnerRequest } from './feed-sync';
import { FEED_REELS, MY_POSTS } from './sample-feed';
import type { FeedComment, FeedPost } from './types';

/**
 * What the candidate has done in the Feed during this visit: likes, saves, follows, hidden
 * and reported posts, muted and blocked people, new posts and comments. Changes show at once;
 * with the API each one is also sent (feed-sync), and put back if the server refuses. On the
 * sample nothing is sent, so a reload starts again from the sample.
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
  /** What the API says about things already loaded (saved, watched, muted, requested). */
  learn: (facts: {
    saved?: Readonly<Record<string, boolean>>;
    seenReels?: Readonly<Record<string, boolean>>;
    muted?: Readonly<Record<string, boolean>>;
    unfollowed?: Readonly<Record<string, boolean>>;
    requested?: Readonly<Record<string, boolean>>;
    /** Blocks made or undone elsewhere (Settings, Find partners). */
    blocked?: Readonly<Record<string, boolean>>;
  }) => void;
  /** Your posts as the API has them (your profile), newest first. */
  setMyPosts: (posts: readonly FeedPost[]) => void;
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

const IS_LIVE = isFeedLive();

/** Flags with each fact applied: true sets the flag, false clears it. */
function applyFacts(flags: Flags, facts: Readonly<Record<string, boolean>> | undefined): Flags {
  if (!facts) return flags;
  const next: Record<string, true> = { ...flags };
  for (const [id, isSet] of Object.entries(facts)) {
    if (isSet) next[id] = true;
    else delete next[id];
  }
  return next;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  likes: {},
  saved: {},
  requested: {},
  hidden: {},
  notInterested: {},
  reported: {},
  reportedPeople: {},
  muted: {},
  blocked: {},
  seenReels: IS_LIVE ? {} : INITIAL_SEEN,
  myPosts: IS_LIVE ? [] : MY_POSTS,
  deleted: {},
  addedComments: {},
  deletedComments: {},
  recentSearches: IS_LIVE
    ? []
    : ['oxygen cascade', 'Chidi Okafor', 'ultrasound artefacts', 'mock oral'],
  isMuted: true,

  toggleLike: (id, isLikedNow) => {
    const before = get().likes;
    set({ likes: { ...before, [id]: !isLikedNow } });
    syncLike(id, !isLikedNow, () => set({ likes: before }));
  },
  toggleSave: (id) => {
    const wasSaved = !!get().saved[id];
    const flip = () =>
      set((state) => ({
        saved: state.saved[id] ? withoutFlag(state.saved, id) : withFlag(state.saved, id),
      }));
    flip();
    syncFeed((api) => api.save(id, !wasSaved), flip);
  },
  requestPartner: (personId) => {
    set((state) => ({ requested: withFlag(state.requested, personId) }));
    syncPartnerRequest(personId, () =>
      set((state) => ({ requested: withoutFlag(state.requested, personId) })),
    );
  },
  cancelRequest: (personId) => {
    set((state) => ({ requested: withoutFlag(state.requested, personId) }));
    syncCancelRequest(personId, () =>
      set((state) => ({ requested: withFlag(state.requested, personId) })),
    );
  },
  hidePost: (id) => {
    set((state) => ({ hidden: withFlag(state.hidden, id) }));
    syncFeed(
      (api) => api.dismiss(id, 'hide'),
      () => set((state) => ({ hidden: withoutFlag(state.hidden, id) })),
    );
  },
  unhidePost: (id) => {
    set((state) => ({ hidden: withoutFlag(state.hidden, id) }));
    syncFeed((api) => api.undismiss(id));
  },
  markNotInterested: (id) => {
    set((state) => ({ notInterested: withFlag(state.notInterested, id) }));
    syncFeed(
      (api) => api.dismiss(id, 'notInterested'),
      () => set((state) => ({ notInterested: withoutFlag(state.notInterested, id) })),
    );
  },
  reportPost: (id) => set((state) => ({ reported: withFlag(state.reported, id) })),
  reportPerson: (personId) =>
    set((state) => ({ reportedPeople: withFlag(state.reportedPeople, personId) })),
  mute: (personId) => {
    set((state) => ({ muted: withFlag(state.muted, personId) }));
    syncFeed(
      (api) => api.mute(apiIdOf(personId), true),
      () => set((state) => ({ muted: withoutFlag(state.muted, personId) })),
    );
  },
  unmute: (personId) => {
    set((state) => ({ muted: withoutFlag(state.muted, personId) }));
    syncFeed(
      (api) => api.mute(apiIdOf(personId), false),
      () => set((state) => ({ muted: withFlag(state.muted, personId) })),
    );
  },
  block: (personId) => {
    const before = get();
    set((state) => ({
      blocked: withFlag(state.blocked, personId),
      requested: withoutFlag(state.requested, personId),
    }));
    syncBlock(personId, true, () => set({ blocked: before.blocked, requested: before.requested }));
  },
  unblock: (personId) => {
    set((state) => ({ blocked: withoutFlag(state.blocked, personId) }));
    syncBlock(personId, false, () =>
      set((state) => ({ blocked: withFlag(state.blocked, personId) })),
    );
  },
  unfollowed: {},
  unfollow: (personId) => {
    set((state) => ({ unfollowed: withFlag(state.unfollowed, personId) }));
    syncFeed(
      (api) => api.unfollow(apiIdOf(personId), true),
      () => set((state) => ({ unfollowed: withoutFlag(state.unfollowed, personId) })),
    );
  },
  refollow: (personId) => {
    set((state) => ({ unfollowed: withoutFlag(state.unfollowed, personId) }));
    syncFeed(
      (api) => api.unfollow(apiIdOf(personId), false),
      () => set((state) => ({ unfollowed: withFlag(state.unfollowed, personId) })),
    );
  },
  markReelSeen: (id) => {
    if (get().seenReels[id]) return;
    set((state) => ({ seenReels: withFlag(state.seenReels, id) }));
    syncFeed((api) => api.seen(id));
  },
  addPost: (post) => set((state) => ({ myPosts: [post, ...state.myPosts] })),
  updatePost: (post) =>
    set((state) => ({
      myPosts: state.myPosts.map((entry) => (entry.id === post.id ? post : entry)),
    })),
  deletePost: (id) => {
    const before = get();
    set((state) => ({
      deleted: withFlag(state.deleted, id),
      myPosts: state.myPosts.filter((entry) => entry.id !== id),
    }));
    syncFeed(
      (api) => api.deletePost(id),
      () => set({ deleted: before.deleted, myPosts: before.myPosts }),
    );
  },
  addComment: (targetId, comment) =>
    set((state) => ({
      addedComments: {
        ...state.addedComments,
        [targetId]: [...(state.addedComments[targetId] ?? []), comment],
      },
    })),
  deleteComment: (commentId) => {
    set((state) => ({ deletedComments: withFlag(state.deletedComments, commentId) }));
    syncFeed(
      (api) => api.deleteComment(commentId),
      () => set((state) => ({ deletedComments: withoutFlag(state.deletedComments, commentId) })),
    );
  },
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
  learn: (facts) =>
    set((state) => ({
      saved: applyFacts(state.saved, facts.saved),
      seenReels: applyFacts(state.seenReels, facts.seenReels),
      muted: applyFacts(state.muted, facts.muted),
      unfollowed: applyFacts(state.unfollowed, facts.unfollowed),
      requested: applyFacts(state.requested, facts.requested),
      blocked: applyFacts(state.blocked, facts.blocked),
    })),
  setMyPosts: (posts) => set({ myPosts: posts }),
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
