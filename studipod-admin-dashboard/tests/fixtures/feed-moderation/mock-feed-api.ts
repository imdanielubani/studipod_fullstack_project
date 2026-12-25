import { ApiError } from '@/services/http/api-error';

import { inRange, matches } from '@/features/feed-moderation/lib/format';
import { isWithinDays } from '@/features/feed-moderation/lib/time';
import {
  COLLECTION_TITLE_MAX,
  FEED_ERROR_CODES,
  FEED_PAGE_SIZE,
  type AccessItem,
  type AccessQuery,
  type ActivityArea,
  type ActivityEntry,
  type ActivityQuery,
  type CollectionItem,
  type CollectionQuery,
  type CollectionTab,
  type CommentItem,
  type CommentQuery,
  type CommentTab,
  type ContentItem,
  type ContentQuery,
  type ContentTab,
  type FeedApi,
  type FeedChallenge,
  type FeedChange,
  type FeedChangeResult,
  type FeedState,
  type PhotoItem,
  type PhotoQuery,
  type PhotoTab,
  type StoryItem,
  type StoryQuery,
  type StoryTab,
} from '@/features/feed-moderation/api/contract';
import { createSampleFeed } from '@tests/fixtures/feed-moderation/sample-data';
import { applyChange } from '@tests/fixtures/feed-moderation/store';

/** The code that confirms a change in mock mode. */
export const MOCK_FEED_CODE = '123456';

const LATENCY_MS = 350;
const SECOND_MS = 1000;
const DAY_MS = 24 * 60 * 60 * SECOND_MS;
const CODE_LIFETIME_MS = 10 * 60 * SECOND_MS;
const RESEND_AFTER_MS = 60 * SECOND_MS;
const CODE_ATTEMPTS = 5;
const MOCK_ACTOR = 'Daniel Ubani';
const MASKED_EMAIL = 'd••••@studipod.com';
const ENDS_DAYS = { week: 7, month: 30 } as const;
const WHEN_DAYS = { week: 7, month: 30, year: 365 } as const;

const CHALLENGE = {
  incorrect: 'CODE_INCORRECT',
  expired: 'CODE_EXPIRED',
  gone: 'CHALLENGE_EXPIRED',
  tooSoon: 'RESEND_TOO_SOON',
  locked: 'ACCOUNT_LOCKED',
} as const;

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

/** Reported posts, reels, comments, photos, collections and stories: the sidebar count. */
export function waitingCount(state: FeedState): number {
  return (
    state.content.filter((item) => item.status === 'reported').length +
    state.comments.filter((item) => item.status === 'reported').length +
    state.photos.filter((item) => item.status === 'reported').length +
    state.collections.filter((item) => item.status === 'reported').length +
    state.stories.filter((item) => item.status === 'reported').length
  );
}

const isOverdue = (item: { status: string; report: { dueAt: string } | null }, now: number) =>
  item.status === 'reported' && item.report !== null && Date.parse(item.report.dueAt) < now;

/** One page of rows, its tab counts and the page numbers, as the endpoints return them. */
function pageOf<T, K extends string>(
  filtered: ReadonlyArray<T>,
  tabs: Record<K, (item: T) => boolean>,
  tab: K,
  page: number,
) {
  const rows = filtered.filter(tabs[tab]);
  const start = (Math.max(1, page) - 1) * FEED_PAGE_SIZE;
  const counts = Object.fromEntries(
    Object.entries<(item: T) => boolean>(tabs).map(([key, test]) => [
      key,
      filtered.filter(test).length,
    ]),
  ) as Record<K, number>;
  return {
    items: rows.slice(start, start + FEED_PAGE_SIZE),
    page,
    pageSize: FEED_PAGE_SIZE,
    total: rows.length,
    counts,
  };
}

/** "all", "everyone", "partners" or an exam (mock exam ids are their names). */
const sharedWithMatches = (filter: string, sharedWith: string) => {
  if (filter === 'all') return true;
  if (filter === 'everyone') return sharedWith === 'Everyone';
  if (filter === 'partners') return sharedWith === 'Study partners';
  return sharedWith === filter;
};

