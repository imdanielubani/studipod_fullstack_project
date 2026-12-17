import { ApiError, CLIENT_ERROR_CODES, COMMON_ERROR_CODES } from '@/lib/api/api-error';

import {
  requestPerson,
  SAMPLE_CANDIDATES,
  SAMPLE_EXAMS,
  SAMPLE_HOME_COUNTRY,
  SAMPLE_OPTIONS,
  SAMPLE_PARTNER_SEEDS,
  SAMPLE_REQUEST_SEEDS,
  SAMPLE_EXAM_DAYS,
  SAMPLE_RULES,
  SAMPLE_VIEWER,
  SAMPLE_WEEKLY_LIMIT,
  sampleCard,
  samplePartner,
  sampleProfile,
  sampleWindows,
  SAMPLE_TIMEZONE,
  initialsOf,
  type FixtureState as PartnersPreview,
  type SampleExamDay,
  type SampleSeed,
} from './partner-people';
import {
  MAX_SUGGESTED_TIMES,
  PARTNERS_ERROR_CODES,
  type BlockSource,
  type BlockedUser,
  type CandidateCard,
  type CodeOption,
  type DiscoverFacets,
  type DiscoverQuery,
  type FacetOption,
  type Partner,
  type PartnersApi,
  type ReceivedRequest,
  type Relation,
  type SentRequest,
  type SortOption,
  type StudyTime,
  type SuggestedTime,
  type TimeWindow,
} from '@/features/matching/api/contract';

/**
 * An in-memory Find partners API for the unit tests, with made-up people (partner-people.ts),
 * following the backend's rules: a weekly request allowance, one pending request per pair,
 * blocks hiding people both ways, and Discover's filters with "All my exams" (no `examId`)
 * listing everyone on any of the viewer's exams.
 *
 * States: loading (never answers), error (Discover fails), empty (nothing while a country is
 * chosen), unverified, limit, no-partners, no-timezone / no-schedule and no-exams.
 */

const DEFAULT_LATENCY_MS = 500;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

type Options = {
  latencyMs?: number;
  /** The state to answer with. */
  preview?: () => PartnersPreview;
};

type StoredRequest = {
  id: string;
  seed: SampleSeed;
  createdAt: string;
  note: string | null;
  /** The times suggested with it, as the sender's own study times. */
  times: readonly TimeWindow[];
};

const sameTime = (a: StudyTime, b: StudyTime) =>
  a.date === b.date && a.slot === b.slot && a.start === b.start && a.end === b.end;
/** Free at the same time: the same day and part of the day (everyone is on London time). */
const overlaps = (time: StudyTime, days: readonly SampleExamDay[]) =>
  days.some((day) => day.date === time.date && day.slot === time.slot);
type StoredPartner = { seed: SampleSeed; since: string; sessions: number };
type StoredBlock = { seed: SampleSeed; blockedAt: string; source: BlockSource };

type State = {
  preview: PartnersPreview;
  partners: StoredPartner[];
  received: StoredRequest[];
  sent: StoredRequest[];
  blocks: StoredBlock[];
  used: number;
};

const urlPreview = (): PartnersPreview => 'default';

const SAMPLE_BLOCKED: readonly StoredBlock[] = [
  {
    seed: { id: 'lucas', name: 'Lucas Moreau', city: 'Paris', match: 0 },
    blockedAt: '2026-11-26T12:00:00.000Z',
    source: 'partners',
  },
  {
    seed: { id: 'olivia', name: 'Olivia Grant', city: 'York', match: 0 },
    blockedAt: '2026-12-04T12:00:00.000Z',
    source: 'messages',
  },
];

function seedState(preview: PartnersPreview): State {
  const isEmpty = preview === 'no-partners';
  const now = Date.now();
  return {
    preview,
    partners: isEmpty ? [] : SAMPLE_PARTNER_SEEDS.map((entry) => ({ ...entry })),
    received: isEmpty
      ? []
      : SAMPLE_REQUEST_SEEDS.map((entry) => ({
          id: `request-${entry.seed.id}`,
          seed: entry.seed,
          createdAt: new Date(now - entry.hoursAgo * HOUR_MS).toISOString(),
          note: entry.note,
          times: sampleWindows(entry.times ?? []),
        })),
    sent: [],
    blocks: [...SAMPLE_BLOCKED],
    used: preview === 'limit' ? SAMPLE_WEEKLY_LIMIT : 0,
  };
}

