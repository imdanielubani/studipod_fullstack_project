import type { PrismaService } from '../../database/prisma.service';
import type { FeedActivityArea } from '../../database/prisma/generated/client';
import {
  feedActivityFields,
  isFeedActivityKey,
  loadFeedActivityLookups,
  type FeedActivityLookups,
} from './feed-activity-fields';

// The words of feed notices (see feed-notification-catalogue.ts): what the thing was, the
// reason the administrator gave, the outcome for people who reported it, and when a pause on
// posting ends. Notices carry only ids (an Activity entry or a pause); the words are read when
// the notice is shown or sent. Used by NotificationContentService for in-app rows and email.
// Likes, comments and replies (feed activity) get their words from feed-activity-fields.ts.

export interface FeedLookups {
  readonly activity: ReadonlyMap<
    string,
    { readonly area: FeedActivityArea; readonly action: string; readonly reason: string }
  >;
  readonly pauses: ReadonlyMap<string, { readonly until: Date; readonly reason: string }>;
  /** Posts and comments that likes, comments and replies refer to. */
  readonly feedActivity?: FeedActivityLookups;
}

const ITEM_NOUNS: Record<FeedActivityArea, string> = {
  POSTS: 'post',
  REELS: 'reel',
  COMMENTS: 'comment',
  PHOTOS: 'photo',
  ACCESS: 'posting',
  COLLECTIONS: 'collection',
  STORIES: 'story',
};

const str = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

export async function loadFeedLookups(
  prisma: PrismaService,
  items: readonly { readonly key: string; readonly data: Readonly<Record<string, unknown>> }[],
): Promise<FeedLookups> {
  const activityIds = new Set<string>();
  const pauseIds = new Set<string>();
  for (const item of items) {
    const activityId = str(item.data.feedActivityId);
    if (activityId) activityIds.add(activityId);
    const pauseId = str(item.data.feedPauseId);
    if (pauseId) pauseIds.add(pauseId);
  }
  const [activity, pauses, feedActivity] = await Promise.all([
    activityIds.size === 0
      ? Promise.resolve([])
      : prisma.feedActivity.findMany({
          where: { id: { in: [...activityIds] } },
          select: { id: true, area: true, action: true, reason: true },
        }),
    pauseIds.size === 0
      ? Promise.resolve([])
      : prisma.feedPostingPause.findMany({
          where: { id: { in: [...pauseIds] } },
          select: { id: true, until: true, reason: true, endReason: true },
        }),
    loadFeedActivityLookups(prisma, items),
  ]);
  return {
    activity: new Map(activity.map((row) => [row.id, row])),
    pauses: new Map(
      pauses.map((row) => [row.id, { until: row.until, reason: row.endReason ?? row.reason }]),
    ),
    feedActivity,
  };
}

/** What the people who reported it are told, from what was done. */
export function feedOutcomeOf(action: string): string {
  if (action.startsWith('Dismissed')) return 'It doesn’t break the feed rules, so it stays up.';
  if (action.startsWith('Hid')) return 'We hid it from the feed.';
  if (action.startsWith('Renamed')) return 'We gave it a new name.';
  if (action.endsWith('collection')) return 'We removed it from their profile.';
  if (action.endsWith('story')) return 'We removed their story.';
  return 'We removed it from the feed.';
}

/** "Tue 22 Dec 2026" in the reader's time zone (UTC when unknown). */
export function formatPauseEnd(at: Date, timeZone: string | null): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
      .format(at)
      .replace(',', '');
  try {
    return format(timeZone ?? 'UTC');
  } catch {
    return format('UTC');
  }
}

/** The template fields a feed notice adds (empty for every other key). */
export function feedFields(
  key: string,
  data: Readonly<Record<string, unknown>>,
  lookups: FeedLookups | undefined,
  timeZone: string | null,
): Record<string, string> {
  if (isFeedActivityKey(key)) return feedActivityFields(key, data, lookups?.feedActivity);
  if (!key.startsWith('feed.') || !lookups) return {};
  const fields: Record<string, string> = {};
  const activityId = str(data.feedActivityId);
  const activity = activityId ? lookups.activity.get(activityId) : undefined;
  if (activity) {
    fields.feedItem = ITEM_NOUNS[activity.area];
    fields.feedReason = activity.reason;
    fields.feedOutcome = feedOutcomeOf(activity.action);
  }
  const pauseId = str(data.feedPauseId);
  const pause = pauseId ? lookups.pauses.get(pauseId) : undefined;
  if (pause) {
    fields.pauseEnds = formatPauseEnd(pause.until, timeZone);
    fields.feedReason ??= pause.reason;
  }
  return fields;
}
