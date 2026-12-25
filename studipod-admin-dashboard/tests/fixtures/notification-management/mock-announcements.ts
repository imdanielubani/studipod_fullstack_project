import { ApiError } from '@/services/http/api-error';

import {
  ANNOUNCEMENTS_PAGE_SIZE,
  ANNOUNCEMENT_GAP_MS,
  ANNOUNCEMENT_LIMITS,
  NOTIFICATION_ERROR_CODES as CODES,
  SCHEDULE_LIMITS,
  type Announcement,
  type AnnouncementChallenge,
  type AnnouncementInput,
  type AudienceFilter,
  type NotificationApi,
} from '@/features/notification-management/api/contract';
import {
  ME,
  MOCK_AUDIENCE,
  MOCK_AUDIENCE_OPTIONS,
  mockAudienceCount,
  namedAudience,
  seedAnnouncements,
} from '@tests/fixtures/notification-management/mock-notification-data';

/** Any six digits work in development, except this one, which is always incorrect. */
export const MOCK_WRONG_ANNOUNCEMENT_CODE = '000000';

const MINUTE_MS = 60_000;
const CODE_MS = 10 * MINUTE_MS;
const RESEND_MS = 30_000;
const ATTEMPTS = 5;
/** A started announcement starts sending, then finishes, a few seconds later. */
const SENDING_AFTER_MS = 3000;
const SENT_AFTER_MS = 9000;
const MASKED_EMAIL = 'd••••@studipod.com';
const CODE_PATTERN = /^\d{6}$/;

type AnnouncementMethods = Pick<
  NotificationApi,
  | 'listAnnouncements'
  | 'startAnnouncement'
  | 'resendAnnouncementCode'
  | 'confirmAnnouncement'
  | 'getAudienceOptions'
  | 'countAudience'
  | 'cancelAnnouncement'
>;

type Challenge = {
  id: string;
  input: AnnouncementInput;
  codeExpiresAt: number;
  resendAvailableAt: number;
  attemptsLeft: number;
};

function fail(status: number, code: string, message: string, meta: object = {}): never {
  throw new ApiError({ status, code, message, requestId: 'mock_req', meta: { ...meta } });
}

function checkText(field: 'title' | 'body', text: string, max: number): string {
  const value = text.trim();
  if (!value || value.length > max) {
    throw new ApiError({
      status: 400,
      code: CODES.validation,
      message: 'Check the announcement and try again.',
      requestId: 'mock_req',
      fieldErrors: [{ field, issue: value ? 'too_long' : 'required' }],
    });
  }
  return value;
}

/** Refuses countries and exams that aren't in the development catalogue. */
function checkAudience(filter: AudienceFilter): AudienceFilter {
  const lists = [
    ['countries', filter.countries, MOCK_AUDIENCE_OPTIONS.countries],
    ['exams', filter.exams, MOCK_AUDIENCE_OPTIONS.exams],
  ] as const;
  for (const [field, values, options] of lists) {
    const unknown = values.find((value) => !options.some((option) => option.value === value));
    if (unknown) {
      fail(400, CODES.unknownAudience, 'One of the choices isn’t in the catalogue.', {
        field,
        value: unknown,
      });
    }
  }
  return {
    countries: [...new Set(filter.countries)],
    exams: [...new Set(filter.exams)],
    verifiedOnly: filter.verifiedOnly,
  };
}

/** When an announcement sends (or sent); null for ones that never will. */
function sendingTime(item: Announcement): number | null {
  if (item.status === 'cancelled') return null;
  if (item.status === 'scheduled') return item.scheduledAt ? Date.parse(item.scheduledAt) : null;
  return Date.parse(item.startedAt ?? item.createdAt);
}

/** The earliest time from `at` that is 10 minutes from every other sending time, or null. */
function nextFreeTime(items: ReadonlyArray<Announcement>, at: number): number | null {
  const taken = items
    .map(sendingTime)
    .filter((time): time is number => time !== null)
    .sort((a, b) => a - b);
  let candidate = at;
  for (const time of taken) {
    if (Math.abs(time - candidate) < ANNOUNCEMENT_GAP_MS) candidate = time + ANNOUNCEMENT_GAP_MS;
  }
  return candidate === at ? null : candidate;
}