const SORTERS: Record<SortOption, (a: CandidateCard, b: CandidateCard) => number> = {
  best: (a, b) => b.match - a.match,
  online: (a, b) => Number(b.isOnline) - Number(a.isOnline) || b.match - a.match,
  sessions: (a, b) => b.sessions - a.sessions || b.match - a.match,
  newest: (a, b) => b.joinedAt.localeCompare(a.joinedAt),
};

const bySort = (sort: SortOption) => (a: CandidateCard, b: CandidateCard) =>
  SORTERS[sort](a, b) || a.id.localeCompare(b.id);

/** The signed-in sample candidate, as the filters see them. */
type MockViewer = { offset: number | null; homeCountry: string; slots: ReadonlySet<string> };

const slotsOf = (days: readonly SampleExamDay[]) =>
  new Set(days.map((day) => `${day.date}|${day.slot}`));

function viewerFor(preview: PartnersPreview): MockViewer {
  return {
    offset: preview === 'no-timezone' ? null : SAMPLE_VIEWER.gmtOffset,
    homeCountry: SAMPLE_VIEWER.homeCountry,
    slots: slotsOf(preview === 'no-schedule' ? [] : SAMPLE_VIEWER.examDays),
  };
}

const offsetOf = (seed: SampleSeed) => (seed.gmtOffset === undefined ? 0 : seed.gmtOffset);

/** The exam, schedule and timezone: everything but language and country. */
function passesCore(seed: SampleSeed, query: DiscoverQuery, viewer: MockViewer): boolean {
  if (query.examId !== null && (seed.examId ?? 'final-frca') !== query.examId) return false;
  if (query.matchSchedule && viewer.slots.size > 0) {
    const theirs = slotsOf(seed.examDays ?? SAMPLE_EXAM_DAYS);
    if (![...theirs].some((slot) => viewer.slots.has(slot))) return false;
  }
  if (query.timezone !== 'any' && viewer.offset !== null) {
    const offset = offsetOf(seed);
    if (offset === null) return false;
    const distance = Math.abs(offset - viewer.offset);
    if (query.timezone === 'same' && distance !== 0) return false;
    if (query.timezone === 'near' && distance > SAMPLE_RULES.nearTimezoneHours) return false;
  }
  return true;
}

function passesPlace(seed: SampleSeed, query: DiscoverQuery): boolean {
  if (query.language && !(seed.languages ?? ['en']).includes(query.language)) return false;
  return !query.country || (seed.countryCode ?? 'GB') === query.country;
}

