import { REPORT_DUE_HOURS, addHours, atDay } from '@/features/feed-moderation/lib/time';
import type {
  CollectionItem,
  CollectionPost,
  ContentItem,
  FeedHistoryEntry,
  FeedModeration,
  FeedReport,
} from '@/features/feed-moderation/api/contract';
import { person } from '@tests/fixtures/feed-moderation/sample-people';

/**
 * Sample profile collections for mock mode and tests. Each holds some of its owner's own
 * sample posts and reels, so the links on the collection page open real sample items.
 */

type When = [dayOffset: number, clock: string];

type CollectionSeed = {
  number: string;
  title: string;
  owner: string;
  posts: ReadonlyArray<string>;
  made: When;
  status: CollectionItem['status'];
  reports?: number;
  report?: { reason: string; first: When; notes: ReadonlyArray<string> };
  /** Reports an admin already dismissed. */
  dismissed?: { by: string; at: When; reason: string };
  removed?: { by: string; at: When; reason: string };
};

const SEEDS: ReadonlyArray<CollectionSeed> = [
  {
    number: 'COLLECTION-41',
    title: 'Real SOE questions from today',
    owner: 'Musa Ibrahim',
    posts: ['POST-3094', 'REEL-2165'],
    made: [0, '07:30'],
    status: 'reported',
    reports: 3,
    report: {
      reason: 'Sharing questions from a live exam',
      first: [0, '08:10'],
      notes: [
        'The title says these are questions from a live sitting.',
        'People sitting this afternoon can see this.',
      ],
    },
  },
  {
    number: 'COLLECTION-40',
    title: 'Cardiac physiology',
    owner: 'Chidi Okafor',
    posts: ['REEL-2195', 'POST-3119'],
    made: [0, '06:45'],
    status: 'live',
  },
  {
    number: 'COLLECTION-39',
    title: 'Ward round losers',
    owner: 'Kevin Shaw',
    posts: ['POST-3096', 'REEL-2207'],
    made: [-1, '18:20'],
    status: 'reported',
    reports: 2,
    report: {
      reason: 'Harassment or bullying',
      first: [-1, '19:05'],
      notes: ['The title mocks the junior doctors on their ward.'],
    },
  },
  {
    number: 'COLLECTION-38',
    title: 'Buy my notes, message me',
    owner: 'Victor Ade',
    posts: ['POST-3058', 'REEL-2160'],
    made: [-2, '10:00'],
    status: 'removed',
    reports: 1,
    report: { reason: 'Spam or advertising', first: [-2, '10:40'], notes: [] },
    removed: {
      by: 'Tobi Okonkwo',
      at: [-2, '12:15'],
      reason: 'Selling notes breaks the feed rules.',
    },
  },
  {
    number: 'COLLECTION-37',
    title: 'Revision timetable',
    owner: 'Tom Walker',
    posts: ['POST-3106', 'REEL-2190'],
    made: [-3, '20:10'],
    status: 'live',
  },
  {
    number: 'COLLECTION-36',
    title: 'Physiology mnemonics',
    owner: 'Sarah Kelly',
    posts: ['POST-3088', 'REEL-2172'],
    made: [-4, '09:30'],
    status: 'live',
  },
  {
    number: 'COLLECTION-35',
    title: 'USMLE high yield',
    owner: 'Rahul Patel',
    posts: ['POST-3092', 'REEL-2184'],
    made: [-5, '16:00'],
    status: 'live',
    reports: 1,
    report: { reason: 'Spam or advertising', first: [-5, '17:00'], notes: [] },
    dismissed: {
      by: 'Daniel Ubani',
      at: [-5, '18:30'],
      reason: 'A study list, nothing is for sale.',
    },
  },
  {
    number: 'COLLECTION-34',
    title: 'Audit season',
    owner: 'Ben Turner',
    posts: ['POST-3087', 'REEL-2176'],
    made: [-8, '12:00'],
    status: 'live',
  },
  {
    number: 'COLLECTION-33',
    title: 'Cloud architecture diagrams',
    owner: 'Marcus Green',
    posts: ['POST-3104', 'REEL-2199'],
    made: [-12, '11:10'],
    status: 'live',
  },
];

function postsOf(numbers: ReadonlyArray<string>, content: ReadonlyArray<ContentItem>) {
  return numbers.flatMap((number): CollectionPost[] => {
    const item = content.find((candidate) => candidate.number === number);
    return item
      ? [
          {
            id: item.id,
            number: item.number,
            kind: item.kind,
            text: item.text,
            status: item.status,
          },
        ]
      : [];
  });
}

function collection(
  seed: CollectionSeed,
  content: ReadonlyArray<ContentItem>,
  base: Date,
): CollectionItem {
  const createdAt = atDay(seed.made[0], seed.made[1], base);
  const reports = seed.reports ?? 0;
  const firstAt = seed.report ? atDay(seed.report.first[0], seed.report.first[1], base) : null;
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
        at: atDay(seed.removed.at[0], seed.removed.at[1], base),
        reason: seed.removed.reason,
      }
    : null;
  const history: FeedHistoryEntry[] = [
    { at: createdAt, title: 'Collection made', detail: 'Showed on their profile at once.' },
  ];
  if (report && firstAt) {
    history.push({
      at: firstAt,
      title: reports === 1 ? 'Reported by 1 person' : `Reported by ${reports} people`,
      detail: report.reason,
    });
  }
  if (seed.dismissed) {
    history.push({
      at: atDay(seed.dismissed.at[0], seed.dismissed.at[1], base),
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
  const posts = postsOf(seed.posts, content);
  return {
    id: seed.number.toLowerCase(),
    number: seed.number,
    title: seed.title,
    owner: person(seed.owner),
    status: seed.status,
    postCount: posts.filter((post) => post.status !== 'removed').length,
    createdAt,
    updatedAt: createdAt,
    reports,
    report,
    moderation,
    posts,
    history,
  };
}

/** The sample collections, newest first, built on the sample posts and reels. */
export function sampleCollections(
  content: ReadonlyArray<ContentItem>,
  base: Date = new Date(),
): CollectionItem[] {
  return SEEDS.map((seed) => collection(seed, content, base)).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

/** Activity entries for the sample collections an admin already handled. */
export function sampleCollectionActivity(collections: ReadonlyArray<CollectionItem>) {
  return collections.flatMap((item) =>
    item.history
      .filter((line) => line.title.includes(' by '))
      .map((line) => {
        const isRemoved = line.title.startsWith('Removed');
        return {
          at: line.at,
          admin: line.title.slice(line.title.indexOf(' by ') + 4),
          area: 'collections' as const,
          action: isRemoved ? 'Removed collection' : 'Dismissed reports',
          target: item.number,
          person: item.owner.fullName,
          personExam: item.owner.exam,
          reason: line.detail,
          detail: null,
          told: isRemoved ? 'by email and in the app' : null,
          confirmedWithCode: isRemoved,
          link: { area: 'collections' as const, id: item.id },
        };
      }),
  );
}