function checkSchedule(iso: string, now: number): number {
  const at = Date.parse(iso);
  const earliest = now + SCHEDULE_LIMITS.minLeadMs;
  const latest = now + SCHEDULE_LIMITS.maxAheadMs;
  if (Number.isNaN(at) || at < earliest || at > latest) {
    fail(
      400,
      CODES.scheduleOutOfRange,
      'Choose a time at least 10 minutes and at most 30 days from now.',
      {
        field: 'scheduledAt',
        earliest: new Date(earliest).toISOString(),
        latest: new Date(latest).toISOString(),
      },
    );
  }
  return at;
}

/** A scheduled one starts at its time; a started one sends over a few seconds, with counts. */
function progressed(item: Announcement, now: number, pushAvailable: boolean): Announcement {
  if (item.status === 'scheduled' && item.scheduledAt && Date.parse(item.scheduledAt) <= now) {
    return progressed(
      { ...item, status: 'queued', startedAt: item.scheduledAt },
      now,
      pushAvailable,
    );
  }
  if (item.status !== 'queued' && item.status !== 'sending') return item;
  const started = Date.parse(item.startedAt ?? item.createdAt);
  const age = now - started;
  if (age < SENDING_AFTER_MS) return item;
  const share = age >= SENT_AFTER_MS ? 1 : 0.4;
  const reachable = mockAudienceCount({
    countries: item.audience.countries.map((option) => option.value),
    exams: item.audience.exams.map((option) => option.value),
    verifiedOnly: item.audience.verifiedOnly,
  });
  const part = (value: number) => Math.round(value * share * (reachable / MOCK_AUDIENCE));
  const reach = (isOn: boolean, delivered: number, skipped: number, failed: number) =>
    isOn
      ? { delivered: part(delivered), skipped: part(skipped), failed: part(failed) }
      : { delivered: 0, skipped: 0, failed: 0 };
  const pushReach = pushAvailable
    ? reach(item.push, 861, 412, 11)
    : reach(item.push, 0, MOCK_AUDIENCE, 0);
  return {
    ...item,
    status: share === 1 ? 'sent' : 'sending',
    sentAt: share === 1 ? new Date(started + SENT_AFTER_MS).toISOString() : null,
    counts: {
      inApp: part(MOCK_AUDIENCE),
      push: pushReach,
      email: reach(item.email, 1131, 149, 4),
    },
  };
}

/**
 * Announcements for the development API: a scheduled one, a cancelled one and three sent
 * ones; two can't start within 10 minutes of each other (scheduled ones included); the
 * emailed-code step (any six digits work except 000000; five wrong codes lock the account).
 * A confirmed announcement is queued and sends over a few seconds; a scheduled one starts
 * at its time while the page is open.
 */