const CONTENT_TABS: Record<ContentTab, (item: ContentItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  hidden: (item) => item.status === 'hidden',
  removed: (item) => item.status === 'removed',
};
const COMMENT_TABS: Record<CommentTab, (item: CommentItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  removed: (item) => item.status === 'removed',
};
const needsDescription = (item: PhotoItem) =>
  item.description === null && item.status !== 'removed';
const PHOTO_TABS: Record<PhotoTab, (item: PhotoItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  noDescription: needsDescription,
  removed: (item) => item.status === 'removed',
};
const COLLECTION_TABS: Record<CollectionTab, (item: CollectionItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  removed: (item) => item.status === 'removed',
};

/** A collection with its posts and history left out, as lists return it. */
const listedCollection = (item: CollectionItem): CollectionItem => ({
  ...item,
  posts: [],
  history: [],
});

function titleInvalid(issue: string): never {
  throw new ApiError({
    status: 400,
    code: 'VALIDATION_FAILED',
    message: 'Some fields are missing or invalid.',
    requestId: 'mock_req',
    fieldErrors: [{ field: 'title', issue }],
  });
}

const sameTitle = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** The checks the collection endpoints make before they change anything (or send a code). */
function checkCollection(
  collections: ReadonlyArray<CollectionItem>,
  change: Extract<FeedChange, { kind: 'collection' }>,
): void {
  const item = collections.find((candidate) => candidate.id === change.id);
  if (!item) fail(404, FEED_ERROR_CODES.notFound, 'We couldn’t find this collection.');
  const ownerHasLive = (title: string) =>
    collections.some(
      (other) =>
        other.id !== item.id &&
        other.owner.id === item.owner.id &&
        other.status !== 'removed' &&
        sameTitle(other.title, title),
    );
  switch (change.action) {
    case 'dismiss':
      if (item.status !== 'reported') {
        fail(
          409,
          FEED_ERROR_CODES.alreadyDecided,
          'Nothing is waiting for a decision on this item.',
        );
      }
      return;
    case 'rename': {
      const title = (change.title ?? '').trim();
      if (!title || title.length > COLLECTION_TITLE_MAX) {
        titleInvalid('length');
      }
      if (title === item.title) {
        titleInvalid('unchanged');
      }
      if (ownerHasLive(title)) {
        fail(409, FEED_ERROR_CODES.invalidState, 'They already have a collection with this name.');
      }
      return;
    }
    case 'remove':
      if (item.status === 'removed') {
        fail(409, FEED_ERROR_CODES.invalidState, 'Only live collections can be removed.');
      }
      return;
    case 'restore':
      if (item.status !== 'removed') {
        fail(409, FEED_ERROR_CODES.invalidState, 'This collection isn’t removed.');
      }
      if (ownerHasLive(item.title)) {
        fail(
          409,
          FEED_ERROR_CODES.invalidState,
          'They have made another collection with this name since. Rename this one first.',
        );
      }
  }
}

const STORY_TABS: Record<StoryTab, (item: StoryItem) => boolean> = {
  all: () => true,
  reported: (item) => item.reports > 0,
  removed: (item) => item.status === 'removed',
};

const storyNotFound = (): never =>
  fail(404, FEED_ERROR_CODES.notFound, 'We couldn’t find this story.');

/** The checks the story endpoints make before they change anything (or send a code). */
function checkStory(
  stories: ReadonlyArray<StoryItem>,
  change: Extract<FeedChange, { kind: 'story' }>,
  now: number,
): void {
  const item = stories.find((candidate) => candidate.id === change.id) ?? storyNotFound();
  switch (change.action) {
    case 'dismiss':
      if (item.status !== 'reported') {
        fail(
          409,
          FEED_ERROR_CODES.alreadyDecided,
          'Nothing is waiting for a decision on this item.',
        );
      }
      return;
    case 'remove':
      if (item.status !== 'live' && item.status !== 'reported') {
        fail(409, FEED_ERROR_CODES.invalidState, 'Only live stories can be removed.');
      }
      return;
    case 'restore':
      if (item.status !== 'removed') {
        fail(409, FEED_ERROR_CODES.invalidState, 'This story isn’t removed.');
      }
      if (Date.parse(item.expiresAt) <= now) {
        fail(
          409,
          FEED_ERROR_CODES.invalidState,
          'This story ran out, so nobody can see it any more.',
        );
      }
  }
}

