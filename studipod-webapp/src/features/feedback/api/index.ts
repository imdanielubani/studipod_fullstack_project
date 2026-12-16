import { getApiBaseUrl } from '@/config/env';
import type { ApiSession } from '@/features/sessions/api/contract';
import { ApiError, isApiError } from '@/lib/api/api-error';

import { FEEDBACK_ERROR_CODES, type FeedbackApi } from './contract';
import { createHttpFeedbackApi } from './http-feedback-api';
import type { FeedbackSubject } from './mock-feedback-api';

export * from './contract';

/**
 * Where the feedback page gets its data, the same switch as Sessions:
 * - `mock`: the in-memory API over the mock Sessions API (NEXT_PUBLIC_AUTH_MOCK=true),
 * - `http`: studipod-backend at NEXT_PUBLIC_API_URL,
 * - `unavailable`: a production build without an API URL (every call fails),
 * - `sample`: development and tests without an API, over the sample History.
 */
export type FeedbackSource = 'mock' | 'http' | 'unavailable' | 'sample';

export function feedbackSource(): FeedbackSource {
  // NODE_ENV is inlined at build time, so production bundles never use the mock or sample.
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction && process.env.NEXT_PUBLIC_AUTH_MOCK === 'true') return 'mock';
  if (process.env.NEXT_PUBLIC_API_URL) return 'http';
  return isProduction ? 'unavailable' : 'sample';
}

/** For builds without an API URL: every call reports feedback as unavailable. */
export function createUnavailableFeedbackApi(): FeedbackApi {
  const unavailable = () =>
    Promise.reject(
      new ApiError({
        status: 503,
        code: FEEDBACK_ERROR_CODES.serviceUnavailable,
        message: 'Feedback is not available yet.',
      }),
    );
  return { get: unavailable, give: unavailable, edit: unavailable };
}

/** A session from the (mock) Sessions API as the feedback rules need it. */
export function subjectOfSession(session: ApiSession): FeedbackSubject {
  const tookPart = session.participants.filter(
    (entry) => entry.response === 'accepted' && entry.noShowAt === null,
  );
  return {
    isCompleted: session.status === 'completed',
    hasPartners: tookPart.length > 0,
    endsAt: session.endsAt,
    session: {
      id: session.id,
      title: session.title,
      subject: session.subject,
      startsAt: session.startsAt,
      endsAt: session.endsAt,
      minutes: session.minutes,
    },
    partners: tookPart.map((entry) => ({
      id: entry.id,
      fullName: entry.fullName,
      firstName: entry.firstName,
      initials: entry.initials,
      avatarUrl: entry.avatarUrl,
    })),
  };
}

async function createMockFeedback(): Promise<FeedbackApi> {
  const [{ createMockFeedbackApi }, { mockFeedbackLedger }, { loadSessionsApi }] =
    await Promise.all([
      import('./mock-feedback-api'),
      import('../lib/feedback-ledger'),
      import('@/features/sessions/api'),
    ]);
  return createMockFeedbackApi({
    ledger: mockFeedbackLedger(),
    findSession: async (sessionId) => {
      try {
        return subjectOfSession(await (await loadSessionsApi()).get(sessionId));
      } catch (error) {
        if (isApiError(error) && error.code === FEEDBACK_ERROR_CODES.sessionNotFound) return null;
        throw error;
      }
    },
  });
}

async function createSampleFeedback(): Promise<FeedbackApi> {
  const [{ createMockFeedbackApi }, { findSampleSession, sampleFeedbackLedger }] =
    await Promise.all([import('./mock-feedback-api'), import('../lib/sample-feedback')]);
  return createMockFeedbackApi({
    ledger: sampleFeedbackLedger,
    findSession: findSampleSession,
    latencyMs: 0,
  });
}

async function createFeedbackApi(): Promise<FeedbackApi> {
  const source = feedbackSource();
  if (source === 'mock') return createMockFeedback();
  if (source === 'sample') return createSampleFeedback();
  let baseUrl: string | null;
  try {
    baseUrl = getApiBaseUrl();
  } catch {
    // A malformed API URL is a build mistake (next build also refuses it): fail closed.
    baseUrl = null;
  }
  return baseUrl ? createHttpFeedbackApi(baseUrl) : createUnavailableFeedbackApi();
}

let feedbackApiPromise: Promise<FeedbackApi> | null = null;

/** The Feedback API for this environment (created once per page load). */
export function loadFeedbackApi(): Promise<FeedbackApi> {
  feedbackApiPromise ??= createFeedbackApi().catch((error: unknown) => {
    feedbackApiPromise = null;
    throw error;
  });
  return feedbackApiPromise;
}
