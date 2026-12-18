import {
  DISCOVER_REELS,
  FEED_REELS,
  feedPerson,
  ME_ID,
  MY_REELS,
  PARTNER_REEL_EXTRAS,
  REEL_MORE_COMMENTS,
} from '../../lib/sample-feed';
import { isFresh } from '../../lib/expiry';
import { useFeedCache } from '../../lib/feed-cache';
import type { FeedComment, FeedPerson, FeedPost, FeedReel } from '../../lib/types';

/**
 * Reels page and Partner reels (design 20B · Feed, sections 2 and 3): which reels each list
 * shows, how the partner viewer steps through them, and the small helpers the screens share.
 * Everything here is pure so it can be tested without rendering.
 */

export type ReelsTab = 'forYou' | 'partners';

/** `?preview=` states, so every frame of the design can be opened directly. */
export const REELS_PREVIEWS = ['loading', 'empty', 'error', 'partnersEmpty', 'noComments'] as const;
export type ReelsPreview = (typeof REELS_PREVIEWS)[number] | 'default';

export function parseReelsPreview(value: unknown): ReelsPreview {
  return REELS_PREVIEWS.find((preview) => preview === value) ?? 'default';
}

export function parseReelsTab(value: unknown): ReelsTab {
  return value === 'partners' ? 'partners' : 'forYou';
}

type Flags = Readonly<Record<string, true>>;

/** What hides a reel: not interested, reported, or its author muted or blocked. */
export type ReelHiding = {
  notInterested: Flags;
  reported: Flags;
  muted: Flags;
  blocked: Flags;
};

export function isReelVisible(reel: FeedReel, hiding: ReelHiding): boolean {
  // Reels leave the Reels page and partner reels 24 hours after they were posted.
  if (!isFresh(reel)) return false;
  return !(
    hiding.notInterested[reel.id] ||
    hiding.reported[reel.id] ||
    hiding.muted[reel.authorId] ||
    hiding.blocked[reel.authorId]
  );
}

export type PartnerReelGroup = { person: FeedPerson; reels: readonly FeedReel[] };

/**
 * Partner reels in the order of the row at the top of the Feed: your own reel first, then
 * each partner with their reels one after another (the newest sample reel, then any more).
 */
export function partnerReelGroups(): readonly PartnerReelGroup[] {
  const authors = [ME_ID, ...new Set(FEED_REELS.map((reel) => reel.authorId))];
  const all = [...MY_REELS, ...FEED_REELS, ...PARTNER_REEL_EXTRAS];
  return authors
    .map((authorId) => ({
      person: feedPerson(authorId),
      reels: all.filter((reel) => reel.authorId === authorId),
    }))
    .filter((group) => group.reels.length > 0);
}

/** The groups with the hidden reels taken out, dropping anyone left with none. */
export function visibleGroups(
  groups: readonly PartnerReelGroup[],
  hiding: ReelHiding,
): readonly PartnerReelGroup[] {
  return groups
    .map((group) => ({
      ...group,
      reels: group.reels.filter((reel) => isReelVisible(reel, hiding)),
    }))
    .filter((group) => group.reels.length > 0);
}

/** The Reels page lists: "Reels" (people preparing for your exams) or your partners' reels. */
export function reelsForTab(tab: ReelsTab): readonly FeedReel[] {
  if (tab === 'forYou') return DISCOVER_REELS;
  return partnerReelGroups()
    .filter((group) => group.person.id !== ME_ID)
    .flatMap((group) => group.reels);
}

/**
 * The reel a Feed post shows, when the post is a reel: the same person's reel with the same
 * video, from either Reels list. Tapping it in the Feed opens Reels at that reel.
 */
export function reelForPost(post: FeedPost): FeedReel | undefined {
  const media = post.media[0];
  if (media?.kind !== 'video' || !media.isReel) return undefined;
  // From the API, a reel in the Feed has the reel's own id.
  const loaded = useFeedCache.getState().reels[post.id];
  if (loaded) return loaded;
  return [...reelsForTab('partners'), ...reelsForTab('forYou')].find(
    (reel) => reel.authorId === post.authorId && reel.poster === media.poster,
  );
}

/**
 * The list a reel link opens in: the tab asked for, or, when the link names only a reel
 * (Copy link, Share), whichever list has that reel.
 */
