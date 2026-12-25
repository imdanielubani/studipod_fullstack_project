import { REPORT_DUE_HOURS, addHours } from '@/features/feed-moderation/lib/time';
import type {
  ActivityEntry,
  FeedHistoryEntry,
  FeedModeration,
  FeedReport,
  StoryItem,
} from '@/features/feed-moderation/api/contract';
import { person } from './sample-people';

/**
 * Sample stories for mock mode and tests. Times count back from now in hours, so each story's
 * 24 hours run out the way they do in the app: the newest are live, the oldest have expired.
 */

/** How long a story shows to the owner's study partners. */
export const STORY_HOURS = 24;

type StorySeed = {
  number: string;
  owner: string;
  kind: StoryItem['kind'];
  text: string;
  /** Videos only. */
  seconds?: number;
  hoursAgo: number;
  views: number;
  status: StoryItem['status'];
  reports?: number;
  report?: { reason: string; hoursAgo: number; notes: ReadonlyArray<string> };
  /** Reports an admin already dismissed. */
  dismissed?: { by: string; hoursAgo: number; reason: string };
  removed?: { by: string; hoursAgo: number; reason: string };
};

const SEEDS: ReadonlyArray<StorySeed> = [
  {
    number: 'STORY-58',
    owner: 'Musa Ibrahim',
    kind: 'photo',
    text: 'Today’s SOE paper, page 2',
    hoursAgo: 1,
    views: 12,
    status: 'reported',
    reports: 3,
    report: {
      reason: 'Sharing questions from a live exam',
      hoursAgo: 0.5,
      notes: [
        'It is a photo of the paper people are sitting this afternoon.',
        'The questions can be read in full.',
      ],
    },
  },
  {
    number: 'STORY-57',
    owner: 'Chidi Okafor',
    kind: 'video',
    text: 'Day 12 of revision',
    seconds: 42,
    hoursAgo: 2,
    views: 9,
    status: 'live',
  },
  {
    number: 'STORY-56',
    owner: 'Kevin Shaw',
    kind: 'photo',
    text: 'Guess who fell asleep on the ward',
    hoursAgo: 5,
    views: 15,
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Harassment or bullying',
      hoursAgo: 4.8,
      notes: ['It shows a colleague asleep without their permission.'],
    },
  },
  {
    number: 'STORY-55',
    owner: 'Sarah Kelly',
    kind: 'photo',
    text: '',
    hoursAgo: 6,
    views: 4,
    status: 'live',
  },
  {
    number: 'STORY-54',
    owner: 'Victor Ade',
    kind: 'video',
    text: 'Notes for sale, message me',
    seconds: 18,
    hoursAgo: 8,
    views: 3,
    status: 'removed',
    reports: 1,
    report: { reason: 'Spam or advertising', hoursAgo: 7.5, notes: [] },
    removed: { by: 'Tobi Okonkwo', hoursAgo: 7, reason: 'Selling notes breaks the feed rules.' },
  },
  {
    number: 'STORY-53',
    owner: 'Priya Shah',
    kind: 'photo',
    text: 'Pharmacology flashcards',
    hoursAgo: 10,
    views: 7,
    status: 'live',
  },
  {
    number: 'STORY-52',
    owner: 'Tom Walker',
    kind: 'video',
    text: 'Morning ward round tips',
    seconds: 60,
    hoursAgo: 14,
    views: 21,
    status: 'live',
    reports: 1,
    report: { reason: 'Spam or advertising', hoursAgo: 13, notes: [] },
    dismissed: { by: 'Daniel Ubani', hoursAgo: 12, reason: 'Study tips, nothing is for sale.' },
  },
  {
    number: 'STORY-51',
    owner: 'Oliver Bennett',
    kind: 'photo',
    text: 'Step 1 timetable',
    hoursAgo: 20,
    views: 2,
    status: 'live',
  },
  {
    number: 'STORY-50',
    owner: 'Ethan Price',
    kind: 'photo',
    text: 'Answers to today’s mock',
    hoursAgo: 30,
    views: 11,
    status: 'expired',
    reports: 2,
    report: {
      reason: 'Sharing questions from a live exam',
      hoursAgo: 26,
      notes: ['The mock uses questions from the real paper.'],
    },
  },
  {
    number: 'STORY-49',
    owner: 'Alex Morgan',
    kind: 'video',
    text: 'Promo code for my course',
    seconds: 25,
    hoursAgo: 50,
    views: 6,
    status: 'removed',
    reports: 1,
    report: { reason: 'Spam or advertising', hoursAgo: 48, notes: [] },
    removed: {
      by: 'Grace Adeyemi',
      hoursAgo: 45,
      reason: 'Advertising a paid course breaks the feed rules.',
    },
  },
];

