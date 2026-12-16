import {
  DEFAULT_MATCHING_SETTINGS,
  FACTOR_KEYS,
  LEGACY_DEFAULT_WEIGHTS,
  MATCHING_LIMITS,
  SORT_OPTIONS,
  WEEKDAYS,
  type FactorKey,
  type MatchingSettings,
} from './matching.constants';

export type SettingsIssue =
  'sum' | 'order' | 'below_good' | 'must_include_best' | 'unique' | 'range' | 'invalid';

export interface SettingsProblem {
  readonly field: string;
  readonly issue: SettingsIssue;
}

/** The weights always add up to this. */
const WEIGHT_TOTAL = 100;

type Range = { readonly min: number; readonly max: number };

function outOfRange(value: unknown, range: Range): boolean {
  return (
    typeof value !== 'number' || !Number.isInteger(value) || value < range.min || value > range.max
  );
}

const NUMBER_RULES = [
  'minimumScore',
  'nearTimezoneHours',
  'pageSize',
  'onlineWindowMinutes',
  'requestExpiryDays',
  'noteMaxLength',
  'weeklyRequestLimit',
  'reaskCooldownDays',
] as const;

function weightProblems(settings: MatchingSettings): SettingsProblem[] {
  const problems: SettingsProblem[] = FACTOR_KEYS.filter((key) =>
    outOfRange(settings.weights[key], MATCHING_LIMITS.weight),
  ).map((key) => ({ field: `weights.${key}`, issue: 'range' }));
  if (problems.length > 0) return problems;
  const total = FACTOR_KEYS.reduce((sum, key) => sum + settings.weights[key], 0);
  return total === WEIGHT_TOTAL ? [] : [{ field: 'weights', issue: 'sum' }];
}

function ratingProblems(settings: MatchingSettings): SettingsProblem[] {
  const { excellent, veryGood, good } = settings.ratings;
  const problems: SettingsProblem[] = (['excellent', 'veryGood', 'good'] as const)
    .filter((key) => outOfRange(settings.ratings[key], MATCHING_LIMITS.rating))
    .map((key) => ({ field: `ratings.${key}`, issue: 'range' }));
  if (problems.length > 0) return problems;
  if (!(excellent > veryGood && veryGood > good)) return [{ field: 'ratings', issue: 'order' }];
  return [];
}

function sortProblems(settings: MatchingSettings): SettingsProblem[] {
  const options = settings.sortOptions;
  if (options.some((option) => !SORT_OPTIONS.includes(option))) {
    return [{ field: 'sortOptions', issue: 'invalid' }];
  }
  if (new Set(options).size !== options.length) return [{ field: 'sortOptions', issue: 'unique' }];
  if (!options.includes('best')) return [{ field: 'sortOptions', issue: 'must_include_best' }];
  return [];
}

