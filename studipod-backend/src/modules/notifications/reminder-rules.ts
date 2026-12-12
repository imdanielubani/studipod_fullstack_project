// Reminder rules (admin Notifications › Reminder rules): defaults, parsing and validation.
// Stored as JSON per key; anything missing or malformed falls back to the default.

export const FIRST_BEFORE_OPTIONS = ['48h', '24h', '12h', '6h'] as const;
export const SECOND_BEFORE_OPTIONS = ['2h', '1h', '30m'] as const;
export type FirstBefore = (typeof FIRST_BEFORE_OPTIONS)[number];
export type SecondBefore = (typeof SECOND_BEFORE_OPTIONS)[number];

export const REMINDER_RULE_KEYS = ['session', 'inactivity', 'billing'] as const;
export type ReminderRuleKey = (typeof REMINDER_RULE_KEYS)[number];

export interface SessionRule {
  readonly firstBefore: FirstBefore;
  readonly secondBefore: SecondBefore | null;
  /** The "room is open" notice, 10 minutes before (from Video). */
  readonly roomOpen: boolean;
  readonly missedSession: boolean;
  readonly ignoreQuietHours: boolean;
}

export interface InactivityRule {
  readonly comeBack: boolean;
  readonly comeBackAfterDays: number;
  readonly examDays: boolean;
}

/** Stored with its defaults so the screen can show it; billing doesn't exist yet. */
export interface BillingRule {
  readonly renewalReminder: boolean;
  readonly renewalBeforeDays: number;
  readonly paymentFailed: boolean;
}

export interface ReminderRules {
  readonly session: SessionRule;
  readonly inactivity: InactivityRule;
  readonly billing: BillingRule;
}

export const REMINDER_RULE_DEFAULTS: ReminderRules = {
  session: {
    firstBefore: '24h',
    secondBefore: '1h',
    roomOpen: true,
    missedSession: true,
    ignoreQuietHours: true,
  },
  inactivity: { comeBack: false, comeBackAfterDays: 14, examDays: false },
  billing: { renewalReminder: true, renewalBeforeDays: 3, paymentFailed: true },
};

export const COME_BACK_DAYS = { min: 3, max: 90 } as const;
export const BILLING_DAYS = { min: 1, max: 30 } as const;

const MS = { m: 60_000, h: 3_600_000 } as const;

/** "24h" or "30m" in milliseconds. */
export function offsetMs(value: string): number {
  const match = /^(\d+)(m|h)$/.exec(value);
  if (!match) throw new Error(`Invalid reminder offset "${value}"`);
  return Number(match[1]) * MS[match[2] as 'm' | 'h'];
}

export type RuleProblem =
  | { readonly field: string; readonly problem: 'invalid' }
  | { readonly field: 'secondBefore'; readonly problem: 'order' };

type Json = Readonly<Record<string, unknown>>;

const isBool = (value: unknown): value is boolean => typeof value === 'boolean';
const isWholeIn = (value: unknown, range: { min: number; max: number }): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= range.min && value <= range.max;

/** Checks a full set of settings for one rule; returns the first problem or null. */
export function checkRule(key: ReminderRuleKey, input: object): RuleProblem | null {
  const settings = input as Json;
  const allowed: Record<ReminderRuleKey, readonly string[]> = {
    session: Object.keys(REMINDER_RULE_DEFAULTS.session),
    inactivity: Object.keys(REMINDER_RULE_DEFAULTS.inactivity),
    billing: Object.keys(REMINDER_RULE_DEFAULTS.billing),
  };
  const unknown = Object.keys(settings).find((field) => !allowed[key].includes(field));
  if (unknown !== undefined) return { field: unknown, problem: 'invalid' };
  if (key === 'session') return checkSession(settings);
  if (key === 'inactivity') return checkInactivity(settings);
  return checkBilling(settings);
}

function checkSession(s: Json): RuleProblem | null {
  if (!(FIRST_BEFORE_OPTIONS as readonly unknown[]).includes(s.firstBefore)) {
    return { field: 'firstBefore', problem: 'invalid' };
  }
  if (
    s.secondBefore !== null &&
    !(SECOND_BEFORE_OPTIONS as readonly unknown[]).includes(s.secondBefore)
  ) {
    return { field: 'secondBefore', problem: 'invalid' };
  }
  for (const field of ['roomOpen', 'missedSession', 'ignoreQuietHours']) {
    if (!isBool(s[field])) return { field, problem: 'invalid' };
  }
  if (
    typeof s.secondBefore === 'string' &&
    offsetMs(s.secondBefore) >= offsetMs(s.firstBefore as string)
  ) {
    return { field: 'secondBefore', problem: 'order' };
  }
  return null;
}

function checkInactivity(s: Json): RuleProblem | null {
  if (!isBool(s.comeBack)) return { field: 'comeBack', problem: 'invalid' };
  if (!isWholeIn(s.comeBackAfterDays, COME_BACK_DAYS)) {
    return { field: 'comeBackAfterDays', problem: 'invalid' };
  }
  if (!isBool(s.examDays)) return { field: 'examDays', problem: 'invalid' };
  return null;
}

function checkBilling(s: Json): RuleProblem | null {
  if (!isBool(s.renewalReminder)) return { field: 'renewalReminder', problem: 'invalid' };
  if (!isWholeIn(s.renewalBeforeDays, BILLING_DAYS)) {
    return { field: 'renewalBeforeDays', problem: 'invalid' };
  }
  if (!isBool(s.paymentFailed)) return { field: 'paymentFailed', problem: 'invalid' };
  return null;
}

/** Saved settings over the defaults; a saved value that no longer checks out is ignored. */
export function resolveRule<K extends ReminderRuleKey>(key: K, saved: unknown): ReminderRules[K] {
  const defaults = REMINDER_RULE_DEFAULTS[key];
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return defaults;
  const merged = { ...defaults, ...(saved as Json) } as Json;
  const filtered = Object.fromEntries(
    Object.keys(defaults).map((field) => [field, merged[field]]),
  ) as Json;
  return checkRule(key, filtered) === null ? (filtered as unknown as ReminderRules[K]) : defaults;
}

export interface ReminderTimes {
  readonly first: Date;
  readonly second: Date | null;
  readonly roomOpen: Date | null;
}

/** When each reminder of a session goes out under the rule. */
export function reminderTimes(
  startsAt: Date,
  rule: SessionRule,
  roomOpenBeforeMs: number,
): ReminderTimes {
  const at = (ms: number) => new Date(startsAt.getTime() - ms);
  return {
    first: at(offsetMs(rule.firstBefore)),
    second: rule.secondBefore ? at(offsetMs(rule.secondBefore)) : null,
    roomOpen: rule.roomOpen ? at(roomOpenBeforeMs) : null,
  };
}
