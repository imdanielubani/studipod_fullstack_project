import { create } from 'zustand';

import type { FeedComment, FeedPerson, FeedPost, FeedReel } from './types';

/**
 * Everything the Feed has loaded from studipod-backend, by id: people, posts, reels and the
 * full comment lists the comments panels opened. The sample lookups (feedPerson, findPost)
 * read here first, so every screen shows the API's version of what it knows. Empty while
 * the Feed runs on the sample. Every update returns new objects.
 */
type FeedCache = {
  people: Readonly<Record<string, FeedPerson>>;
  posts: Readonly<Record<string, FeedPost>>;
  reels: Readonly<Record<string, FeedReel>>;
  /** Every comment on a post or reel (top level, with replies), by post or reel id. */
  comments: Readonly<Record<string, readonly FeedComment[]>>;
  remember: (entries: {
    people?: readonly FeedPerson[];
    posts?: readonly FeedPost[];
    reels?: readonly FeedReel[];
  }) => void;
  setComments: (parentId: string, comments: readonly FeedComment[]) => void;
  forget: (id: string) => void;
  clear: () => void;
};

const byId = <T extends { id: string }>(
  current: Readonly<Record<string, T>>,
  entries: readonly T[] | undefined,
): Readonly<Record<string, T>> =>
  entries?.length
    ? { ...current, ...Object.fromEntries(entries.map((entry) => [entry.id, entry])) }
    : current;

/** A person loaded before keeps what a later, shorter view doesn't say (bio, counts). */
const mergePeople = (
  current: Readonly<Record<string, FeedPerson>>,
  entries: readonly FeedPerson[] | undefined,
): Readonly<Record<string, FeedPerson>> => {
  if (!entries?.length) return current;
  const next = { ...current };
  for (const entry of entries) {
    const known = current[entry.id];
    next[entry.id] = known
      ? {
          ...known,
          ...entry,
          bio: entry.bio || known.bio,
          location: entry.location || known.location,
          joined: entry.joined || known.joined,
          postCount: Math.max(entry.postCount, known.postCount),
          followerCount: Math.max(entry.followerCount, known.followerCount),
          followingCount: Math.max(entry.followingCount, known.followingCount),
        }
      : entry;
  }
  return next;
};

export const useFeedCache = create<FeedCache>((set) => ({
  people: {},
  posts: {},
  reels: {},
  comments: {},
  remember: ({ people, posts, reels }) =>
    set((state) => ({
      people: mergePeople(state.people, people),
      posts: byId(state.posts, posts),
      reels: byId(state.reels, reels),
    })),
  setComments: (parentId, comments) =>
    set((state) => ({ comments: { ...state.comments, [parentId]: comments } })),
  forget: (id) =>
    set((state) => {
      const { [id]: _post, ...posts } = state.posts;
      const { [id]: _reel, ...reels } = state.reels;
      return { posts, reels };
    }),
  clear: () => set({ people: {}, posts: {}, reels: {}, comments: {} }),
}));

/** Replaces one person's counts exactly (a profile just loaded says them for sure). */
export function setPersonCounts(
  id: string,
  counts: Pick<FeedPerson, 'postCount' | 'followerCount' | 'followingCount'>,
): void {
  useFeedCache.setState((state) => {
    const known = state.people[id];
    return known ? { people: { ...state.people, [id]: { ...known, ...counts } } } : {};
  });
}
