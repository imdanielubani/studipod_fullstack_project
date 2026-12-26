import { ApiError } from '@/lib/api/api-error';

import {
  APPEAL_MESSAGE_MAX,
  APPEAL_MESSAGE_MIN,
  MODERATION_ERROR_CODES,
  type AccountStanding,
  type ModerationApi,
  type Notice,
  type TokenDecision,
} from '@/features/moderation/api/contract';
import { mockModerationState } from './mock-moderation-state';

/**
 * In-memory Moderation API for development (tests only). The decisions come
 * from `mockModerationState` (sessionStorage `studipod.mock.moderation`). Appeal links:
 * token "demo-suspend" opens a suspension, "demo-used" one already appealed; others are
 * invalid.
 */

const DAY_MS = 86_400_000;
const APPEAL_DAYS = 14;
const RESTRICTION_DAYS = 7;

/** The sample support address (the same one the sample Help centre shows). */
const SUPPORT_EMAIL = 'support@studipod.com';

function fail(
  code: string,
  message: string,
  status: number,
  meta?: Readonly<Record<string, unknown>>,
): ApiError {
  return new ApiError({ status, code, message, ...(meta ? { meta } : {}) });
}

export function createMockModerationApi(now: () => number = () => Date.now()): ModerationApi {
  const seen = new Set<string>();
  const appeals = new Map<string, NonNullable<Notice['appeal']>>();
  const tokenAppeals = new Set<string>(['demo-used']);

  const notices = (): Notice[] => {
    const scenario = mockModerationState.scenario();
    if (scenario === 'none') return [];
    const decided = mockModerationState.decidedAt();
    const id = `decision-${scenario}`;
    const appealBy = new Date(decided + APPEAL_DAYS * DAY_MS).toISOString();
    const appeal = appeals.get(id) ?? null;
    return [
      {
        id,
        kind: scenario,
        reasonCategory: 'harassment',
        createdAt: new Date(decided).toISOString(),
        endsAt:
          scenario === 'restrict'
            ? new Date(decided + RESTRICTION_DAYS * DAY_MS).toISOString()
            : null,
        appealBy,
        canAppeal: appeal === null && now() < Date.parse(appealBy),
        appeal,
        seenAt: seen.has(id) ? new Date(now()).toISOString() : null,
        isChanged: appeal?.status === 'changed',
      },
    ];
  };

  const standing = (): AccountStanding => {
    const until = mockModerationState.restrictionUntil();
    return {
      restriction: until ? { until, reasonCategory: 'harassment' } : null,
      notices: notices(),
      reportUpdates:
        mockModerationState.scenario() === 'none'
          ? []
          : [
              {
                id: 'case-ben',
                at: new Date(now() - DAY_MS).toISOString(),
                outcome: 'actionTaken',
              },
            ],
    };
  };

  const checkMessage = (message: string) => {
    const length = message.trim().length;
    if (length < APPEAL_MESSAGE_MIN || length > APPEAL_MESSAGE_MAX) {
      throw fail('common.validation_failed', 'Check the appeal.', 400);
    }
  };

  const tokenDecision = (token: string): TokenDecision => {
    if (token !== 'demo-suspend' && token !== 'demo-used') {
      throw fail(MODERATION_ERROR_CODES.invalidToken, 'This link no longer works.', 400, {
        supportEmail: SUPPORT_EMAIL,
      });
    }
    const decided = now() - DAY_MS;
    return {
      kind: 'suspend',
      reasonCategory: 'harassment',
      createdAt: new Date(decided).toISOString(),
      appealBy: new Date(decided + APPEAL_DAYS * DAY_MS).toISOString(),
      alreadyAppealed: tokenAppeals.has(token),
      supportEmail: SUPPORT_EMAIL,
    };
  };

  const delay = <T>(value: () => T): Promise<T> =>
    new Promise((resolve, reject) => {
      setTimeout(() => {
        try {
          resolve(structuredClone(value()));
        } catch (error) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      }, 150);
    });

  return {
    standing: () => delay(standing),
    markSeen: (noticeId) =>
      delay(() => {
        seen.add(noticeId);
      }),
    appeal: (decisionId, message) =>
      delay(() => {
        checkMessage(message);
        const notice = notices().find((entry) => entry.id === decisionId);
        if (!notice) throw fail(MODERATION_ERROR_CODES.appealClosed, 'Appeals are closed.', 409);
        if (notice.appeal) {
          throw fail(MODERATION_ERROR_CODES.alreadyAppealed, 'Already appealed.', 409);
        }
        if (!notice.canAppeal) {
          throw fail(MODERATION_ERROR_CODES.appealClosed, 'Appeals are closed.', 409);
        }
        appeals.set(decisionId, {
          status: 'waiting',
          createdAt: new Date(now()).toISOString(),
          answeredAt: null,
        });
        const updated = notices().find((entry) => entry.id === decisionId);
        if (!updated) throw fail(MODERATION_ERROR_CODES.appealClosed, 'Appeals are closed.', 409);
        return updated;
      }),
    tokenDecision: (token) => delay(() => tokenDecision(token)),
    appealWithToken: (token, message) =>
      delay(() => {
        checkMessage(message);
        const decision = tokenDecision(token);
        if (decision.alreadyAppealed) {
          throw fail(MODERATION_ERROR_CODES.alreadyAppealed, 'Already appealed.', 409);
        }
        tokenAppeals.add(token);
      }),
  };
}
