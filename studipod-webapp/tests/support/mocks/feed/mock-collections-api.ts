import { ApiError, COMMON_ERROR_CODES } from '@/lib/api/api-error';

import {
  COLLECTION_ERROR_CODES as CODES,
  COLLECTION_REPORT_REASONS,
  COLLECTION_RULES as RULES,
  type ApiCollection,
  type CollectionsApi,
} from '@/features/feed/api/collections-contract';
import { FEED_ERROR_CODES, type ApiPost } from '@/features/feed/api/contract';

/** Shown a page at a time, like the API. */
const PAGE_SIZE = 30;

type StoredCollection = {
  id: string;
  ownerId: string;
  title: string;
  postIds: string[];
  /** Removed by a moderator: gone for everyone, the owner too. */
  status?: 'live' | 'removed';
  createdAt: string;
  updatedAt: string;
};

/** A report the mock kept: one per person per collection, the first one wins. */
export type MockCollectionReport = {
  collectionId: string;
  reason: string;
  note: string | null;
};

export type MockCollectionsOptions = {
  /** The signed-in candidate. */
  meId: string;
  /** Every post the mock knows, the candidate's and other people's. */
  posts?: readonly ApiPost[];
  /** Or a lookup, for posts that come and go while it runs (the sample's own posts). */
  postById?: (id: string) => ApiPost | undefined;
  /** Collections that exist before the first call. */
  collections?: readonly Omit<StoredCollection, 'createdAt' | 'updatedAt'>[];
  /** People blocked either way: their collections are not available. */
  blockedIds?: readonly string[];
  /** Filled with each report sent, for tests to read. */
  reports?: MockCollectionReport[];
};

const notFound = () =>
  new ApiError({
    status: 404,
    code: CODES.notFound,
    message: 'This collection isn’t available.',
  });

const invalid = (field: string, issue: string, message: string) =>
  new ApiError({
    status: 400,
    code: COMMON_ERROR_CODES.validationFailed,
    message,
    fieldErrors: [{ field, issue }],
  });

const normalise = (title: string) => title.trim().replace(/\s+/g, ' ');

/**
 * The collections API in memory, with the backend's rules: titles 1 to 40 characters and
 * unique per person whatever the case, up to 20 collections of up to 100 of your own posts,
 * and only posts the viewer may see shown (here: every live post, and all of your own).
 */
