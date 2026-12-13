import { ApiError, CLIENT_ERROR_CODES } from '@/lib/api/api-error';

import { parsePreview, type PartnersPreview } from '../lib/partners-routes';
import {
  PARTNERS_ERROR_CODES,
  type BlockSource,
  type BlockedUser,
  type CodeOption,
  type Option,
  type PartnersApi,
  type PartnersRules,
} from './contract';

/**
 * In-memory Find partners for local development (NEXT_PUBLIC_AUTH_MOCK=true, never in
 * production builds). It has no candidates: only real people appear in Find partners, so
 * here Discover, Home's Recommended partners, My partners and Requests are all empty, the
 * way a new account sees them. The filters, rules and allowance still follow the backend.
 *
 * `?preview=` on the page picks a design state: loading (never answers), error (Discover
 * fails), unverified, limit (the weekly allowance is used up), no-timezone / no-schedule
 * (those filters turn off) and no-exams (the "add an exam" state).
 */

const DEFAULT_LATENCY_MS = 500;
const DAY_MS = 86_400_000;
const WEEKLY_LIMIT = 5;

const EXAMS = [
  { id: 'final-frca', name: 'Final FRCA' },
  { id: 'primary-frca', name: 'Primary FRCA' },
];

const HOME_COUNTRY = 'GB';

const OPTIONS: { educationLevels: Option[]; languages: CodeOption[]; countries: CodeOption[] } = {
  educationLevels: [
    { id: 'secondary', label: 'Secondary school' },
    { id: 'diploma', label: 'Diploma or certificate' },
    { id: 'bachelor', label: 'Bachelor’s degree' },
    { id: 'postgraduate', label: 'Postgraduate degree' },
    { id: 'doctorate', label: 'Doctorate' },
    { id: 'professional', label: 'Professional qualification' },
  ],
  languages: [
    { code: 'en', label: 'English' },
    { code: 'fr', label: 'French' },
  ],
  countries: [{ code: 'GB', label: 'United Kingdom' }],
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
 * Settings › Blocked users for the seeded account. Not Find partners people: Groups' mock
 * shows Olivia Grant's messages collapsed because she is blocked here.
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

type State = { preview: PartnersPreview; blocks: BlockedUser[] };

const urlPreview = (): PartnersPreview =>
  typeof window === 'undefined'
    ? 'default'
    : parsePreview(new URLSearchParams(window.location.search).get('preview'));

const seedState = (preview: PartnersPreview): State => ({ preview, blocks: [...SEEDED_BLOCKS] });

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
    used: current === 'limit' ? WEEKLY_LIMIT : 0,
    resetsAt: nextMonday(),
  });

  return {
    async overview() {
      const current = await respond();
      return {
        emailVerified: current !== 'unverified',
        homeCountry: HOME_COUNTRY,
        viewer: { hasTimezone: current !== 'no-timezone', hasSchedule: current !== 'no-schedule' },
        myExams: current === 'no-exams' ? [] : EXAMS,
        options: OPTIONS,
        rules: RULES,
        allowance: allowance(current),
        counts: { partners: 0, received: 0 },
      };
    },

    async discover() {
      const current = await respond();
      if (current === 'error') {
        throw fail(0, CLIENT_ERROR_CODES.network, 'Could not reach the server.');
      }
      return { total: 0, items: [], facets: { languages: [], countries: [] } };
    },

    async profile() {
      await respond();
      throw notFound();
    },

    async sendRequest() {
      const current = await respond();
      if (current === 'unverified') {
        throw fail(403, PARTNERS_ERROR_CODES.emailNotVerified, 'Verify your email first.');
      }
      if (current === 'limit') {
        throw fail(429, PARTNERS_ERROR_CODES.limitReached, 'Weekly limit reached.', {
          allowance: allowance(current),
        });
      }
      throw notFound();
    },

    async listRequests() {
      await respond();
      return { received: [], sent: [] };
    },

    async acceptRequest() {
      await respond();
      throw noRequest();
    },

    async declineRequest() {
      await respond();
      throw noRequest();
    },

    async withdrawRequest() {
      await respond();
      throw noRequest();
    },

    async listPartners() {
      await respond();
      return [];
    },

    async removePartner() {
      await respond();
    },

    async listBlocks() {
      await respond();
      return state.blocks.map((entry) => ({ ...entry }));
    },

    async block(userId, source: BlockSource) {
      await respond();
      if (state.blocks.some((entry) => entry.userId === userId)) return;
      const known = SEEDED_BLOCKS.find((entry) => entry.userId === userId);
      if (!known) throw notFound();
      state = {
        ...state,
        blocks: [{ ...known, blockedAt: new Date().toISOString(), source }, ...state.blocks],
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