export function tabForLink(tabParam: unknown, reelId: string | undefined): ReelsTab {
  if (tabParam !== undefined || !reelId) return parseReelsTab(tabParam);
  return reelsForTab('partners').some((reel) => reel.id === reelId) ? 'partners' : 'forYou';
}

/** Where a partner's reels start: the first one you have not watched, else the first. */
export function firstUnseenIndex(reels: readonly FeedReel[], seen: Flags): number {
  const index = reels.findIndex((reel) => !seen[reel.id]);
  return Math.max(index, 0);
}

export type PartnerPosition = { group: number; reel: number };

/**
 * The next reel: the partner's next one, else the first unwatched reel of the next partner
 * who still has something new (partners you have fully watched are skipped, as in the row's
 * grey tiles), else null (the end: back to the Feed).
 */
export function nextPosition(
  groups: readonly PartnerReelGroup[],
  position: PartnerPosition,
  seen: Flags,
): PartnerPosition | null {
  const group = groups[position.group];
  if (group && position.reel < group.reels.length - 1) {
    return { group: position.group, reel: position.reel + 1 };
  }
  const offset = groups
    .slice(position.group + 1)
    .findIndex((candidate) => candidate.reels.some((reel) => !seen[reel.id]));
  if (offset === -1) return null;
  const nextIndex = position.group + 1 + offset;
  return { group: nextIndex, reel: firstUnseenIndex(groups[nextIndex]!.reels, seen) };
}

/** The previous reel: the partner's previous one, else the previous partner's last one. */
export function previousPosition(
  groups: readonly PartnerReelGroup[],
  position: PartnerPosition,
): PartnerPosition | null {
  if (position.reel > 0) return { group: position.group, reel: position.reel - 1 };
  const previousGroup = groups[position.group - 1];
  if (!previousGroup) return null;
  return { group: position.group - 1, reel: previousGroup.reels.length - 1 };
}

const DEFAULT_REEL_MS = 30_000;

/** "0:58" or "1:04" in milliseconds; sample reels without a length play for 30 seconds. */
export function durationMs(duration: string): number {
  const match = /^(\d+):(\d{2})$/.exec(duration.trim());
  if (!match) return DEFAULT_REEL_MS;
  const total = Number(match[1]) * 60 + Number(match[2]);
  return total > 0 ? total * 1000 : DEFAULT_REEL_MS;
}

/** A reel's comments in the sample, including the longer lists the comments panel shows. */
export function sampleReelComments(reel: FeedReel): readonly FeedComment[] {
  return [...reel.comments, ...(REEL_MORE_COMMENTS[reel.id] ?? [])];
}

/** Store key for replies you add under a comment (kept apart from the reel's own comments). */
export function replyKey(reelId: string, commentId: string): string {
  return `${reelId}/replies/${commentId}`;
}

/** Store key for liking a comment (comment ids repeat between reels). */
export function commentLikeKey(reelId: string, commentId: string): string {
  return `${reelId}/comment/${commentId}`;
}

/**
 * The count beside "Comments": the reel's total when its comments are shown, plus yours.
 * A reel with no comments to show counts only yours, so the panel never says "4" over
 * "No comments yet".
 */
export function reelCommentTotal(reel: FeedReel, sampleShown: number, yoursShown: number): number {
  const base = sampleShown === 0 ? 0 : Math.max(reel.commentCount, sampleShown);
  return base + yoursShown;
}

export type Ago =
  | { unit: 'now' }
  | { unit: 'minutes' | 'hours' | 'days' | 'weeks'; count: number }
  | { unit: 'text'; text: string };

const AGO_UNITS = { m: 'minutes', h: 'hours', d: 'days', w: 'weeks' } as const;

/** Sample comment times ("2h", "45m", "now") as parts for "2 hours ago", "45 mins ago". */
export function parseAgo(ago: string): Ago {
  if (ago === 'now') return { unit: 'now' };
  const match = /^(\d+)([mhdw])$/.exec(ago);
  if (!match) return { unit: 'text', text: ago };
  return { unit: AGO_UNITS[match[2] as keyof typeof AGO_UNITS], count: Number(match[1]) };
}

/** Index kept inside a list (keyboard and buttons never step past either end). */
export function clampIndex(index: number, total: number): number {
  return Math.max(0, Math.min(total - 1, index));
}
