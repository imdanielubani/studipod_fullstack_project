import {
  BOOKING_LIMITS,
  DEFAULT_BOOKING_SETTINGS,
  VISIBILITIES,
  type BookingSettings,
  type PublicBookingSettings,
} from './bookings.constants';

export type BookingSettingsIssue = 'range' | 'order' | 'unique' | 'required' | 'invalid';

export interface BookingSettingsProblem {
  readonly field: string;
  readonly issue: BookingSettingsIssue;
}

type Range = { readonly min: number; readonly max: number };

function outOfRange(value: unknown, range: Range): boolean {
  return (
    typeof value !== 'number' || !Number.isInteger(value) || value < range.min || value > range.max
  );
}

function lengthProblems(settings: BookingSettings): BookingSettingsProblem[] {
  const lengths = settings.sessionLengths;
  if (!Array.isArray(lengths) || outOfRange(lengths.length, BOOKING_LIMITS.sessionLengthCount)) {
    return [{ field: 'sessionLengths', issue: 'range' }];
  }
  if (lengths.some((value) => outOfRange(value, BOOKING_LIMITS.sessionLength))) {
    return [{ field: 'sessionLengths', issue: 'range' }];
  }
  if (new Set(lengths).size !== lengths.length)
    return [{ field: 'sessionLengths', issue: 'unique' }];
  if (lengths.some((value, index) => index > 0 && value <= (lengths[index - 1] ?? 0))) {
    return [{ field: 'sessionLengths', issue: 'order' }];
  }
  return [];
}

function customProblems(settings: BookingSettings): BookingSettingsProblem[] {
  const custom = settings.customLength;
  const problems: BookingSettingsProblem[] = [];
  if (typeof custom.enabled !== 'boolean')
    problems.push({ field: 'customLength.enabled', issue: 'invalid' });
  if (outOfRange(custom.min, BOOKING_LIMITS.customLength)) {
    problems.push({ field: 'customLength.min', issue: 'range' });
  }
  if (outOfRange(custom.max, BOOKING_LIMITS.customLength)) {
    problems.push({ field: 'customLength.max', issue: 'range' });
  }
  if (problems.length === 0 && custom.min >= custom.max) {
    problems.push({ field: 'customLength', issue: 'order' });
  }
  return problems;
}

function visibilityProblems(settings: BookingSettings): BookingSettingsProblem[] {
  const problems: BookingSettingsProblem[] = [];
  for (const key of VISIBILITIES) {
    if (outOfRange(settings.maxPeople[key], BOOKING_LIMITS.maxPeople)) {
      problems.push({ field: `maxPeople.${key}`, issue: 'range' });
    }
    if (typeof settings.visibility[key] !== 'boolean') {
      problems.push({ field: `visibility.${key}`, issue: 'invalid' });
    }
  }
  if (
    settings.visibility.private !== true &&
    !problems.some((p) => p.field === 'visibility.private')
  ) {
    problems.push({ field: 'visibility.private', issue: 'required' });
  }
  return problems;
}

const NUMBER_RULES = [
  'requestExpiryDays',
  'lateCancellationHours',
  'joinOpensMinutes',
  'noShowAfterMinutes',
  'practiseNowExpirySeconds',
  'weeklyBookingLimit',
] as const;

const RELIABILITY_RULES = ['windowDays', 'flagAfterStrikes', 'restrictionDays'] as const;

/** Every rule saved BookingSettings must keep; empty when they are fine. */
export function checkBookingSettings(settings: BookingSettings): BookingSettingsProblem[] {
  const problems = [
    ...lengthProblems(settings),
    ...customProblems(settings),
    ...visibilityProblems(settings),
  ];
  for (const key of NUMBER_RULES) {
    if (outOfRange(settings[key], BOOKING_LIMITS[key]))
      problems.push({ field: key, issue: 'range' });
  }
  for (const key of RELIABILITY_RULES) {
    if (outOfRange(settings.reliability[key], BOOKING_LIMITS[key])) {
      problems.push({ field: `reliability.${key}`, issue: 'range' });
    }
  }
  return problems;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nested<T extends object>(base: T, stored: Record<string, unknown>, key: string): T {
  const value = stored[key];
  return { ...base, ...(isRecord(value) ? value : {}) };
}

/**
 * Stored rules over the defaults. Anything unreadable, or a result that breaks a rule,
 * falls back to the defaults so booking always works.
 */
export function bookingSettingsFromStored(stored: unknown): BookingSettings {
  if (!isRecord(stored)) return DEFAULT_BOOKING_SETTINGS;
  const base = DEFAULT_BOOKING_SETTINGS;
  const merged = {
    ...base,
    ...stored,
    customLength: nested(base.customLength, stored, 'customLength'),
    maxPeople: nested(base.maxPeople, stored, 'maxPeople'),
    visibility: nested(base.visibility, stored, 'visibility'),
    reliability: nested(base.reliability, stored, 'reliability'),
  } as BookingSettings;
  return checkBookingSettings(merged).length === 0 ? pickBookingSettings(merged) : base;
}

/** Only the known keys, in a fixed order (what is stored and returned). */
export function pickBookingSettings(settings: BookingSettings): BookingSettings {
  return {
    requestExpiryDays: settings.requestExpiryDays,
    sessionLengths: [...settings.sessionLengths],
    customLength: {
      enabled: settings.customLength.enabled,
      min: settings.customLength.min,
      max: settings.customLength.max,
    },
    maxPeople: {
      private: settings.maxPeople.private,
      group: settings.maxPeople.group,
      open: settings.maxPeople.open,
    },
    visibility: {
      private: settings.visibility.private,
      group: settings.visibility.group,
      open: settings.visibility.open,
    },
    lateCancellationHours: settings.lateCancellationHours,
    joinOpensMinutes: settings.joinOpensMinutes,
    noShowAfterMinutes: settings.noShowAfterMinutes,
    practiseNowExpirySeconds: settings.practiseNowExpirySeconds,
    weeklyBookingLimit: settings.weeklyBookingLimit,
    reliability: {
      windowDays: settings.reliability.windowDays,
      flagAfterStrikes: settings.reliability.flagAfterStrikes,
      restrictionDays: settings.reliability.restrictionDays,
    },
  };
}

/** The rules the webapp needs. */
export function publicBookingSettings(settings: BookingSettings): PublicBookingSettings {
  const picked = pickBookingSettings(settings);
  return {
    requestExpiryDays: picked.requestExpiryDays,
    sessionLengths: picked.sessionLengths,
    customLength: picked.customLength,
    maxPeople: picked.maxPeople,
    visibility: picked.visibility,
    lateCancellationHours: picked.lateCancellationHours,
    joinOpensMinutes: picked.joinOpensMinutes,
    noShowAfterMinutes: picked.noShowAfterMinutes,
    practiseNowExpirySeconds: picked.practiseNowExpirySeconds,
  };
}

/** The top-level keys whose values differ, for the audit log. */
export function changedBookingKeys(before: BookingSettings, after: BookingSettings): string[] {
  return (Object.keys(after) as (keyof BookingSettings)[]).filter(
    (key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]),
  );
}

/** Whether a session length is allowed: one of the presets, or custom within its range. */
export function lengthAllowed(settings: BookingSettings, minutes: number): boolean {
  if (!Number.isInteger(minutes)) return false;
  if (settings.sessionLengths.includes(minutes)) return true;
  const custom = settings.customLength;
  return custom.enabled && minutes >= custom.min && minutes <= custom.max;
}
