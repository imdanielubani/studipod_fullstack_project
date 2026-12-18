import { HttpStatus } from '@nestjs/common';
import { ApiException } from '../../common/exceptions/api.exception';
import {
  FEED_COLLECTION_TITLE_MAX,
  normaliseCollectionTitle,
} from '../../modules/feed/feed.constants';
import { feedNotFound } from './feed.errors';

// Profile collections: limits, error codes and the pure rules, tested without a database.

export const FEED_COLLECTION_RULES = {
  titleMax: FEED_COLLECTION_TITLE_MAX,
  /** Collections one candidate can have. */
  maxCollections: 20,
  /** Posts and reels in one collection. */
  maxPosts: 100,
  /** Posts on one page of a collection. */
  pageSize: 30,
} as const;

export const FEED_COLLECTION_ERROR_CODES = {
  nameTaken: 'feed.collection_name_taken',
  limitReached: 'feed.collection_limit_reached',
} as const;

const RULES = FEED_COLLECTION_RULES;
const CODES = FEED_COLLECTION_ERROR_CODES;

export const collectionNotFound = (): ApiException =>
  feedNotFound('This collection isn’t available.');

export const collectionNameTaken = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.nameTaken,
    message: 'You already have a collection with this name.',
  });

export const collectionLimitReached = (): ApiException =>
  new ApiException({
    status: HttpStatus.CONFLICT,
    code: CODES.limitReached,
    message: `You can have up to ${RULES.maxCollections} collections. Delete one to make another.`,
    meta: { max: RULES.maxCollections },
  });

/** Spaces at either end are dropped and runs of spaces inside become one. */
export function normaliseTitle(title: string): string {
  return normaliseCollectionTitle(title);
}

/** The same post twice keeps its first place. */
export function uniqueInOrder(ids: readonly string[]): string[] {
  return [...new Set(ids)];
}

/** Ids the candidate sent that aren't their own posts (or were removed). */
export function notOwned(ids: readonly string[], owned: Iterable<string>): string[] {
  const mine = new Set(owned);
  return ids.filter((id) => !mine.has(id));
}

/** A page of a collection: after this place (1-based) in its order. */
export function encodePositionCursor(position: number): string {
  return Buffer.from(`p|${position}`, 'utf8').toString('base64url');
}

/** The place in a `cursor` value; null when it isn't one we made. */
export function decodePositionCursor(value: string | undefined): number | null {
  if (!value) return null;
  const [tag, raw] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  const position = Number(raw);
  if (tag !== 'p' || !Number.isInteger(position) || position < 0) return null;
  return position;
}

/** What a cover is made from: the post's first photo or video, or a reel's video. */
export interface CoverSource {
  readonly kind: 'POST' | 'REEL';
  readonly videoKey: string | null;
  readonly videoContentType: string | null;
  readonly posterKey: string | null;
  readonly photos: readonly {
    readonly kind: 'PHOTO' | 'VIDEO';
    readonly fileKey: string;
    readonly contentType: string | null;
    readonly posterKey: string | null;
  }[];
}

export interface CoverFile {
  readonly kind: 'photo' | 'video';
  readonly key: string;
  readonly contentType: string;
  readonly posterKey: string | null;
}

/** The first post's first photo or video; null for a post with words only. */
export function coverFileOf(post: CoverSource | null): CoverFile | null {
  if (!post) return null;
  if (post.kind === 'REEL') {
    if (!post.videoKey) return null;
    return {
      kind: 'video',
      key: post.videoKey,
      contentType: post.videoContentType ?? 'video/mp4',
      posterKey: post.posterKey,
    };
  }
  const first = post.photos[0];
  if (!first) return null;
  const isVideo = first.kind === 'VIDEO';
  return {
    kind: isVideo ? 'video' : 'photo',
    key: first.fileKey,
    contentType: first.contentType ?? (isVideo ? 'video/mp4' : 'image/jpeg'),
    posterKey: first.posterKey,
  };
}
