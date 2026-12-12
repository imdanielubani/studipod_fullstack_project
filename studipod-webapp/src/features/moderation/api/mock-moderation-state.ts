/**
 * What the development mock (NEXT_PUBLIC_AUTH_MOCK=true) says StudiPod decided about the
 * signed-in candidate. Set `studipod.mock.moderation` in sessionStorage to "warn" or
 * "restrict" to see those screens; anything else means nothing was decided.
 */

export type MockModerationScenario = 'none' | 'warn' | 'restrict';

const SCENARIO_KEY = 'studipod.mock.moderation';
const DAY_MS = 86_400_000;
const RESTRICTION_DAYS = 7;

function scenario(): MockModerationScenario {
  if (typeof window === 'undefined') return 'none';
  const value = window.sessionStorage.getItem(SCENARIO_KEY);
  return value === 'warn' || value === 'restrict' ? value : 'none';
}

/** When the scenario's decisions were made: fixed per page load, so dates stay put. */
const decidedAt = Date.now() - 2 * 3_600_000;

let liftedAt: number | null = null;

export const mockModerationState = {
  scenario,
  decidedAt: () => decidedAt,
  /** The end of the messaging restriction, or null. */
  restrictionUntil: (): string | null =>
    scenario() === 'restrict' && liftedAt === null
      ? new Date(decidedAt + RESTRICTION_DAYS * DAY_MS).toISOString()
      : null,
  lift: () => {
    liftedAt = Date.now();
  },
};