/** Every rule a saved MatchingSettings must keep; empty when it is fine. */
export function checkMatchingSettings(settings: MatchingSettings): SettingsProblem[] {
  const problems = [...weightProblems(settings), ...ratingProblems(settings)];
  for (const key of NUMBER_RULES) {
    if (outOfRange(settings[key], MATCHING_LIMITS[key]))
      problems.push({ field: key, issue: 'range' });
  }
  if (
    !problems.some(
      (problem) => problem.field === 'minimumScore' || problem.field.startsWith('ratings'),
    ) &&
    settings.minimumScore >= settings.ratings.good
  ) {
    problems.push({ field: 'minimumScore', issue: 'below_good' });
  }
  problems.push(...sortProblems(settings));
  if (!WEEKDAYS.includes(settings.limitResetDay)) {
    problems.push({ field: 'limitResetDay', issue: 'invalid' });
  }
  return problems;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Weights scaled to add up to exactly `total`, as whole numbers (largest remainder). */
function scaledWeights(
  weights: Readonly<Record<FactorKey, number>>,
  total: number,
): MatchingSettings['weights'] {
  const sum = FACTOR_KEYS.reduce((acc, key) => acc + weights[key], 0);
  const parts = FACTOR_KEYS.map((key) => {
    const exact = (weights[key] * total) / sum;
    return { key, whole: Math.floor(exact), rest: exact - Math.floor(exact) };
  });
  const missing = total - parts.reduce((acc, part) => acc + part.whole, 0);
  const roundedUp = new Set(
    [...parts]
      .sort((a, b) => b.rest - a.rest)
      .slice(0, missing)
      .map((part) => part.key),
  );
  return Object.fromEntries(
    parts.map(({ key, whole }) => [key, whole + (roundedUp.has(key) ? 1 : 0)]),
  ) as MatchingSettings['weights'];
}

/**
 * Stored weights as the current factors. Profession was a factor until December 2026, so
 * weights saved before then carry a `profession` key: it is dropped and the rest are scaled
 * back up to 100. Weights still at the old defaults become the new defaults. Anything else
 * (no `profession` key) is returned over the defaults unchanged, for the rules check to judge.
 */
export function weightsFromStored(stored: unknown): MatchingSettings['weights'] {
  const base = DEFAULT_MATCHING_SETTINGS.weights;
  if (!isRecord(stored)) return base;
  const merged: Record<string, unknown> = { ...base, ...stored };
  if (!('profession' in stored)) {
    return Object.fromEntries(
      FACTOR_KEYS.map((key) => [key, merged[key]]),
    ) as unknown as MatchingSettings['weights'];
  }
  const legacy = Object.entries(LEGACY_DEFAULT_WEIGHTS).every(
    ([key, value]) => stored[key] === value,
  );
  if (legacy) return base;
  const numbers = FACTOR_KEYS.map((key) => merged[key]);
  const usable = numbers.every(
    (value) => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100,
  );
  const remaining = usable ? (numbers as number[]).reduce((acc, value) => acc + value, 0) : 0;
  if (remaining <= 0) return base;
  return scaledWeights(merged as Record<FactorKey, number>, WEIGHT_TOTAL);
}

/**
 * Stored rules over the defaults. Anything unreadable, or a result that breaks a rule,
 * falls back to the defaults so Find partners always works. Keys no longer used (such as
 * the old `discoverDefaults`) are dropped by `pickSettings`; the old `profession` weight is
 * dropped by `weightsFromStored`, which scales the other weights back up to 100.
 */
export function settingsFromStored(stored: unknown): MatchingSettings {
  if (!isRecord(stored)) return DEFAULT_MATCHING_SETTINGS;
  const base = DEFAULT_MATCHING_SETTINGS;
  const merged = {
    ...base,
    ...stored,
    weights: weightsFromStored(stored.weights),
    ratings: { ...base.ratings, ...(isRecord(stored.ratings) ? stored.ratings : {}) },
  } as MatchingSettings;
  if (!Array.isArray(merged.sortOptions)) return base;
  return checkMatchingSettings(merged).length === 0 ? pickSettings(merged) : base;
}

/** Only the known keys, in a fixed order (what is stored and returned). */
export function pickSettings(settings: MatchingSettings): MatchingSettings {
  return {
    weights: Object.fromEntries(
      FACTOR_KEYS.map((key) => [key, settings.weights[key]]),
    ) as MatchingSettings['weights'],
    ratings: {
      excellent: settings.ratings.excellent,
      veryGood: settings.ratings.veryGood,
      good: settings.ratings.good,
    },
    minimumScore: settings.minimumScore,
    nearTimezoneHours: settings.nearTimezoneHours,
    sortOptions: [...settings.sortOptions],
    pageSize: settings.pageSize,
    onlineWindowMinutes: settings.onlineWindowMinutes,
    requestExpiryDays: settings.requestExpiryDays,
    noteMaxLength: settings.noteMaxLength,
    weeklyRequestLimit: settings.weeklyRequestLimit,
    limitResetDay: settings.limitResetDay,
    reaskCooldownDays: settings.reaskCooldownDays,
  };
}

/** The top-level keys whose values differ, for the audit log. */
export function changedSettingKeys(before: MatchingSettings, after: MatchingSettings): string[] {
  return (Object.keys(after) as (keyof MatchingSettings)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

const WEEKDAY_INDEX: Record<MatchingSettings['limitResetDay'], number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};
const DAY_MS = 86_400_000;

/** The current allowance week: from the last reset (00:00 UTC on the reset day) to the next. */
export function allowanceWindow(
  resetDay: MatchingSettings['limitResetDay'],
  now: Date,
): { start: Date; resetsAt: Date } {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const back = (now.getUTCDay() - WEEKDAY_INDEX[resetDay] + 7) % 7;
  const start = new Date(today - back * DAY_MS);
  return { start, resetsAt: new Date(start.getTime() + 7 * DAY_MS) };
}