export function createMockAnnouncements({
  wait,
  pushAvailable,
}: {
  wait: () => Promise<unknown>;
  pushAvailable: boolean;
}): AnnouncementMethods {
  let items = seedAnnouncements(Date.now());
  let challenge: Challenge | null = null;
  let counter = 0;

  /** Refuses a time within 10 minutes of another announcement. */
  const checkGap = (at: number, isScheduled: boolean) => {
    const free = nextFreeTime(items, at);
    if (free === null) return;
    const availableAt = new Date(free).toISOString();
    if (isScheduled) {
      fail(409, CODES.announcementTimeTaken, 'Another announcement goes out near that time.', {
        availableAt,
      });
    }
    fail(409, CODES.announcementTooSoon, 'Another announcement was sent a moment ago.', {
      availableAt,
    });
  };
  const view = (next: Challenge): AnnouncementChallenge => ({
    challengeId: next.id,
    maskedEmail: MASKED_EMAIL,
    codeExpiresAt: new Date(next.codeExpiresAt).toISOString(),
    resendAvailableAt: new Date(next.resendAvailableAt).toISOString(),
  });
  const current = (challengeId: string): Challenge => {
    if (!challenge || challenge.id !== challengeId) {
      fail(410, CODES.challengeExpired, 'This confirmation has expired. Start again.');
    }
    return challenge;
  };
  const checkTiming = (input: AnnouncementInput) => {
    const now = Date.now();
    const at = input.scheduledAt ? checkSchedule(input.scheduledAt, now) : now;
    checkGap(at, input.scheduledAt !== null);
  };

  return {
    async listAnnouncements(page) {
      await wait();
      const now = Date.now();
      items = items.map((item) => progressed(item, now, pushAvailable));
      const next = nextFreeTime(items, now);
      return {
        items: items.slice((page - 1) * ANNOUNCEMENTS_PAGE_SIZE, page * ANNOUNCEMENTS_PAGE_SIZE),
        total: items.length,
        page,
        pageSize: ANNOUNCEMENTS_PAGE_SIZE,
        audience: MOCK_AUDIENCE,
        pushAvailable,
        nextAllowedAt: next === null ? null : new Date(next).toISOString(),
      };
    },

    async getAudienceOptions() {
      await wait();
      return MOCK_AUDIENCE_OPTIONS;
    },

    async countAudience(filter) {
      await wait();
      return mockAudienceCount(checkAudience(filter));
    },

    async startAnnouncement(input) {
      await wait();
      const title = checkText('title', input.title, ANNOUNCEMENT_LIMITS.title);
      const body = checkText('body', input.body, ANNOUNCEMENT_LIMITS.body);
      const audience = checkAudience(input.audience);
      checkTiming(input);
      counter += 1;
      const now = Date.now();
      challenge = {
        id: `chl_ann_${counter}`,
        input: { ...input, title, body, audience, push: input.push && pushAvailable },
        codeExpiresAt: now + CODE_MS,
        resendAvailableAt: now + RESEND_MS,
        attemptsLeft: ATTEMPTS,
      };
      return view(challenge);
    },

    async resendAnnouncementCode(challengeId) {
      await wait();
      const found = current(challengeId);
      if (found.resendAvailableAt > Date.now()) {
        fail(429, CODES.resendTooSoon, 'Wait a moment before asking for another code.', {
          resendAvailableAt: new Date(found.resendAvailableAt).toISOString(),
        });
      }
      const now = Date.now();
      challenge = { ...found, codeExpiresAt: now + CODE_MS, resendAvailableAt: now + RESEND_MS };
      return view(challenge);
    },

    async confirmAnnouncement(challengeId, code) {
      await wait();
      const found = current(challengeId);
      if (found.codeExpiresAt <= Date.now()) {
        fail(400, CODES.codeExpired, 'That code has expired. Send a new one.');
      }
      if (!CODE_PATTERN.test(code) || code === MOCK_WRONG_ANNOUNCEMENT_CODE) {
        const attemptsLeft = found.attemptsLeft - 1;
        if (attemptsLeft <= 0) {
          challenge = null;
          fail(423, CODES.accountLocked, 'Too many wrong codes. Try again in 15 minutes.');
        }
        challenge = { ...found, attemptsLeft };
        fail(400, CODES.codeIncorrect, 'That code is incorrect.', {
          attemptsRemaining: attemptsLeft,
        });
      }
      checkTiming(found.input);
      challenge = null;
      const now = new Date().toISOString();
      const { audience, scheduledAt, ...words } = found.input;
      const created: Announcement = {
        id: `ann_new_${counter}`,
        ...words,
        status: scheduledAt ? 'scheduled' : 'queued',
        audience: namedAudience(audience),
        createdAt: now,
        scheduledAt,
        startedAt: scheduledAt ? null : now,
        sentAt: null,
        cancelledAt: null,
        createdBy: ME,
        cancelledBy: null,
        counts: {
          inApp: 0,
          push: { delivered: 0, skipped: 0, failed: 0 },
          email: { delivered: 0, skipped: 0, failed: 0 },
        },
      };
      items = [created, ...items];
      return created;
    },

    async cancelAnnouncement(id) {
      await wait();
      const found = items.find((item) => item.id === id);
      if (!found) fail(404, CODES.notFound, 'We couldn’t find this announcement.');
      const now = Date.now();
      const latest = progressed(found, now, pushAvailable);
      if (latest.status !== 'scheduled') {
        fail(409, CODES.notCancellable, 'This announcement has already started.', {
          status: latest.status,
        });
      }
      const cancelled: Announcement = {
        ...latest,
        status: 'cancelled',
        cancelledAt: new Date(now).toISOString(),
        cancelledBy: ME,
      };
      items = items.map((item) => (item.id === id ? cancelled : item));
      return cancelled;
    },
  };
}
