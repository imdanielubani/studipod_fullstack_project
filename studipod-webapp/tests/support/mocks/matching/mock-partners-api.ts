import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import {
  PARTNERS_ERROR_CODES,
  type BlockSource,
  type BlockedUser,
  type CodeOption,
  type DiscoverFacets,
  type DiscoverQuery,
  type FacetOption,
  type PartnersApi,
  type PartnersRules,
  type ReceivedRequest,
  type Relation,
  type SentRequest,
  type StudyTime,
  type SuggestedTime,
  type TimeWindow,
} from '@/features/matching/api/contract';
import { MOCK_EXAMS, matchOf, orderMatches, type MockMatch } from './mock-matching';
import {
  MOCK_PARTNER,
  MOCK_PEOPLE,
  MOCK_REQUESTER,
  mockCard,
  mockPartner,
  mockProfile,
  mockRequestPerson,
  studyTimesOf,
  type MockPerson,
} from './mock-partner-people';
import { MY_STUDY_PATTERNS, MY_TIMEZONE, mockStudyTimes, withBothFree } from './mock-study-times';

/**
 * Design states reachable with `?preview=` in the mock. The mock has a few made-up people;
 * `empty` shows Discover, My partners and Requests the way a new account sees them.
 */
export const PARTNERS_PREVIEWS = [
  'default',
  'empty',
  'loading',
  'error',
  'unverified',
  'limit',
  'no-timezone',
  'no-schedule',
  'no-exams',
] as const;
export type PartnersPreview = (typeof PARTNERS_PREVIEWS)[number];

export function parsePreview(value: string | string[] | undefined | null): PartnersPreview {
  const raw = Array.isArray(value) ? value[0] : value;
  return (PARTNERS_PREVIEWS as readonly string[]).includes(raw ?? '')
    ? (raw as PartnersPreview)
    : 'default';
}

/**
 * In-memory Find partners for local development (tests only, never in
 * production builds), with a few made-up people (mock-partner-people.ts) so Discover, Home's
 * Recommended partners and My partners show something believable. It follows the backend's
 * rules: partners never appear in Discover, one request per pair whatever the exam, the
 * weekly allowance, and recommendations putting people at or above the minimum score first.
 * One request waits in Requests (Zainab Bello, with a note and suggested times); requests
 * sent here keep the times picked in the Connect popup.
 * People on a related exam (same category) follow the exact matches, and only when they let
 * everyone find them (mock-matching.ts). Of the filters it applies the exam, the country and
 * the search.
 *
 * `?preview=` on the page picks a design state: empty (nobody, the way a new account sees
 * it), loading (never answers), error (Discover fails), unverified, limit (the weekly
 * allowance is used up), no-timezone / no-schedule (those filters turn off) and no-exams
 * (the "add an exam" state).
 */

const DEFAULT_LATENCY_MS = 500;
const DAY_MS = 86_400_000;
const WEEKLY_LIMIT = 5;

const HOME_COUNTRY = 'GB';
const MY_EXAM_IDS: readonly string[] = MOCK_EXAMS.map((exam) => exam.id);
const EVERYONE: readonly MockPerson[] = [...MOCK_PEOPLE, MOCK_PARTNER, MOCK_REQUESTER];

const OPTIONS: { languages: CodeOption[]; countries: CodeOption[] } = {
  languages: [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'French' },
    { code: 'hi', label: 'Hindi' },
    { code: 'yo', label: 'Yoruba' },
  ],
  countries: [
    { code: 'GH', label: 'Ghana' },
    { code: 'GB', label: 'United Kingdom' },
  ],
};

/** The backend's default rules (admin dashboard, Matching › Configuration). */
const RULES: PartnersRules = {
  pageSize: 6,
  sortOptions: ['best', 'online', 'sessions', 'newest'],
  nearTimezoneHours: 2,
  noteMaxLength: 300,
  requestExpiryDays: 7,
};

