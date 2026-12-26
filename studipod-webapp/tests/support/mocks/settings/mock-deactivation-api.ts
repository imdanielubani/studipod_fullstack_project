import { ApiError } from '@/lib/api/api-error';

import {
  DEACTIVATION_ERROR_CODES,
  type DeactivationApi,
  type DeactivationRequest,
} from '@/features/settings/api/contract';

/**
 * Development-only deactivation API (tests only), in memory for the page
 * load. The seeded account's password is the one that works; StudiPod answers in 30 days.
 */
const LATENCY_MS = 600;
const ANSWER_WITHIN_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const SEEDED_PASSWORD = 'Password123';
const wait = () => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));

export function createMockDeactivationApi(): DeactivationApi {
  let state: DeactivationRequest = { status: 'none', needsPassword: true };
  return {
    async current() {
      await wait();
      return state;
    },
    async request(input) {
      await wait();
      if (state.status === 'pending') {
        throw new ApiError({
          status: 409,
          code: DEACTIVATION_ERROR_CODES.alreadyRequested,
          message: 'You already asked to delete your account.',
        });
      }
      if (input.password !== SEEDED_PASSWORD) {
        throw new ApiError({
          status: 403,
          code: DEACTIVATION_ERROR_CODES.passwordIncorrect,
          message: 'Password is incorrect.',
        });
      }
      const now = new Date();
      state = {
        status: 'pending',
        needsPassword: true,
        reason: input.reason,
        details: input.details?.trim() || null,
        requestedAt: now.toISOString(),
        answerBy: new Date(now.getTime() + ANSWER_WITHIN_DAYS * DAY_MS).toISOString(),
        decidedAt: null,
        declineMessage: null,
      };
      return state;
    },
    async cancel() {
      await wait();
      state = { status: 'none', needsPassword: true };
    },
  };
}
