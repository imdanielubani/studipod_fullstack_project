import type { BadgeTone } from '@/components/ui/badge';

import type {
  AccessStatus,
  CollectionStatus,
  CommentItem,
  CommentStatus,
  ContentItem,
  ContentStatus,
  DecisionKind,
  FeedReport,
  PhotoStatus,
  StoryItem,
  StoryStatus,
} from '../api/contract';
import { isWithinDays } from './time';

/** How the API names posts shared only with the author's study partners. */
const PARTNERS = 'Study partners';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);

/** "1 report", "3 reports". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** “Quoted” feed text. */
export const quoted = (text: string) => `“${text}”`;

type BadgeCopy = { label: string; tone: BadgeTone };

export const CONTENT_STATUS: Record<ContentStatus, BadgeCopy> = {
  live: { label: 'Live', tone: 'success' },
  reported: { label: 'Reported', tone: 'warning' },
  hidden: { label: 'Hidden', tone: 'neutral' },
  removed: { label: 'Removed', tone: 'danger' },
};

export const COMMENT_STATUS: Record<CommentStatus, BadgeCopy> = {
  live: CONTENT_STATUS.live,
  reported: CONTENT_STATUS.reported,
  removed: CONTENT_STATUS.removed,
};

export const PHOTO_STATUS: Record<PhotoStatus, BadgeCopy> = {
  live: CONTENT_STATUS.live,
  reported: CONTENT_STATUS.reported,
  removed: CONTENT_STATUS.removed,
};

export const COLLECTION_STATUS: Record<CollectionStatus, BadgeCopy> = {
  live: CONTENT_STATUS.live,
  reported: CONTENT_STATUS.reported,
  removed: CONTENT_STATUS.removed,
};

export const STORY_STATUS: Record<StoryStatus, BadgeCopy> = {
  live: CONTENT_STATUS.live,
  reported: CONTENT_STATUS.reported,
  removed: CONTENT_STATUS.removed,
  expired: { label: 'Expired', tone: 'neutral' },
};

export const ACCESS_STATUS: Record<AccessStatus, BadgeCopy> = {
  paused: { label: 'Paused', tone: 'warning' },
  ended: { label: 'Ended', tone: 'neutral' },
  restoredEarly: { label: 'Restored early', tone: 'success' },
};

/** "Question · 3 photos", "Reel · 0:58". */
export function contentKindLine(item: ContentItem): string {
  if (item.kind === 'reel') return `Reel · ${item.duration ?? ''}`;
  const photos = item.photoCount === 0 ? 'no photos' : plural(item.photoCount, 'photo');
  return `${item.category ?? 'Post'} · ${photos}`;
}

/** "Question in Final FRCA", "Reel shared with everyone", "Tip shared with study partners". */
export function contentWhere(item: ContentItem): string {
  const kind = item.kind === 'reel' ? 'Reel' : (item.category ?? 'Post');
  if (item.sharedWith === 'Everyone') return `${kind} shared with everyone`;
  if (item.sharedWith === PARTNERS) return `${kind} shared with study partners`;
  return `${kind} in ${item.sharedWith}`;
}

/** "0:42" from seconds. */
export function formatSeconds(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** "Photo", or "Video · 0:42". */
export function storyKindLine(item: Pick<StoryItem, 'kind' | 'durationSeconds'>): string {
  if (item.kind === 'photo') return 'Photo';
  return item.durationSeconds === null ? 'Video' : `Video · ${formatSeconds(item.durationSeconds)}`;
}

/** The story's words, or what it is when the owner added none. */
export function storyTitle(item: Pick<StoryItem, 'kind' | 'text'>): string {
  const text = item.text.trim();
  if (text) return text;
  return item.kind === 'video' ? 'Video with no words' : 'Photo with no words';
}

/** "3 people, not shown". */
export function reportedByLabel(reports: number): string {
  return `${plural(reports, 'person', 'people')}, not shown`;
}

/** "The 3 people who reported it". */
export function reportersPhrase(reports: number): string {
  return reports === 1
    ? 'the person who reported it'
    : `the ${formatCount(reports)} people who reported it`;
}

/** Reported, waiting and past the four-hour target. */
export function isOverdue(
  item: { status: string; report: FeedReport | null },
  now: Date = new Date(),
): boolean {
  return (
    item.status === 'reported' &&
    item.report !== null &&
    new Date(item.report.dueAt).getTime() < now.getTime()
  );
}

/** Size as "2.1 MB". */
export const formatSize = (megabytes: number) => `${megabytes.toFixed(1)} MB`;

export type PostedRange = 'any' | 'day' | 'week' | 'month';

export const POSTED_OPTIONS: ReadonlyArray<{ value: PostedRange; label: string }> = [
  { value: 'any', label: 'Any time' },
  { value: 'day', label: 'Last 24 hours' },
  { value: 'week', label: 'Last 7 days' },
  { value: 'month', label: 'Last 30 days' },
];

const RANGE_DAYS: Record<Exclude<PostedRange, 'any'>, number> = { day: 1, week: 7, month: 30 };

export function inRange(iso: string, range: PostedRange, now: Date = new Date()): boolean {
  return range === 'any' || isWithinDays(iso, RANGE_DAYS[range], now);
}

export const postedLabel = (range: PostedRange) =>
  POSTED_OPTIONS.find((option) => option.value === range)?.label ?? 'Any time';

/** Case-insensitive match on any of the texts. */
export function matches(search: string, ...texts: ReadonlyArray<string | null>): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return texts.some((text) => text?.toLowerCase().includes(needle));
}

/** "Showing 1–8 of 31 posts", or "Showing 4 of 4 posts" on one page. */
export function showingLabel(from: number, to: number, total: number, noun: string): string {
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return `Showing ${range} of ${formatCount(total)} ${noun}`;
}

/** "On Chidi Okafor’s post". */
export const onLine = (item: CommentItem) => `On ${item.onOwner}’s ${item.onKind}`;

const DECISION_LABELS: Record<DecisionKind, (noun: string) => string> = {
  remove: (noun) => `Remove ${noun}`,
  removeAndPause: (noun) => `Remove ${noun} and pause posting for 7 days`,
  hide: (noun) => `Hide ${noun}`,
  dismiss: () => 'Dismiss reports',
};

/** "Remove post and pause posting for 7 days". */
export function decisionLabel(kind: DecisionKind, noun: string): string {
  return DECISION_LABELS[kind](noun);
}