export function createMockCollectionsApi(options: MockCollectionsOptions): CollectionsApi {
  const { meId } = options;
  const known = new Map((options.posts ?? []).map((post) => [post.id, post]));
  const posts = { get: options.postById ?? ((id: string) => known.get(id)) };
  let sequence = 0;
  const now = () => new Date(Date.UTC(2026, 11, 18, 9, 0, sequence++)).toISOString();
  let stored: StoredCollection[] = (options.collections ?? []).map((entry) => ({
    ...entry,
    createdAt: now(),
    updatedAt: now(),
  }));

  const isVisible = (post: ApiPost | undefined, ownerId: string): post is ApiPost =>
    !!post && post.status !== 'removed' && (ownerId === meId || post.status === 'live');

  const view = (entry: StoredCollection): ApiCollection => {
    const visible = entry.postIds.filter((id) => isVisible(posts.get(id), entry.ownerId));
    const first = visible[0] ? posts.get(visible[0]) : undefined;
    const media = first?.kind === 'reel' ? null : first?.media[0];
    return {
      id: entry.id,
      ownerId: entry.ownerId,
      title: entry.title,
      isMine: entry.ownerId === meId,
      postCount: visible.length,
      postIds: visible,
      cover:
        first?.kind === 'reel' && first.video
          ? { kind: 'video', url: first.video.url, posterUrl: first.video.posterUrl }
          : media
            ? { kind: media.kind, url: media.url, posterUrl: media.posterUrl }
            : null,
      createdAt: entry.createdAt,
      updatedAt: entry.updatedAt,
    };
  };

  const checkTitle = (title: string, exceptId?: string) => {
    if (!title) throw invalid('title', 'minLength', 'Give your collection a name.');
    if (title.length > RULES.titleMax) {
      throw invalid('title', 'maxLength', 'That name is too long.');
    }
    const lower = title.toLowerCase();
    const taken = stored.some(
      (entry) =>
        entry.ownerId === meId &&
        entry.id !== exceptId &&
        entry.status !== 'removed' &&
        entry.title.toLowerCase() === lower,
    );
    if (taken) {
      throw new ApiError({
        status: 409,
        code: CODES.nameTaken,
        message: 'You already have a collection with this name.',
      });
    }
  };

  const checkPosts = (ids: readonly string[]): string[] => {
    const unique = [...new Set(ids)];
    if (unique.length > RULES.maxPosts) {
      throw invalid('postIds', 'arrayMaxSize', 'Too many posts.');
    }
    const foreign = unique.some((id) => {
      const post = posts.get(id);
      return !post || post.author.id !== meId || post.status === 'removed';
    });
    if (foreign) throw invalid('postIds', 'isOwnPost', 'Only your own posts.');
    return unique;
  };

  const blocked = new Set(options.blockedIds ?? []);
  const reports = options.reports ?? [];

  /** A collection that is still up and not behind a block. */
  const findLive = (id: string): StoredCollection | undefined =>
    stored.find(
      (item) => item.id === id && item.status !== 'removed' && !blocked.has(item.ownerId),
    );

  const own = (id: string): StoredCollection => {
    const entry = findLive(id);
    if (!entry || entry.ownerId !== meId) throw notFound();
    return entry;
  };

  const list = (ownerId: string) => ({
    items: stored
      .filter((entry) => entry.ownerId === ownerId && entry.status !== 'removed')
      .filter((entry) => !blocked.has(entry.ownerId))
      .map(view)
      .filter((entry) => entry.isMine || entry.postCount > 0),
  });

  return {
    mine: async () => list(meId),
    personCollections: async (personId) => list(personId),
    collection: async (id, cursor) => {
      const entry = findLive(id);
      if (!entry) throw notFound();
      const collection = view(entry);
      if (!collection.isMine && collection.postCount === 0) throw notFound();
      const start = cursor ? Number(cursor) : 0;
      const ids = collection.postIds.slice(start, start + PAGE_SIZE);
      const end = start + ids.length;
      return {
        collection,
        items: ids.map((postId) => posts.get(postId)!),
        nextCursor: end < collection.postIds.length ? String(end) : null,
      };
    },
    create: async (input) => {
      const live = stored.filter((entry) => entry.ownerId === meId && entry.status !== 'removed');
      if (live.length >= RULES.maxCollections) {
        throw new ApiError({
          status: 409,
          code: CODES.limitReached,
          message: 'You can have up to 20 collections.',
          meta: { max: RULES.maxCollections },
        });
      }
      const title = normalise(input.title);
      checkTitle(title);
      const postIds = checkPosts(input.postIds);
      const at = now();
      const entry: StoredCollection = {
        id: `collection-${sequence}`,
        ownerId: meId,
        title,
        postIds,
        createdAt: at,
        updatedAt: at,
      };
      stored = [...stored, entry];
      return view(entry);
    },
    update: async (id, changes) => {
      const entry = own(id);
      const title = changes.title === undefined ? entry.title : normalise(changes.title);
      if (changes.title !== undefined) checkTitle(title, id);
      const postIds = changes.postIds ? checkPosts(changes.postIds) : entry.postIds;
      const next = { ...entry, title, postIds, updatedAt: now() };
      stored = stored.map((item) => (item.id === id ? next : item));
      return view(next);
    },
    remove: async (id) => {
      own(id);
      stored = stored.filter((item) => item.id !== id);
    },
    report: async (id, { reason, note }) => {
      if (!(COLLECTION_REPORT_REASONS as readonly string[]).includes(reason)) {
        throw invalid('reason', 'isIn', 'Choose a reason that fits a collection.');
      }
      const entry = findLive(id);
      if (!entry || (entry.ownerId !== meId && view(entry).postCount === 0)) throw notFound();
      if (entry.ownerId === meId) {
        throw new ApiError({
          status: 403,
          code: FEED_ERROR_CODES.notAllowed,
          message: 'You can’t report your own collection.',
        });
      }
      if (reports.some((item) => item.collectionId === id)) return;
      reports.push({ collectionId: id, reason, note: note?.trim() || null });
    },
  };
}