/**
 * Settings › Blocked users for the seeded account. Groups' mock shows Olivia Grant's
 * messages collapsed because she is blocked here.
 */
const SEEDED_BLOCKS: readonly BlockedUser[] = [
  {
    userId: 'lucas',
    name: 'Lucas Moreau',
    initials: 'LM',
    photoUrl: null,
    blockedAt: '2026-11-26T12:00:00.000Z',
    source: 'partners',
  },
  {
    userId: 'olivia',
    name: 'Olivia Grant',
    initials: 'OG',
    photoUrl: null,
    blockedAt: '2026-12-04T12:00:00.000Z',
    source: 'messages',
  },
];

type Options = {
  latencyMs?: number;
  /** The design state; read from the page URL by default. */
  preview?: () => PartnersPreview;
};

type StoredRequest = {
  id: string;
  personId: string;
  examId: string;
  createdAt: string;
  note?: string | null;
  /** Suggested by whoever sent it. */
  times: readonly StudyTime[];
};
type StoredPartner = { person: MockPerson; since: string };

type State = {
  preview: PartnersPreview;
  blocks: BlockedUser[];
  partners: StoredPartner[];
  sent: StoredRequest[];
  received: StoredRequest[];
  used: number;
};

const urlPreview = (): PartnersPreview =>
  typeof window === 'undefined'
    ? 'default'
    : parsePreview(new URLSearchParams(window.location.search).get('preview'));

const hasPeople = (preview: PartnersPreview) => preview !== 'empty' && preview !== 'no-exams';

const seedState = (preview: PartnersPreview): State => ({
  preview,
  blocks: [...SEEDED_BLOCKS],
  partners: hasPeople(preview) ? [{ person: MOCK_PARTNER, since: MOCK_PARTNER.since }] : [],
  sent: [],
  received: hasPeople(preview) ? [seededRequest()] : [],
  used: 0,
});

const sameTime = (a: StudyTime, b: StudyTime) =>
  a.date === b.date && a.slot === b.slot && a.start === b.start && a.end === b.end;

/** Zainab's request: her two soonest times that suit the viewer too. */
function seededRequest(): StoredRequest {
  const now = new Date();
  const mine = mockStudyTimes(MY_STUDY_PATTERNS, MY_TIMEZONE, now);
  const times = withBothFree(studyTimesOf(MOCK_REQUESTER, now), mine)
    .filter((time) => time.bothFree)
    .slice(0, 2)
    .map(({ date, slot, start, end }) => ({ date, slot, start, end }));
  return {
    id: 'mock-request-zainab',
    personId: MOCK_REQUESTER.id,
    examId: 'final-frca',
    createdAt: new Date(now.getTime() - MOCK_REQUESTER.hoursAgo * 3_600_000).toISOString(),
    note: MOCK_REQUESTER.note,
    times,
  };
}

function nextMonday(): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  const days = (8 - date.getUTCDay()) % 7 || 7;
  return new Date(date.getTime() + days * DAY_MS).toISOString();
}

function fail(status: number, code: string, message: string, meta?: Record<string, unknown>) {
  return new ApiError({ status, code, message, ...(meta ? { meta } : {}) });
}

const notFound = () => fail(404, PARTNERS_ERROR_CODES.notFound, 'This candidate isn’t available.');
const noRequest = () => fail(404, PARTNERS_ERROR_CODES.requestNotFound, 'No such request.');

function countOf(pairs: readonly { code: string; label: string }[]): FacetOption[] {
  const counts = new Map<string, FacetOption>();
  for (const { code, label } of pairs) {
    counts.set(code, { code, label, count: (counts.get(code)?.count ?? 0) + 1 });
  }
  return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}

function facetsOf(people: readonly MockPerson[]): DiscoverFacets {
  return {
    languages: countOf(people.flatMap((person) => person.languages)),
    countries: countOf(
      people.map((person) => ({ code: person.countryCode, label: person.countryLabel })),
    ),
  };
}

