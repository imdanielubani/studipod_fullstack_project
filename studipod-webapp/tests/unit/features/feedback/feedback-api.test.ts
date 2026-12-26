import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  createUnavailableFeedbackApi,
  DEFAULT_FEEDBACK_OPTIONS,
  type FeedbackInput,
  type FeedbackState,
} from '@/features/feedback/api';
import {
  createHttpFeedbackApi,
  feedbackStateSchema,
} from '@/features/feedback/api/http-feedback-api';
import {
  createMockFeedbackApi,
  subjectOfSession,
  type FeedbackSubject,
} from '../../../support/mocks/feedback/mock-feedback-api';
import {
  createFeedbackLedger,
  createMockFeedbackLedger,
} from '../../../support/mocks/feedback/feedback-ledger';
import { feedbackProblemOf, fieldsWithErrors } from '@/features/feedback/lib/feedback-problems';
import { DEFAULT_BOOKING_RULES } from '@/features/sessions/api';
import { overviewSchema, sessionSchema } from '@/features/sessions/api/http-sessions-api';
import { createMockSessionsApi } from '../../../support/mocks/sessions/mock-sessions-api';
import { mapOverview } from '@/features/sessions/lib/session-mapper';
import { ApiError, isApiError } from '@/lib/api/api-error';

import { apiSession, SARAH } from '../sessions/session-fixtures';

const BASE = 'http://api.test/api/v1';
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function state(overrides: Partial<FeedbackState> = {}): FeedbackState {
  return {
    sessionId: 's1',
    status: 'open',
    canGive: true,
    canEdit: false,
    closesAt: '2026-12-19T20:00:00.000Z',
    editableUntil: null,
    session: {
      id: 's1',
      title: 'Pharmacology',
      subject: 'Pharmacology',
      startsAt: '2026-12-12T19:00:00.000Z',
      endsAt: '2026-12-12T20:00:00.000Z',
      minutes: 60,
    },
    partners: [
      {
        id: 'p-sarah',
        fullName: 'Sarah Kingsley',
        firstName: 'Sarah',
        initials: 'SK',
        avatarUrl: null,
      },
    ],
    feedback: null,
    options: DEFAULT_FEEDBACK_OPTIONS,
    ...overrides,
  };
}

