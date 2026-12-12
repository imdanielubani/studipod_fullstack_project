import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import {
  parsePreview,
  requestPerson,
  SAMPLE_CANDIDATES,
  SAMPLE_EXAMS,
  SAMPLE_HOME_COUNTRY,
  SAMPLE_OPTIONS,
  SAMPLE_PARTNER_SEEDS,
  SAMPLE_REQUEST_SEEDS,
  SAMPLE_RULES,
  SAMPLE_WEEKLY_LIMIT,
  sampleCard,
  samplePartner,
  sampleProfile,
  initialsOf,
  type PartnersPreview,
  type SampleSeed,
} from '../lib/sample-partners';
import {
  PARTNERS_ERROR_CODES,
  type BlockSource,
  type BlockedUser,
  type CandidateCard,
  type DiscoverQuery,
  type Partner,
  type PartnersApi,
  type ReceivedRequest,
  type Relation,
  type SentRequest,
  type SortOption,
} from './contract';

/**
 * In-memory Find partners for local development (NEXT_PUBLIC_AUTH_MOCK=true, never in
 * production builds), following the backend's rules: a weekly request allowance, one
 * pending request per pair, blocks hiding people both ways.
 *
 * `?preview=` on the page picks a design state: loading (never answers), error (Discover
 * fails), empty (nothing until a filter is widened), unverified, limit and no-partners.
 */

const DEFAULT_LATENCY_MS = 500;
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

type Options = {
  latencyMs?: number;
  /** The design state; read from the page URL by default. */
  preview?: () => PartnersPreview;
};

type StoredRequest = { id: string; seed: SampleSeed; createdAt: string; note: string | null };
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

const urlPreview = (): PartnersPreview =>
  typeof window === 'undefined'
    ? 'default'
    : parsePreview(new URLSearchParams(window.location.search).get('preview'));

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
        })),
    sent: [],
    blocks: [...SAMPLE_BLOCKED],
    used: preview === 'limit' ? SAMPLE_WEEKLY_LIMIT : 0,
  };
}

const SORTERS: Record<SortOption, (a: CandidateCard, b: CandidateCard) => number> = {
  best: (a, b) => b.match - a.match,
  online: (a, b) => Number(b.isOnline) - Number(a.isOnline) || b.match - a.match,
  sessions: (a, b) => b.sessions - a.sessions,
  newest: (a, b) => b.joinedAt.localeCompare(a.joinedAt),
};

function nextMonday(): string {
  const date = new Date();
  date.setUTCHours(0, 0, 0, 0);
  const days = (8 - date.getUTCDay()) % 7 || 7;
  return new Date(date.getTime() + days * DAY_MS).toISOString();
}

function fail(status: number, code: string, message: string, meta?: Record<string, unknown>) {
  return new ApiError({ status, code, message, ...(meta ? { meta } : {}) });
}

function matches(seed: SampleSeed, query: DiscoverQuery): boolean {
  const country = seed.countryCode ?? 'GB';
  const offset = seed.gmtOffset ?? 0;
  if ((seed.examId ?? 'final-frca') !== query.examId) return false;
  if (query.timezone === 'same' && offset !== 0) return false;
  if (query.timezone === 'near' && Math.abs(offset) > SAMPLE_RULES.nearTimezoneHours) return false;
  if (query.education.length > 0 && !query.education.includes(seed.education ?? 'postgraduate')) {
    return false;
  }
  if (query.language && !(seed.languages ?? ['en']).includes(query.language)) return false;
  if (query.onlyMyCountry && country !== SAMPLE_HOME_COUNTRY) return false;
  if (query.country && country !== query.country) return false;
  const needle = query.q.trim().toLowerCase();
  if (!needle) return true;
  return [seed.name, seed.city, ...(seed.subjects ?? [])].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

export function createMockPartnersApi({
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
  const toSent = (request: StoredRequest): SentRequest => ({
    id: request.id,
    createdAt: request.createdAt,
    expiresAt: expiry(request.createdAt),
    candidate: requestPerson(request.seed),
  });
  const toReceived = (request: StoredRequest): ReceivedRequest => ({
    ...toSent(request),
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
        myExams: SAMPLE_EXAMS,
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
      const isNarrowed = query.onlyMyCountry && query.timezone !== 'any' && !query.q.trim();
      if (current === 'empty' && isNarrowed) return { total: 0, items: [] };
      const list = SAMPLE_CANDIDATES.filter(
        (seed) =>
          !isBlocked(seed.id) && relationOf(seed.id) !== 'connected' && matches(seed, query),
      )
        .map((seed) => sampleCard(seed, relationOf(seed.id)))
        .sort(SORTERS[query.sort]);
      return { total: list.length, items: list.slice(query.offset, query.offset + query.limit) };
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

    async sendRequest({ recipientId, note }) {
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
      const request: StoredRequest = {
        id: `sent-${recipientId}-${Date.now()}`,
        seed,
        createdAt: new Date().toISOString(),
        note: note?.trim() || null,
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
