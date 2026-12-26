import type { HomeApi, HomeSummary } from '@/features/dashboard/api/contract';

const DAY_MS = 86_400_000;

/** Monday 00:00 of this week and of the next, on the device. */
function weekAround(now: Date): HomeSummary['week'] {
  const daysSinceMonday = (now.getDay() + 6) % 7;
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysSinceMonday);
  return {
    startsAt: monday.toISOString(),
    endsAt: new Date(monday.getTime() + 7 * DAY_MS).toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
}

type Options = { latencyMs?: number; now?: () => Date };

/**
 * In-memory Home API for development (tests only), answering like
 * studipod-backend: three sessions booked this week, an hour and a half practised, and a
 * profile that only lacks a photo.
 */
export function createMockHomeApi({
  latencyMs = 300,
  now = () => new Date(),
}: Options = {}): HomeApi {
  return {
    async summary() {
      await new Promise((resolve) => setTimeout(resolve, latencyMs));
      return {
        week: weekAround(now()),
        sessionsThisWeek: 3,
        practiceMinutesThisWeek: 90,
        profile: { completion: 90, missing: ['photo'] },
      };
    },
  };
}