function serve(status: number, body: unknown) {
  const fetch = vi.fn(() =>
    Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const call = (fetch: ReturnType<typeof serve>, index = 0) =>
  fetch.mock.calls[index] as unknown as [string, RequestInit];

const caught = (promise: Promise<unknown>) => promise.catch((error: unknown) => error);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('feedback contract', () => {
  it('reads a feedback state with what was given', () => {
    const parsed = feedbackStateSchema.parse(
      state({
        status: 'given',
        canGive: false,
        canEdit: true,
        editableUntil: '2026-12-13T21:00:00.000Z',
        feedback: {
          rating: 4,
          tags: ['clearExplanations', 'startedLate'],
          comment: null,
          studyAgain: true,
          reported: false,
          createdAt: '2026-12-12T21:00:00.000Z',
          updatedAt: '2026-12-12T21:00:00.000Z',
        },
      }),
    );
    expect(parsed.feedback?.rating).toBe(4);
    expect(parsed.partners[0]?.fullName).toBe('Sarah Kingsley');
  });

  it('refuses an unknown status or a rating out of range', () => {
    expect(feedbackStateSchema.safeParse({ ...state(), status: 'pending' }).success).toBe(false);
    const badRating = state({
      feedback: {
        rating: 6,
        tags: [],
        comment: null,
        studyAgain: null,
        reported: false,
        createdAt: '2026-12-12T21:00:00.000Z',
        updatedAt: '2026-12-12T21:00:00.000Z',
      },
    });
    expect(feedbackStateSchema.safeParse(badRating).success).toBe(false);
  });

  it('leaves out tags and reasons this app does not know yet', () => {
    const parsed = feedbackStateSchema.parse({
      ...state(),
      options: {
        ...DEFAULT_FEEDBACK_OPTIONS,
        tags: ['focused', 'brandNew'],
        reportReasons: ['spam', 'mystery'],
      },
    });
    expect(parsed.options.tags).toEqual(['focused']);
    expect(parsed.options.reportReasons).toEqual(['spam']);
  });

  it('reads sessions with and without the feedback summary', () => {
    expect(sessionSchema.parse(apiSession()).feedback).toBeUndefined();
    expect(sessionSchema.parse(apiSession({ feedback: null })).feedback).toBeNull();
    const given = sessionSchema.parse(
      apiSession({
        status: 'completed',
        feedback: { status: 'given', closesAt: '2026-12-19T20:00:00.000Z', rating: 5 },
      }),
    );
    expect(given.feedback).toEqual({
      status: 'given',
      closesAt: '2026-12-19T20:00:00.000Z',
      rating: 5,
    });
    expect(
      sessionSchema.safeParse(
        apiSession({ feedback: { status: 'later' as 'open', closesAt: 'x', rating: null } }),
      ).success,
    ).toBe(false);
  });

  it('maps the summary onto History with the closing date as a label', () => {
    const overview = overviewSchema.parse({
      upcoming: [],
      incoming: [],
      sent: [],
      history: [
        apiSession({
          id: 'h1',
          status: 'completed',
          phase: 'past',
          feedback: { status: 'open', closesAt: '2026-12-19T20:00:00.000Z', rating: null },
        }),
      ],
      settings: DEFAULT_BOOKING_RULES,
      weekly: { used: 0, limit: 10, resetsAt: '2026-12-14T00:00:00.000Z' },
    });
    const mapped = mapOverview(overview, {
      today: '2026-12-13',
      now: new Date('2026-12-13T10:00:00.000Z'),
      timeZone: 'Europe/London',
    });
    expect(mapped.history[0]?.feedback).toEqual({
      status: 'open',
      closesAt: 'Sat 19 Dec',
      rating: null,
    });
  });
});

describe('createHttpFeedbackApi', () => {
  it('loads GET /sessions/:id/feedback', async () => {
    const fetch = serve(200, { data: state() });
    const loaded = await createHttpFeedbackApi(BASE).get('s 1');
    expect(loaded.status).toBe('open');
    expect(call(fetch)[0]).toBe(`${BASE}/sessions/s%201/feedback`);
    expect(call(fetch)[1].method).toBe('GET');
  });

  it('gives with POST and changes with PUT, sending the input as JSON', async () => {
    const input: FeedbackInput = {
      rating: 5,
      tags: ['focused'],
      comment: 'Great session',
      studyAgain: true,
      report: { userId: 'p-sarah', reason: 'other', details: 'Late twice' },
    };
    const given = serve(201, { data: state({ status: 'given' }) });
    await createHttpFeedbackApi(BASE).give('s1', input);
    expect(call(given)[0]).toBe(`${BASE}/sessions/s1/feedback`);
    expect(call(given)[1].method).toBe('POST');
    expect(JSON.parse(String(call(given)[1].body))).toEqual(input);

    const edited = serve(200, { data: state({ status: 'given' }) });
    await createHttpFeedbackApi(BASE).edit('s1', { rating: 3 });
    expect(call(edited)[1].method).toBe('PUT');
    expect(JSON.parse(String(call(edited)[1].body))).toEqual({ rating: 3 });
  });

  it('turns API errors into ApiErrors the page explains', async () => {
    serve(409, { error: { code: 'feedback.already_given', message: 'Already given.' } });
    const already = await caught(createHttpFeedbackApi(BASE).give('s1', { rating: 4 }));
    expect(isApiError(already) && already.status).toBe(409);
    expect(feedbackProblemOf(already)).toBe('alreadyGiven');

    serve(400, {
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Validation failed.',
        details: [
          { field: 'comment', issue: 'must not contain HTML' },
          { field: 'report.userId', issue: 'must be someone in the session' },
          { field: 'tags.2', issue: 'unknown tag' },
        ],
      },
    });
    const invalid = await caught(createHttpFeedbackApi(BASE).give('s1', { rating: 4 }));
    expect(feedbackProblemOf(invalid)).toBe('invalid');
    expect(fieldsWithErrors(invalid)).toEqual(['comment', 'reportUser', 'tags']);

    serve(404, { error: { code: 'sessions.not_found', message: 'Not found.' } });
    expect(feedbackProblemOf(await caught(createHttpFeedbackApi(BASE).get('nope')))).toBe(
      'notFound',
    );

    serve(429, { error: { code: 'RATE_LIMITED', message: 'Slow down.' } });
    expect(feedbackProblemOf(await caught(createHttpFeedbackApi(BASE).get('s1')))).toBe(
      'rateLimited',
    );
  });

  it('refuses an answer that is not a feedback state', async () => {
    serve(200, { data: { ...state(), status: 'mystery' } });
    const error = await caught(createHttpFeedbackApi(BASE).get('s1'));
    expect(isApiError(error) && error.code).toBe('INVALID_RESPONSE');
  });

  it('reports a build without an API as unavailable', async () => {
    const error = await caught(createUnavailableFeedbackApi().get('s1'));
    expect(isApiError(error) && error.code).toBe('feedback.service_unavailable');
    expect(feedbackProblemOf(new Error('boom'))).toBe('other');
    expect(feedbackProblemOf(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: '' }))).toBe(
      'offline',
    );
  });
});