type Listed = { person: MockPerson; match: MockMatch };

/** Their best match on all of the viewer's exams (a partner's is the exam you connected on). */
const bestMatch = (person: MockPerson): MockMatch =>
  matchOf(person, MY_EXAM_IDS) ?? {
    kind: 'exact',
    examId: MY_EXAM_IDS[0] ?? '',
    theirExamId: person.exams[0]?.id ?? '',
    sharedExamIds: [],
  };

/**
 * The suggested times of a request, still ahead, marked when the other side is free then too
 * (`free`: the viewer's own, or the recipient's unless they keep theirs private).
 */
function suggestedOf(
  entry: StoredRequest,
  sender: MockPerson | null,
  free: readonly TimeWindow[],
): SuggestedTime[] {
  const now = new Date();
  const senderTimes = sender
    ? studyTimesOf(sender, now)
    : mockStudyTimes(MY_STUDY_PATTERNS, MY_TIMEZONE, now);
  return withBothFree(
    senderTimes.filter((window) => entry.times.some((time) => sameTime(time, window))),
    free,
  ).sort((a, b) => (a.startsAt ?? '').localeCompare(b.startsAt ?? ''));
}

function sentView(entry: StoredRequest, person: MockPerson): SentRequest {
  const expiresAt = new Date(entry.createdAt).getTime() + RULES.requestExpiryDays * DAY_MS;
  const theirs = person.hidesAvailability ? [] : studyTimesOf(person, new Date());
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    expiresAt: new Date(expiresAt).toISOString(),
    candidate: mockRequestPerson(person),
    suggestedTimes: suggestedOf(entry, null, theirs),
  };
}

function receivedView(entry: StoredRequest, person: MockPerson): ReceivedRequest {
  const expiresAt = new Date(entry.createdAt).getTime() + RULES.requestExpiryDays * DAY_MS;
  const mine = mockStudyTimes(MY_STUDY_PATTERNS, MY_TIMEZONE, new Date());
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    expiresAt: new Date(expiresAt).toISOString(),
    note: entry.note ?? null,
    candidate: mockRequestPerson(person),
    suggestedTimes: suggestedOf(entry, person, mine),
  };
}

function blockedView(person: MockPerson, source: BlockSource): BlockedUser {
  const { id, name, initials, photoUrl } = mockRequestPerson(person);
  return { userId: id, name, initials, photoUrl, blockedAt: new Date().toISOString(), source };
}

