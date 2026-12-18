import type { ApiPost } from './contract';

/**
 * Profile collections of studipod-backend (`/v1/feed/collections`, `/v1/feed/people/:id/
 * collections`): named sets of a candidate's own posts and reels. Everyone sees only the
 * posts in them they may see on that profile.
 */

export const COLLECTION_RULES = {
  titleMax: 40,
  maxCollections: 20,
  maxPosts: 100,
} as const;

export const COLLECTION_ERROR_CODES = {
  notFound: 'feed.not_found',
  nameTaken: 'feed.collection_name_taken',
  limitReached: 'feed.collection_limit_reached',
} as const;

export type ApiCollectionCover = {
  kind: 'photo' | 'video';
  url: string | null;
  /** Videos: the cover still. */
  posterUrl: string | null;
};

export type ApiCollection = {
  id: string;
  ownerId: string;
  title: string;
  isMine: boolean;
  /** Posts in it the viewer may see. */
  postCount: number;
  /** Those posts' ids, in the collection's order. */
  postIds: string[];
  cover: ApiCollectionCover | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiCollectionPage = {
  collection: ApiCollection;
  items: ApiPost[];
  nextCursor: string | null;
};

export type NewCollectionInput = { title: string; postIds: string[] };

/** `postIds`, when given, is the full ordered list after the change. */
export type CollectionChanges = { title?: string; postIds?: string[] };

export type CollectionsApi = {
  /** The signed-in candidate's own collections, empty ones included. */
  mine: () => Promise<{ items: ApiCollection[] }>;
  /** Someone's collections as the viewer sees them (empty ones left out). */
  personCollections: (personId: string) => Promise<{ items: ApiCollection[] }>;
  collection: (id: string, cursor?: string) => Promise<ApiCollectionPage>;
  create: (input: NewCollectionInput) => Promise<ApiCollection>;
  update: (id: string, changes: CollectionChanges) => Promise<ApiCollection>;
  remove: (id: string) => Promise<void>;
};