describe('createMockFeedbackApi', () => {
  const ENDS = new Date('2026-12-12T20:00:00.000Z');

  function subject(overrides: Partial<FeedbackSubject> = {}): FeedbackSubject {
    return {
      isCompleted: true,
      hasPartners: true,
      endsAt: ENDS.toISOString(),
      session: { ...state().session },
      partners: [...state().partners],
      ...overrides,
    };
  }

  function setup(found: FeedbackSubject | null = subject()) {
    let now = new Date(ENDS.getTime() + HOUR_MS);
    const api = createMockFeedbackApi({
      findSession: (id) => Promise.resolve(id === 's1' ? found : null),
      ledger: createFeedbackLedger(),
      now: () => now,
      latencyMs: 0,
    });
    return { api, travel: (ms: number) => (now = new Date(now.getTime() + ms)) };
  }

  const codeOf = async (promise: Promise<unknown>) => {
    const error = await caught(promise);
    return isApiError(error) ? error.code : null;
  };

  it('is open after a completed session and given once', async () => {
    const { api } = setup();
    const open = await api.get('s1');
    expect(open).toMatchObject({ status: 'open', canGive: true, feedback: null });
    expect(open.closesAt).toBe(new Date(ENDS.getTime() + 7 * DAY_MS).toISOString());

    const given = await api.give('s1', {
      rating: 4,
      tags: ['focused'],
      comment: '  Good pace  ',
      studyAgain: true,
    });
    expect(given).toMatchObject({ status: 'given', canGive: false, canEdit: true });
    expect(given.feedback).toMatchObject({ rating: 4, comment: 'Good pace', reported: false });

    expect(await codeOf(api.give('s1', { rating: 5 }))).toBe('feedback.already_given');
  });

  it('closes 7 days after the session ends', async () => {
    const { api, travel } = setup();
    travel(7 * DAY_MS);
    expect((await api.get('s1')).status).toBe('closed');
    expect(await codeOf(api.give('s1', { rating: 3 }))).toBe('feedback.closed');
  });

  it('can be changed for 24 hours, then not', async () => {
    const { api, travel } = setup();
    expect(await codeOf(api.edit('s1', { rating: 2 }))).toBe('feedback.not_found');
    await api.give('s1', { rating: 4, tags: ['focused'] });
    travel(23 * HOUR_MS);
    const edited = await api.edit('s1', { rating: 2 });
    expect(edited.feedback).toMatchObject({ rating: 2, tags: [] });
    travel(2 * HOUR_MS);
    const late = await api.get('s1');
    expect(late.canEdit).toBe(false);
    expect(await codeOf(api.edit('s1', { rating: 5 }))).toBe('feedback.edit_closed');
  });

  it('files one report only', async () => {
    const { api } = setup();
    const report = { userId: 'p-sarah', reason: 'harassment' as const };
    const given = await api.give('s1', { rating: 1, report });
    expect(given.feedback?.reported).toBe(true);
    expect(await codeOf(api.edit('s1', { rating: 1, report }))).toBe('feedback.already_reported');
    // Changing the rating keeps the report.
    expect((await api.edit('s1', { rating: 2 })).feedback?.reported).toBe(true);
  });

  it('checks the input the way the API does', async () => {
    const { api } = setup();
    const error = await caught(
      api.give('s1', {
        rating: 0,
        tags: ['focused', 'focused'],
        comment: 'Use <b>bold</b>',
        report: { userId: 'someone-else', reason: 'spam', details: 'x'.repeat(501) },
      }),
    );
    expect(isApiError(error) && error.code).toBe('VALIDATION_FAILED');
    expect(fieldsWithErrors(error)).toEqual([
      'rating',
      'tags',
      'comment',
      'reportUser',
      'reportDetails',
    ]);
  });

  it('is unavailable without a completed session with someone else, and 404 without one', async () => {
    const notDone = setup(subject({ isCompleted: false }));
    expect(await notDone.api.get('s1')).toMatchObject({ status: 'unavailable', closesAt: null });
    expect(await codeOf(notDone.api.give('s1', { rating: 4 }))).toBe('feedback.unavailable');
    const alone = setup(subject({ hasPartners: false }));
    expect((await alone.api.get('s1')).status).toBe('unavailable');
    expect(await codeOf(alone.api.get('missing'))).toBe('sessions.not_found');
  });
});