function matchesSearch(seed: SampleSeed, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [seed.name, seed.city, ...(seed.subjects ?? [])].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

function facet(codes: readonly string[], options: readonly CodeOption[]): FacetOption[] {
  const counts = new Map<string, number>();
  for (const code of codes) counts.set(code, (counts.get(code) ?? 0) + 1);
  return [...counts]
    .map(([code, count]) => ({
      code,
      label: options.find((entry) => entry.code === code)?.label ?? code,
      count,
    }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}

/** Languages and countries among the people passing every filter but those two. */
function facetsOf(seeds: readonly SampleSeed[]): DiscoverFacets {
  return {
    languages: facet(
      seeds.flatMap((seed) => [...new Set(seed.languages ?? ['en'])]),
      SAMPLE_OPTIONS.languages,
    ),
    countries: facet(
      seeds.map((seed) => seed.countryCode ?? 'GB'),
      SAMPLE_OPTIONS.countries,
    ),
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

export function createFakePartnersApi({
  latencyMs = DEFAULT_LATENCY_MS,
  preview = urlPreview,
}: Options = {}): PartnersApi {
  let state = seedState(preview());

  /** Waits like a network call; a new `?preview=` starts the sample data afresh. */
  const respond = async () => {
    const current = preview();
    if (current !== state.preview) state = seedState(current);
    if (current === 'loading') await new Promise(() => undefined);
    if (latencyMs > 0) await new Promise((resolve) => setTimeout(resolve, latencyMs));
    return current;
  };

  const isBlocked = (id: string) => state.blocks.some((entry) => entry.seed.id === id);
  const relationOf = (id: string): Relation => {
    if (state.partners.some((entry) => entry.seed.id === id)) return 'connected';
    if (state.sent.some((entry) => entry.seed.id === id)) return 'requested';
    if (state.received.some((entry) => entry.seed.id === id)) return 'received';
    return 'none';
  };
  const allowance = () => ({
    limit: SAMPLE_WEEKLY_LIMIT,
    used: state.used,
    resetsAt: nextMonday(),
  });
  const findSeed = (id: string): SampleSeed | undefined =>
    SAMPLE_CANDIDATES.find((entry) => entry.id === id) ??
    state.partners.find((entry) => entry.seed.id === id)?.seed ??
    state.received.find((entry) => entry.seed.id === id)?.seed ??
    SAMPLE_PARTNER_SEEDS.find((entry) => entry.seed.id === id)?.seed ??
    SAMPLE_REQUEST_SEEDS.find((entry) => entry.seed.id === id)?.seed;
  const expiry = (createdAt: string) =>
    new Date(Date.parse(createdAt) + SAMPLE_RULES.requestExpiryDays * DAY_MS).toISOString();
  const daysOf = (seed: SampleSeed) =>
    seed.hidesAvailability ? [] : (seed.examDays ?? SAMPLE_EXAM_DAYS);
  /** Suggested times marked "both free" against the other person's days. */
  const suggested = (times: readonly TimeWindow[], other: readonly SampleExamDay[]) =>
    times.map((time): SuggestedTime => ({ ...time, bothFree: overlaps(time, other) }));
  const toSent = (request: StoredRequest): SentRequest => ({
    id: request.id,
    createdAt: request.createdAt,
    expiresAt: expiry(request.createdAt),
    candidate: requestPerson(request.seed),
    suggestedTimes: suggested(request.times, daysOf(request.seed)),
  });
  const toReceived = (request: StoredRequest): ReceivedRequest => ({
    ...toSent(request),
    suggestedTimes: suggested(request.times, SAMPLE_EXAM_DAYS),
    note: request.note,
  });
  const toPartner = (entry: StoredPartner): Partner => samplePartner(entry);
  const dropBetween = (id: string) => {
    state.partners = state.partners.filter((entry) => entry.seed.id !== id);
    state.received = state.received.filter((entry) => entry.seed.id !== id);
    state.sent = state.sent.filter((entry) => entry.seed.id !== id);
  };
  const addBlock = (id: string, source: BlockSource) => {
    const seed = findSeed(id);
    if (!seed) throw fail(404, PARTNERS_ERROR_CODES.notFound, 'No such candidate.');
    dropBetween(id);
    if (!isBlocked(id)) {
      state.blocks = [{ seed, blockedAt: new Date().toISOString(), source }, ...state.blocks];
    }
  };

  return {
    async overview() {
      const current = await respond();
      return {
        emailVerified: current !== 'unverified',
        homeCountry: SAMPLE_HOME_COUNTRY,
        viewer: {
          hasTimezone: viewerFor(current).offset !== null,
          hasSchedule: viewerFor(current).slots.size > 0,
        },
        myExams: current === 'no-exams' ? [] : SAMPLE_EXAMS,
        options: SAMPLE_OPTIONS,
        rules: SAMPLE_RULES,
        allowance: allowance(),
        counts: { partners: state.partners.length, received: state.received.length },
      };
    },

    async discover(query) {
      const current = await respond();
      if (current === 'error') {
        throw fail(0, CLIENT_ERROR_CODES.network, 'Could not reach the server.');
      }
      const isNarrowed = query.country !== null && !query.q.trim();
      if (current === 'empty' && isNarrowed) {
        return { total: 0, items: [], facets: { languages: [], countries: [] } };
      }
      const viewer = viewerFor(current);
      const core = SAMPLE_CANDIDATES.filter(
        (seed) =>
          !isBlocked(seed.id) &&
          relationOf(seed.id) !== 'connected' &&
          passesCore(seed, query, viewer),
      );
      const list = core
        .filter((seed) => passesPlace(seed, query) && matchesSearch(seed, query.q))
        .map((seed) => sampleCard(seed, relationOf(seed.id)))
        .sort(bySort(query.sort));
      return {
        total: list.length,
        items: list.slice(query.offset, query.offset + query.limit),
        facets: facetsOf(core),
      };
    },

    async profile(id) {
      await respond();
      const seed = findSeed(id);
      if (!seed || isBlocked(id)) {
        throw fail(404, PARTNERS_ERROR_CODES.notFound, 'This candidate isn’t available.');
      }
      const partner = state.partners.find((entry) => entry.seed.id === id);
      const pending =
        state.sent.find((entry) => entry.seed.id === id) ??
        state.received.find((entry) => entry.seed.id === id);
      return sampleProfile(seed, relationOf(id), {
        ...(partner ? { connectedSince: partner.since, sessionsTogether: partner.sessions } : {}),
        ...(pending ? { requestId: pending.id } : {}),
      });
    },

    async suggestableTimes(id) {
      await respond();
      const seed = findSeed(id);
      if (!seed || isBlocked(id)) {
        throw fail(404, PARTNERS_ERROR_CODES.notFound, 'This candidate isn’t available.');
      }
      const items = suggested(sampleWindows(SAMPLE_EXAM_DAYS), daysOf(seed));
      return {
        timezone: SAMPLE_TIMEZONE,
        items: [
          ...items.filter((time) => time.bothFree),
          ...items.filter((time) => !time.bothFree),
        ],
      };
    },

    async sendRequest({ recipientId, note, suggestedTimes = [] }) {
      const current = await respond();
      if (current === 'unverified') {
        throw fail(403, PARTNERS_ERROR_CODES.emailNotVerified, 'Verify your email first.');
      }
      if (state.used >= SAMPLE_WEEKLY_LIMIT) {
        throw fail(429, PARTNERS_ERROR_CODES.limitReached, 'Weekly limit reached.', {
          allowance: allowance(),
        });
      }
      const relation = relationOf(recipientId);
      if (relation === 'connected') {
        throw fail(409, PARTNERS_ERROR_CODES.alreadyConnected, 'Already partners.');
      }
      if (relation !== 'none') {
        throw fail(409, PARTNERS_ERROR_CODES.alreadyRequested, 'A request is already waiting.');
      }
      const seed = findSeed(recipientId);
      if (!seed || isBlocked(recipientId)) {
        throw fail(404, PARTNERS_ERROR_CODES.notFound, 'This candidate isn’t available.');
      }
      const mine = sampleWindows(SAMPLE_EXAM_DAYS);
      const times = suggestedTimes.map((time) => mine.find((own) => sameTime(own, time)));
      if (suggestedTimes.length > MAX_SUGGESTED_TIMES || times.some((time) => !time)) {
        throw fail(400, COMMON_ERROR_CODES.validationFailed, 'Pick times from your availability.');
      }
      const request: StoredRequest = {
        id: `sent-${recipientId}-${Date.now()}`,
        seed,
        createdAt: new Date().toISOString(),
        note: note?.trim() || null,
        times: times.filter((time): time is TimeWindow => time !== undefined),
      };
      state.sent = [request, ...state.sent];
      state.used += 1;
      return toSent(request);
    },

    async listRequests() {
      await respond();
      return { received: state.received.map(toReceived), sent: state.sent.map(toSent) };
    },

    async acceptRequest(id) {
      await respond();
      const request = state.received.find((entry) => entry.id === id);
      if (!request) throw fail(404, PARTNERS_ERROR_CODES.requestNotFound, 'No such request.');
      state.received = state.received.filter((entry) => entry.id !== id);
      const partner: StoredPartner = {
        seed: request.seed,
        since: new Date().toISOString(),
        sessions: 0,
      };
      state.partners = [partner, ...state.partners];
      return toPartner(partner);
    },

    async declineRequest(id) {
      await respond();
      if (!state.received.some((entry) => entry.id === id)) {
        throw fail(404, PARTNERS_ERROR_CODES.requestNotFound, 'No such request.');
      }
      state.received = state.received.filter((entry) => entry.id !== id);
    },

    async withdrawRequest(id) {
      await respond();
      if (!state.sent.some((entry) => entry.id === id)) {
        throw fail(404, PARTNERS_ERROR_CODES.requestNotFound, 'No such request.');
      }
      state.sent = state.sent.filter((entry) => entry.id !== id);
    },

    async listPartners() {
      await respond();
      return state.partners.map(toPartner);
    },

    async removePartner(userId) {
      await respond();
      state.partners = state.partners.filter((entry) => entry.seed.id !== userId);
    },

    async listBlocks() {
      await respond();
      return state.blocks.map((entry): BlockedUser => ({
        userId: entry.seed.id,
        name: entry.seed.name,
        initials: initialsOf(entry.seed.name),
        photoUrl: null,
        blockedAt: entry.blockedAt,
        source: entry.source,
      }));
    },

    async block(userId, source) {
      await respond();
      addBlock(userId, source);
    },

    async unblock(userId) {
      await respond();
      state.blocks = state.blocks.filter((entry) => entry.seed.id !== userId);
    },

    async report({ userId, alsoBlock }) {
      await respond();
      if (alsoBlock) addBlock(userId, 'partners');
    },
  };
}
