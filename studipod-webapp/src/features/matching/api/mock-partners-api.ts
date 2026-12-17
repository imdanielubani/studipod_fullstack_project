import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import { parsePreview, type PartnersPreview } from '../lib/partners-routes';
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
  type Relation,
  type SentRequest,
} from './contract';
import { MOCK_EXAMS, matchOf, orderMatches, type MockMatch } from './mock-matching';
import {
  MOCK_PARTNER,
  MOCK_PEOPLE,
  mockCard,
  mockPartner,
  mockProfile,
  mockRequestPerson,
  type MockPerson,
} from './mock-partner-people';

/**
 * In-memory Find partners for local development (NEXT_PUBLIC_AUTH_MOCK=true, never in
 * production builds), with a few made-up people (mock-partner-people.ts) so Discover, Home's
 * Recommended partners and My partners show something believable. It follows the backend's
 * rules: partners never appear in Discover, one request per pair whatever the exam, the
 * weekly allowance, and recommendations putting people at or above the minimum score first.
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
const EVERYONE: readonly MockPerson[] = [...MOCK_PEOPLE, MOCK_PARTNER];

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

type StoredRequest = { id: string; personId: string; examId: string; createdAt: string };
type StoredPartner = { person: MockPerson; since: string };

type State = {
  preview: PartnersPreview;
  blocks: BlockedUser[];
  partners: StoredPartner[];
  sent: StoredRequest[];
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
  used: 0,
});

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

function sentView(entry: StoredRequest, person: MockPerson): SentRequest {
  const expiresAt = new Date(entry.createdAt).getTime() + RULES.requestExpiryDays * DAY_MS;
  return {
    id: entry.id,
    createdAt: entry.createdAt,
    expiresAt: new Date(expiresAt).toISOString(),
    candidate: mockRequestPerson(person),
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
  // One tie per pair, whatever the exam: a partner, else a request waiting, else none.
  const relationOf = (id: string): Relation => {
    if (partnerOf(id)) return 'connected';
    return requestTo(id) ? 'requested' : 'none';
  };
  /** Someone the viewer may reach: matched on their exams or a partner, and not blocked. */
  const findPerson = (id: string): MockPerson | null => {
    if (!hasPeople(state.preview) || isBlocked(id)) return null;
    const person = EVERYONE.find((entry) => entry.id === id) ?? null;
    if (!person) return null;
    return partnerOf(id) || matchOf(person, MY_EXAM_IDS) ? person : null;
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
      if (partnerOf(person.id) || isBlocked(person.id)) return [];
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
        counts: { partners: state.partners.length, received: 0 },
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
        requestId: requestTo(id)?.id ?? null,
        connectedSince: partnerOf(id)?.since ?? null,
        now: new Date(),
      });
    },

    async sendRequest({ recipientId, examId }) {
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
      if (requestTo(recipientId)) {
        throw fail(409, PARTNERS_ERROR_CODES.alreadyRequested, 'A request is already waiting.');
      }
      const now = Date.now();
      const stored: StoredRequest = {
        id: `mock-request-${now}`,
        personId: recipientId,
        examId,
        createdAt: new Date(now).toISOString(),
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
      return { received: [], sent };
    },

    async acceptRequest() {
      await respond();
      throw noRequest();
    },

    async declineRequest() {
      await respond();
      throw noRequest();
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