const isPaused = (item: AccessItem) => item.status === 'paused';
const ACCESS_TABS = { paused: isPaused, ended: (item: AccessItem) => !isPaused(item) };

function endsWithin(item: AccessItem, ends: AccessQuery['ends'], now: number): boolean {
  if (ends === 'any') return true;
  return Math.abs(Date.parse(item.until) - now) <= ENDS_DAYS[ends] * DAY_MS;
}

/** Changes that ask for the emailed code first, as the endpoints do. */
function needsCode(change: FeedChange): boolean {
  switch (change.kind) {
    case 'content':
    case 'comment':
    case 'collection':
    case 'story':
      return change.action === 'remove';
    case 'decide':
    case 'pause':
    case 'changeEnd':
      return true;
    default:
      return false;
  }
}

type Pending = {
  change: FeedChange;
  challenge: FeedChallenge;
  attemptsLeft: number;
};

/**
 * FeedApi on the sample feed, for mock mode and tests. Each call returns what the endpoint
 * would, and changes are kept for as long as the page is open.
 */
export function createMockFeedApi({ latencyMs = LATENCY_MS } = {}): FeedApi {
  let state = createSampleFeed();
  let pending: Pending | null = null;
  let challengeCount = 0;

  const respond = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(structuredClone(value)), latencyMs));
  const later = <T>(work: () => T): Promise<T> =>
    new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          resolve(structuredClone(work()));
        } catch (error) {
          reject(error);
        }
      }, latencyMs),
    );

  const notFound = (): never =>
    fail(404, FEED_ERROR_CODES.notFound, 'This item doesn’t exist or was deleted.');

  const resultOf = (change: FeedChange): FeedChangeResult => {
    switch (change.kind) {
      case 'content': {
        const item = state.content.find((candidate) => candidate.id === change.id);
        return { area: item?.kind === 'reel' ? 'reels' : 'posts', id: change.id };
      }
      case 'comment':
        return { area: 'comments', id: change.id };
      case 'photo':
        return { area: 'photos', id: change.id };
      case 'collection':
        return { area: 'collections', id: change.id };
      case 'story':
        return { area: 'stories', id: change.id };
      case 'decide':
        return { area: change.area, id: change.id };
      case 'pause':
        return { area: 'access', id: change.personId };
      case 'changeEnd':
      case 'restoreAccess':
        return { area: 'access', id: change.accessId };
    }
  };

  const apply = (change: FeedChange): FeedChangeResult => {
    try {
      state = applyChange(state, change, MOCK_ACTOR, new Date());
    } catch {
      notFound();
    }
    return resultOf(change);
  };

  const newChallenge = (): FeedChallenge => {
    const now = Date.now();
    challengeCount += 1;
    return {
      challengeId: `feed-challenge-${challengeCount}`,
      maskedEmail: MASKED_EMAIL,
      codeExpiresAt: new Date(now + CODE_LIFETIME_MS).toISOString(),
      resendAvailableAt: new Date(now + RESEND_AFTER_MS).toISOString(),
    };
  };

  return {
    getSummary: () => respond({ waiting: waitingCount(state) }),

    getFilters: () => {
      const names = (values: ReadonlyArray<string>) =>
        [...new Set(values)]
          .filter((name) => !['Everyone', 'Study partners', 'No exam yet'].includes(name))
          .sort()
          .map((name) => ({ id: name, name }));
      return respond({
        exams: names([...state.content, ...state.photos].map((item) => item.sharedWith)),
        pauseExams: names(state.access.map((item) => item.person.exam)),
        admins: [...new Set(state.activity.map((entry) => entry.admin))]
          .filter((name) => name !== 'StudiPod')
          .sort()
          .map((fullName) => ({ id: fullName, fullName })),
      });
    },

    listContent: (query: ContentQuery) => {
      const now = Date.now();
      const items = state.content.filter((item) => item.kind === query.kind);
      const filtered = items.filter(
        (item) =>
          sharedWithMatches(query.sharedWith, item.sharedWith) &&
          inRange(item.postedAt, query.posted) &&
          matches(query.search, item.text, item.author.fullName, item.number),
      );
      return respond({
        ...pageOf(filtered, CONTENT_TABS, query.tab, query.page),
        totalInArea: items.length,
        stats: {
          thisWeek: items.filter((item) => isWithinDays(item.postedAt, 7)).length,
          reported: items.filter(CONTENT_TABS.reported).length,
          overdue: items.filter((item) => isOverdue(item, now)).length,
        },
      });
    },

    getContent: (id, kind) =>
      later(() => state.content.find((item) => item.id === id && item.kind === kind) ?? notFound()),

    listComments: (query: CommentQuery) => {
      const now = Date.now();
      const items = state.comments;
      const filtered = items.filter(
        (item) =>
          (query.where === 'all' || item.onKind === query.where) &&
          inRange(item.postedAt, query.posted) &&
          matches(query.search, item.text, item.author.fullName, item.number),
      );
      return respond({
        ...pageOf(filtered, COMMENT_TABS, query.tab, query.page),
        totalInArea: items.length,
        stats: {
          thisWeek: items.filter((item) => isWithinDays(item.postedAt, 7)).length,
          reported: items.filter(COMMENT_TABS.reported).length,
          removed: items.filter(COMMENT_TABS.removed).length,
          overdue: items.filter((item) => isOverdue(item, now)).length,
        },
      });
    },

    getComment: (id) => later(() => state.comments.find((item) => item.id === id) ?? notFound()),

    listPhotos: (query: PhotoQuery) => {
      const now = Date.now();
      const items = state.photos;
      const filtered = items.filter(
        (item) =>
          sharedWithMatches(query.sharedWith, item.sharedWith) &&
          inRange(item.postedAt, query.posted) &&
          matches(query.search, item.fileName, item.author.fullName, item.number),
      );
      return respond({
        ...pageOf(filtered, PHOTO_TABS, query.tab, query.page),
        totalInArea: items.length,
        stats: {
          thisWeek: items.filter((item) => isWithinDays(item.postedAt, 7)).length,
          reported: items.filter(PHOTO_TABS.reported).length,
          noDescription: items.filter(needsDescription).length,
          overdue: items.filter((item) => isOverdue(item, now)).length,
        },
      });
    },

    getPhoto: (id) => later(() => state.photos.find((item) => item.id === id) ?? notFound()),

    listCollections: (query: CollectionQuery) => {
      const now = Date.now();
      const items = state.collections;
      const filtered = items.filter((item) =>
        matches(query.search, item.title, item.owner.fullName, item.number),
      );
      const page = pageOf(filtered, COLLECTION_TABS, query.tab, query.page);
      return respond({
        ...page,
        items: page.items.map(listedCollection),
        totalInArea: items.length,
        stats: {
          thisWeek: items.filter((item) => isWithinDays(item.createdAt, 7)).length,
          reported: items.filter(COLLECTION_TABS.reported).length,
          removed: items.filter(COLLECTION_TABS.removed).length,
          overdue: items.filter((item) => isOverdue(item, now)).length,
        },
      });
    },

    getCollection: (id) =>
      later(
        () =>
          state.collections.find((item) => item.id === id) ??
          fail(404, FEED_ERROR_CODES.notFound, 'We couldn’t find this collection.'),
      ),

    listStories: (query: StoryQuery) => {
      const now = Date.now();
      const items = state.stories;
      const filtered = items.filter((item) =>
        matches(query.search, item.text, item.owner.fullName, item.number),
      );
      const page = pageOf(filtered, STORY_TABS, query.tab, query.page);
      return respond({
        ...page,
        items: page.items.map((item) => ({ ...item, history: [] })),
        totalInArea: items.length,
        stats: {
          today: items.filter((item) => isWithinDays(item.createdAt, 1)).length,
          reported: items.filter(STORY_TABS.reported).length,
          removed: items.filter(STORY_TABS.removed).length,
          overdue: items.filter((item) => isOverdue(item, now)).length,
        },
      });
    },

    getStory: (id) => later(() => state.stories.find((item) => item.id === id) ?? storyNotFound()),

    listAccess: (query: AccessQuery) => {
      const now = Date.now();
      const items = state.access;
      const filtered = items.filter(
        (item) =>
          (query.exam === 'all' || item.person.exam === query.exam) &&
          endsWithin(item, query.ends, now) &&
          matches(query.search, item.person.fullName, item.person.email),
      );
      const paused = items.filter(isPaused);
      return respond({
        ...pageOf(filtered, ACCESS_TABS, query.tab, query.page),
        totalInArea: items.length,
        stats: {
          paused: paused.length,
          endsThisWeek: paused.filter((item) => endsWithin(item, 'week', now)).length,
        },
      });
    },

    listActivity: (query: ActivityQuery) => {
      const items = state.activity;
      const filtered = items.filter(
        (entry) =>
          (query.admin === 'all' || entry.admin === query.admin) &&
          isWithinDays(entry.at, WHEN_DAYS[query.when]) &&
          matches(query.search, entry.admin, entry.target, entry.person),
      );
      const inArea = (area: ActivityArea) => (entry: ActivityEntry) => entry.area === area;
      const tabs: Record<ActivityQuery['tab'], (entry: ActivityEntry) => boolean> = {
        all: () => true,
        posts: inArea('posts'),
        reels: inArea('reels'),
        comments: inArea('comments'),
        photos: inArea('photos'),
        collections: inArea('collections'),
        stories: inArea('stories'),
        access: inArea('access'),
      };
      return respond({
        ...pageOf(filtered, tabs, query.tab, query.page),
        totalInArea: items.length,
        stats: { thisWeek: items.filter((entry) => isWithinDays(entry.at, 7)).length },
      });
    },

    change: (change) =>
      later(() => {
        if (change.kind === 'collection') checkCollection(state.collections, change);
        if (change.kind === 'story') checkStory(state.stories, change, Date.now());
        if (!needsCode(change)) return apply(change);
        const challenge = newChallenge();
        pending = { change, challenge, attemptsLeft: CODE_ATTEMPTS };
        return { challenge };
      }),

    confirm: (challengeId, code) =>
      later(() => {
        const current = pending;
        if (!current || current.challenge.challengeId !== challengeId) {
          return fail(410, CHALLENGE.gone, 'This confirmation has expired. Start again.');
        }
        if (Date.parse(current.challenge.codeExpiresAt) <= Date.now()) {
          return fail(400, CHALLENGE.expired, 'That code has expired. Send a new one.');
        }
        if (code !== MOCK_FEED_CODE) {
          const attemptsRemaining = current.attemptsLeft - 1;
          if (attemptsRemaining <= 0) {
            pending = null;
            return fail(423, CHALLENGE.locked, 'Too many wrong codes. Try again in 15 minutes.');
          }
          pending = { ...current, attemptsLeft: attemptsRemaining };
          return fail(400, CHALLENGE.incorrect, 'That code is incorrect.', { attemptsRemaining });
        }
        pending = null;
        if (current.change.kind === 'collection') {
          checkCollection(state.collections, current.change);
        }
        if (current.change.kind === 'story') {
          checkStory(state.stories, current.change, Date.now());
        }
        return apply(current.change);
      }),

    resend: (challengeId) =>
      later(() => {
        const current = pending;
        if (!current || current.challenge.challengeId !== challengeId) {
          return fail(410, CHALLENGE.gone, 'This confirmation has expired. Start again.');
        }
        if (Date.parse(current.challenge.resendAvailableAt) > Date.now()) {
          return fail(429, CHALLENGE.tooSoon, 'Wait a moment before asking for another code.');
        }
        const now = Date.now();
        const challenge = {
          ...current.challenge,
          codeExpiresAt: new Date(now + CODE_LIFETIME_MS).toISOString(),
          resendAvailableAt: new Date(now + RESEND_AFTER_MS).toISOString(),
        };
        pending = { ...current, challenge };
        return challenge;
      }),
  };
}