export function createMockPartnersApi({
  latencyMs = DEFAULT_LATENCY_MS,
  preview = urlPreview,
}: Options = {}): PartnersApi {
  let state = seedState(preview());

  /** Waits like a network call; a new `?preview=` starts afresh. */
  const respond = async () => {
    const current = preview();
    if (current !== state.preview) state = seedState(current);
    if (current === 'loading') await new Promise(() => undefined);
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    return current;
  };

  const allowance = (current: PartnersPreview) => ({
    limit: WEEKLY_LIMIT,
    used: current === 'limit' ? WEEKLY_LIMIT : state.used,
    resetsAt: nextMonday(),
  });

  const isBlocked = (id: string) => state.blocks.some((entry) => entry.userId === id);
  const partnerOf = (id: string) => state.partners.find((entry) => entry.person.id === id);
  const requestTo = (id: string) => state.sent.find((entry) => entry.personId === id);
  const requestFrom = (id: string) => state.received.find((entry) => entry.personId === id);
  // One tie per pair, whatever the exam: a partner, else a request waiting, else none.
  const relationOf = (id: string): Relation => {
    if (partnerOf(id)) return 'connected';
    if (requestFrom(id)) return 'received';
    return requestTo(id) ? 'requested' : 'none';
  };
  /** Someone the viewer may reach: matched on their exams or a partner, and not blocked. */
  const findPerson = (id: string): MockPerson | null => {
    if (!hasPeople(state.preview) || isBlocked(id)) return null;
    const person = EVERYONE.find((entry) => entry.id === id) ?? null;
    if (!person) return null;
    return partnerOf(id) || requestFrom(id) || matchOf(person, MY_EXAM_IDS) ? person : null;
  };

  /**
   * Everyone on the exam (or any of the viewer's), then people on a related one, each once on
   * their best match; never a partner or someone blocked.
   */
  const listable = (query: DiscoverQuery): Listed[] => {
    if (!hasPeople(state.preview)) return [];
    const examIds = query.examId === null ? MY_EXAM_IDS : [query.examId];
    const search = query.q.trim().toLowerCase();
    return EVERYONE.flatMap((person) => {
      // Partners never show, and nor does anyone waiting in Requests for your answer.
      if (partnerOf(person.id) || requestFrom(person.id) || isBlocked(person.id)) return [];
      // Someone who only asked you (not on your exams) has nothing else to match on.
      if (person.id === MOCK_REQUESTER.id) return [];
      if (query.country && person.countryCode !== query.country) return [];
      if (search && !`${person.name} ${person.city}`.toLowerCase().includes(search)) return [];
      const match = matchOf(person, examIds);
      return match ? [{ person, match }] : [];
    });
  };

  return {
    async overview() {
      const current = await respond();
      return {
        emailVerified: current !== 'unverified',
        homeCountry: HOME_COUNTRY,
        viewer: { hasTimezone: current !== 'no-timezone', hasSchedule: current !== 'no-schedule' },
        myExams: current === 'no-exams' ? [] : MOCK_EXAMS.map((exam) => ({ ...exam })),
        options: OPTIONS,
        rules: RULES,
        allowance: allowance(current),
        counts: { partners: state.partners.length, received: state.received.length },
      };
    },

    async discover(query) {
      const current = await respond();
      if (current === 'error') {
        throw fail(0, CLIENT_ERROR_CODES.network, 'Could not reach the server.');
      }
      const listed = orderMatches(listable(query), query.recommended ?? false);
      const now = new Date();
      return {
        total: listed.length,
        items: listed
          .slice(query.offset, query.offset + query.limit)
          .map(({ person, match }) => mockCard(person, match, relationOf(person.id), now)),
        facets: facetsOf(listable({ ...query, country: null, q: '' }).map((entry) => entry.person)),
      };
    },

    async profile(id) {
      await respond();
      const person = findPerson(id);
      if (!person) throw notFound();
      return mockProfile(person, bestMatch(person), relationOf(id), {
        myExamIds: MY_EXAM_IDS,
        requestId: requestTo(id)?.id ?? requestFrom(id)?.id ?? null,
        connectedSince: partnerOf(id)?.since ?? null,
        now: new Date(),
      });
    },

    async suggestableTimes(id) {
      await respond();
      const person = findPerson(id);
      if (!person) throw notFound();
      const now = new Date();
      const theirs = person.hidesAvailability ? [] : studyTimesOf(person, now);
      return {
        timezone: MY_TIMEZONE,
        items: withBothFree(mockStudyTimes(MY_STUDY_PATTERNS, MY_TIMEZONE, now), theirs),
      };
    },

    async sendRequest({ recipientId, examId, note, suggestedTimes = [] }) {
      const current = await respond();
      if (current === 'unverified') {
        throw fail(403, PARTNERS_ERROR_CODES.emailNotVerified, 'Verify your email first.');
      }
      if (current === 'limit' || state.used >= WEEKLY_LIMIT) {
        throw fail(429, PARTNERS_ERROR_CODES.limitReached, 'Weekly limit reached.', {
          ...allowance(current),
        });
      }
      const person = findPerson(recipientId);
      // The exam is the viewer's: the recipient has it, or one in the same category.
      if (!person || !matchOf(person, [examId])) throw notFound();
      if (partnerOf(recipientId)) {
        throw fail(409, PARTNERS_ERROR_CODES.alreadyConnected, 'You’re already partners.');
      }
      if (requestTo(recipientId) || requestFrom(recipientId)) {
        throw fail(409, PARTNERS_ERROR_CODES.alreadyRequested, 'A request is already waiting.');
      }
      // As the backend: up to three of your own times still ahead.
      const mine = mockStudyTimes(MY_STUDY_PATTERNS, MY_TIMEZONE, new Date());
      if (
        suggestedTimes.length > 3 ||
        !suggestedTimes.every((time) => mine.some((window) => sameTime(time, window)))
      ) {
        throw fail(400, 'VALIDATION_FAILED', 'Suggest times from your study days.');
      }
      const now = Date.now();
      const stored: StoredRequest = {
        id: `mock-request-${now}`,
        personId: recipientId,
        examId,
        createdAt: new Date(now).toISOString(),
        note: note ?? null,
        times: suggestedTimes,
      };
      state = { ...state, sent: [stored, ...state.sent], used: state.used + 1 };
      return sentView(stored, person);
    },

    async listRequests() {
      await respond();
      const sent = state.sent.flatMap((entry) => {
        const person = findPerson(entry.personId);
        return person ? [sentView(entry, person)] : [];
      });
      const received = state.received.flatMap((entry) => {
        const person = findPerson(entry.personId);
        return person ? [receivedView(entry, person)] : [];
      });
      return { received, sent };
    },

    async acceptRequest(id) {
      await respond();
      const entry = state.received.find((request) => request.id === id);
      const person = entry ? findPerson(entry.personId) : null;
      if (!entry || !person) throw noRequest();
      const since = new Date().toISOString();
      state = {
        ...state,
        received: state.received.filter((request) => request.id !== id),
        partners: [{ person, since }, ...state.partners],
      };
      return mockPartner(person, bestMatch(person), since, MY_EXAM_IDS);
    },

    async declineRequest(id) {
      await respond();
      if (!state.received.some((request) => request.id === id)) throw noRequest();
      state = { ...state, received: state.received.filter((request) => request.id !== id) };
    },

    async withdrawRequest(id) {
      await respond();
      if (!state.sent.some((entry) => entry.id === id)) throw noRequest();
      state = { ...state, sent: state.sent.filter((entry) => entry.id !== id) };
    },

    async listPartners() {
      await respond();
      return state.partners
        .filter((entry) => !isBlocked(entry.person.id))
        .map((entry) =>
          mockPartner(entry.person, bestMatch(entry.person), entry.since, MY_EXAM_IDS),
        );
    },

    async removePartner(userId) {
      await respond();
      state = { ...state, partners: state.partners.filter((entry) => entry.person.id !== userId) };
    },

    async listBlocks() {
      await respond();
      return state.blocks.map((entry) => ({ ...entry }));
    },

    async block(userId, source: BlockSource) {
      await respond();
      if (isBlocked(userId)) return;
      const seeded = SEEDED_BLOCKS.find((entry) => entry.userId === userId);
      const person = findPerson(userId);
      if (!seeded && !person) throw notFound();
      const blocked = seeded
        ? { ...seeded, blockedAt: new Date().toISOString(), source }
        : blockedView(person as MockPerson, source);
      // Blocking ends a partnership and withdraws requests, as the backend does.
      state = {
        ...state,
        blocks: [blocked, ...state.blocks],
        partners: state.partners.filter((entry) => entry.person.id !== userId),
        sent: state.sent.filter((entry) => entry.personId !== userId),
        received: state.received.filter((entry) => entry.personId !== userId),
      };
    },

    async unblock(userId) {
      await respond();
      state = { ...state, blocks: state.blocks.filter((entry) => entry.userId !== userId) };
    },

    async report() {
      await respond();
    },
  };
}