const hoursBefore = (base: Date, hours: number) =>
  new Date(base.getTime() - hours * 60 * 60 * 1000).toISOString();

function story(seed: StorySeed, base: Date): StoryItem {
  const createdAt = hoursBefore(base, seed.hoursAgo);
  const expiresAt = addHours(createdAt, STORY_HOURS);
  const firstAt = seed.report ? hoursBefore(base, seed.report.hoursAgo) : null;
  const report: FeedReport | null =
    seed.report && firstAt
      ? {
          reason: seed.report.reason,
          firstAt,
          dueAt: addHours(firstAt, REPORT_DUE_HOURS),
          notes: [...seed.report.notes],
        }
      : null;
  const moderation: FeedModeration | null = seed.removed
    ? {
        by: seed.removed.by,
        at: hoursBefore(base, seed.removed.hoursAgo),
        reason: seed.removed.reason,
      }
    : null;
  const reports = seed.reports ?? 0;
  const history: FeedHistoryEntry[] = [
    { at: createdAt, title: 'Story shared', detail: 'Showed to their study partners at once.' },
  ];
  if (report) {
    history.push({
      at: report.firstAt,
      title: reports === 1 ? 'Reported by 1 person' : `Reported by ${reports} people`,
      detail: report.reason,
    });
  }
  if (seed.dismissed) {
    history.push({
      at: hoursBefore(base, seed.dismissed.hoursAgo),
      title: `Reports dismissed by ${seed.dismissed.by}`,
      detail: seed.dismissed.reason,
    });
  }
  if (moderation) {
    history.push({
      at: moderation.at,
      title: `Removed by ${moderation.by}`,
      detail: moderation.reason,
    });
  }
  if (Date.parse(expiresAt) <= base.getTime()) {
    history.push({
      at: expiresAt,
      title: 'Expired',
      detail: 'Its 24 hours ended, so nobody sees it any more.',
    });
  }
  return {
    id: seed.number.toLowerCase(),
    number: seed.number,
    kind: seed.kind,
    text: seed.text,
    owner: person(seed.owner),
    status: seed.status,
    url: null,
    posterUrl: null,
    durationSeconds: seed.kind === 'video' ? (seed.seconds ?? null) : null,
    viewCount: seed.views,
    createdAt,
    expiresAt,
    reports,
    report,
    isOverdue:
      seed.status === 'reported' && report !== null && Date.parse(report.dueAt) < base.getTime(),
    moderation,
    history: history.sort((a, b) => a.at.localeCompare(b.at)),
  };
}

/** The sample stories, newest first. */
export function sampleStories(base: Date = new Date()): StoryItem[] {
  return SEEDS.map((seed) => story(seed, base)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

/** Activity entries for the sample stories an admin already handled. */
export function sampleStoryActivity(
  stories: ReadonlyArray<StoryItem>,
): Array<Omit<ActivityEntry, 'id'>> {
  return stories.flatMap((item) =>
    item.history
      .filter((line) => line.title.includes(' by '))
      .map((line) => {
        const isRemoved = line.title.startsWith('Removed');
        return {
          at: line.at,
          admin: line.title.slice(line.title.indexOf(' by ') + 4),
          area: 'stories' as const,
          action: isRemoved ? 'Removed story' : 'Dismissed reports on story',
          target: item.number,
          person: item.owner.fullName,
          personExam: item.owner.exam,
          reason: line.detail,
          detail: null,
          told: isRemoved ? 'by email and in the app' : null,
          confirmedWithCode: isRemoved,
          link: { area: 'stories' as const, id: item.id },
        };
      }),
  );
}
