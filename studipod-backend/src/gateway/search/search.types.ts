import type { SessionStatus } from '../../modules/bookings/bookings.constants';
import type { Relation } from '../partners/partner-views';
import type { MatchRank } from './search-match';
import type { SearchType } from './search.constants';

/** One result. `id` is what the webapp opens: a person, post, exam, group, session or chat. */
export interface SearchItemView {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string | null;
  /** People and chats: two letters for the avatar without a photo; groups: the group's. */
  readonly initials: string | null;
  readonly photoUrl: string | null;
  /** People: how they stand with the searcher. */
  readonly relation?: Relation;
  /** Exams: in the searcher's My exams. Groups: the searcher is a member. */
  readonly isMine?: boolean;
  /** Groups: how many members. */
  readonly memberCount?: number;
  /** Sessions: when it starts, and its status as Sessions shows it. */
  readonly startsAt?: string;
  readonly status?: SessionStatus;
  /** Chats: one-to-one or a study group's chat. Posts: a post or a reel. */
  readonly kind?: 'direct' | 'group' | 'post' | 'reel';
  /** Posts: a preview of the first photo or the reel's cover; null without one. */
  readonly thumbnailUrl?: string | null;
  /** Posts: when it was shared. */
  readonly createdAt?: string;
  /** Posts: who shared it. */
  readonly authorId?: string;
}

export interface SearchSectionView {
  readonly type: SearchType;
  readonly items: readonly SearchItemView[];
  /** Pass as `cursor` (with only this type) for the next results; null at the end. */
  readonly nextCursor: string | null;
}

export interface SearchView {
  /** The search as understood (trimmed). */
  readonly query: string;
  readonly sections: readonly SearchSectionView[];
}

/** A result with how well it matched, in the section's own order before ranking. */
export interface RankedItem {
  readonly item: SearchItemView;
  readonly rank: MatchRank;
}

/** What each section is asked for: the search, its words and the searcher. */
export interface SearchRequest {
  readonly userId: string;
  readonly query: string;
  /** Normalised (lower case, no accents) for names compared in memory or with `translate`. */
  readonly words: readonly string[];
  /** Lower case as typed, for `contains` filters in Prisma (accents kept). */
  readonly typedWords: readonly string[];
  readonly scanLimit: number;
}