describe('mock Sessions API with feedback', () => {
  it('shows open, given and closed feedback, and a rating given through the mock', async () => {
    const now = () => new Date(2026, 11, 16, 12, 0);
    const ledger = createMockFeedbackLedger(now);
    const sessions = createMockSessionsApi(now, ledger);
    const overview = await sessions.overview();
    const byId = (id: string) => overview.history.find((entry) => entry.id === id);
    expect(byId('h1')?.feedback).toMatchObject({ status: 'open', rating: null });
    expect(byId('h2')?.feedback).toMatchObject({ status: 'given', rating: 4 });
    expect(byId('h3')?.feedback?.status).toBe('closed');
    expect(byId('h0')?.feedback).toBeNull();

    const feedback = createMockFeedbackApi({
      ledger,
      now,
      latencyMs: 0,
      findSession: async (id) => subjectOfSession(await sessions.get(id)),
    });
    const h2 = await feedback.get('h2');
    expect(h2).toMatchObject({ status: 'given', canEdit: true });
    expect(h2.partners.map((partner) => partner.fullName)).toEqual(['Chidi Okafor']);

    await feedback.give('h1', { rating: 5 });
    expect((await sessions.get('h1')).feedback).toMatchObject({ status: 'given', rating: 5 });
  });

  it('counts only the people who took part as partners', () => {
    const missed = { ...SARAH, id: 'p-ben', noShowAt: '2026-12-12T19:12:00.000Z' };
    const subjectOf = subjectOfSession(
      apiSession({ status: 'completed', participants: [SARAH, missed] }),
    );
    expect(subjectOf.partners.map((partner) => partner.id)).toEqual(['p-sarah']);
    expect(subjectOf.isCompleted).toBe(true);
  });
});
