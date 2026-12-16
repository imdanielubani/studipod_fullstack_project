import { ApiError } from '@/services/http/api-error';

import {
  ANNOUNCEMENTS_PAGE_SIZE,
  ANNOUNCEMENT_LIMITS,
  NOTIFICATION_ERROR_CODES as CODES,
  type Announcement,
  type AnnouncementChallenge,
  type AnnouncementInput,
  type NotificationApi,
} from './contract';
import { ME, MOCK_AUDIENCE, seedAnnouncements } from './mock-notification-data';

/** Any six digits work in development, except this one, which is always incorrect. */
export const MOCK_WRONG_ANNOUNCEMENT_CODE = '000000';

const MINUTE_MS = 60_000;
/** One announcement every 10 minutes, across all administrators. */
const GAP_MS = 10 * MINUTE_MS;
const CODE_MS = 10 * MINUTE_MS;
const RESEND_MS = 30_000;
const ATTEMPTS = 5;
/** A queued announcement starts sending, then finishes, a few seconds later. */
const SENDING_AFTER_MS = 3000;
const SENT_AFTER_MS = 9000;
const MASKED_EMAIL = 'd••••@studipod.com';
const CODE_PATTERN = /^\d{6}$/;

type AnnouncementMethods = Pick<
  NotificationApi,
  'listAnnouncements' | 'startAnnouncement' | 'resendAnnouncementCode' | 'confirmAnnouncement'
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

/** A queued announcement as it looks now: queued, then sending, then sent with counts. */
function progressed(item: Announcement, now: number, pushAvailable: boolean): Announcement {
  if (item.status === 'sent' || item.status === 'failed') return item;
  const age = now - Date.parse(item.createdAt);
  if (age < SENDING_AFTER_MS) return item;
  const share = age >= SENT_AFTER_MS ? 1 : 0.4;
  const part = (value: number) => Math.round(value * share);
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
    sentAt: share === 1 ? new Date(Date.parse(item.createdAt) + SENT_AFTER_MS).toISOString() : null,
    counts: {
      inApp: part(MOCK_AUDIENCE),
      push: pushReach,
      email: reach(item.email, 1131, 149, 4),
    },
  };
}

/**
 * Announcements for the development API: three earlier ones, one every 10 minutes, and
 * the emailed-code step (any six digits work except 000000; five wrong codes lock the
 * account). A confirmed announcement is queued, then sends over a few seconds.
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

  const lastSentAt = () => Math.max(0, ...items.map((item) => Date.parse(item.createdAt)));
  const nextAllowedAt = () => {
    const at = lastSentAt() + GAP_MS;
    return at > Date.now() ? at : null;
  };
  const checkGap = () => {
    const at = nextAllowedAt();
    if (at !== null) {
      fail(409, CODES.announcementTooSoon, 'Another announcement was sent a moment ago.', {
        availableAt: new Date(at).toISOString(),
      });
    }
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

  return {
    async listAnnouncements(page) {
      await wait();
      const now = Date.now();
      items = items.map((item) => progressed(item, now, pushAvailable));
      const next = nextAllowedAt();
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

    async startAnnouncement(input) {
      await wait();
      const title = checkText('title', input.title, ANNOUNCEMENT_LIMITS.title);
      const body = checkText('body', input.body, ANNOUNCEMENT_LIMITS.body);
      checkGap();
      counter += 1;
      const now = Date.now();
      challenge = {
        id: `chl_ann_${counter}`,
        input: { title, body, push: input.push && pushAvailable, email: input.email },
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
      checkGap();
      challenge = null;
      const created: Announcement = {
        id: `ann_new_${counter}`,
        ...found.input,
        status: 'queued',
        createdAt: new Date().toISOString(),
        sentAt: null,
        createdBy: ME,
        counts: {
          inApp: 0,
          push: { delivered: 0, skipped: 0, failed: 0 },
          email: { delivered: 0, skipped: 0, failed: 0 },
        },
      };
      items = [created, ...items];
      return created;
    },
  };
}
