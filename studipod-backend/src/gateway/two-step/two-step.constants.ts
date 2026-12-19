// Two-step verification (an authenticator app) for candidates: Settings › Password & security
// and the code step of logging in. Rules, error codes and audit event names.

const MINUTE_MS = 60_000;

export const TWO_STEP_SIGN_IN_RULES = {
  /** The code step of logging in must be finished within 5 minutes. */
  challengeTtlMs: 5 * MINUTE_MS,
  /** Wrong codes allowed on one log-in before it has to start again. */
  maxChallengeAttempts: 5,
} as const;

export const TWO_STEP_ERROR_CODES = {
  alreadyOn: 'TWO_STEP_ALREADY_ON',
  notOn: 'TWO_STEP_NOT_ON',
  setupExpired: 'TWO_STEP_SETUP_EXPIRED',
  codeIncorrect: 'TWO_STEP_CODE_INCORRECT',
  challengeInvalid: 'TWO_STEP_CHALLENGE_INVALID',
  confirmationRequired: 'TWO_STEP_CONFIRMATION_REQUIRED',
} as const;

export { TWO_STEP_AUDIT } from '../../modules/authentication/two-step/two-step-audit';
