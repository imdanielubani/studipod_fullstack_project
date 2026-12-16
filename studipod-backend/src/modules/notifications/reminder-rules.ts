// Reminder rules (admin Notifications › Reminder rules): defaults, parsing and validation.
// Stored as JSON per key; anything missing or malformed falls back to the default.

export const FIRST_BEFORE_OPTIONS = ['48h', '24h', '12h', '6h'] as const;
export const SECOND_BEFORE_OPTIONS = ['2h', '1h', '30m'] as const;
export type FirstBefore = (typeof FIRST_BEFORE_OPTIONS)[number];
export type SecondBefore = (typeof SECOND_BEFORE_OPTIONS)[number];

export const REMINDER_RULE_KEYS = ['session', 'inactivity', 'billing', 'setup', 'digests'] as const;
export type ReminderRuleKey = (typeof REMINDER_RULE_KEYS)[number];

export interface SessionRule {
  readonly firstBefore: FirstBefore;
  readonly secondBefore: SecondBefore | null;
  /** The "room is open" notice, 10 minutes before (from Video). */
  readonly roomOpen: boolean;
  readonly missedSession: boolean;
  readonly ignoreQuietHours: boolean;
  /** "Rate your session", 15 minutes after a completed session. */
  readonly rateSession: boolean;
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

/** Getting started: finishing set-up, the exam countdown and the availability nudge. */
export interface SetupRule {
  readonly finishSetup: boolean;
  /** First "finish setting up" reminder, hours after sign-up. */
  readonly finishSetupFirstHours: number;
  /** Second (last) one, days after sign-up; later than the first. */
  readonly finishSetupSecondDays: number;
  readonly examCountdown: boolean;
  readonly availabilityNudge: boolean;
  /** Days after finishing onboarding. */
  readonly availabilityFirstDays: number;
  readonly availabilitySecondDays: number;
  /** Day-based notices go from this hour (local time) to 21:00. */
  readonly sendAtHour: number;
}

/** Updates: new people on your exam, new exams in the directory and the weekly summary. */
export interface DigestsRule {
  readonly newPeople: boolean;
  readonly newPeopleEmail: boolean;
  readonly newExams: boolean;
  readonly newExamsPush: boolean;
  readonly weeklySummary: boolean;
  readonly weeklySummaryPush: boolean;
}

export interface ReminderRules {
  readonly session: SessionRule;
  readonly inactivity: InactivityRule;
  readonly billing: BillingRule;
  readonly setup: SetupRule;
  readonly digests: DigestsRule;
}

export const REMINDER_RULE_DEFAULTS: ReminderRules = {
  session: {
    firstBefore: '24h',
    secondBefore: '1h',
    roomOpen: true,
    missedSession: true,
    ignoreQuietHours: true,
    rateSession: true,
  },
  inactivity: { comeBack: false, comeBackAfterDays: 14, examDays: false },
  billing: { renewalReminder: true, renewalBeforeDays: 3, paymentFailed: true },
  setup: {
    finishSetup: true,
    finishSetupFirstHours: 24,
    finishSetupSecondDays: 3,
    examCountdown: true,
    availabilityNudge: true,
    availabilityFirstDays: 2,
    availabilitySecondDays: 7,
    sendAtHour: 9,
  },
  digests: {
    newPeople: true,
    newPeopleEmail: false,
    newExams: true,
    newExamsPush: false,
    weeklySummary: true,
    weeklySummaryPush: false,
  },
};

export const FINISH_SETUP_HOURS = { min: 12, max: 72 } as const;
export const FINISH_SETUP_DAYS = { min: 2, max: 14 } as const;
export const AVAILABILITY_FIRST_DAYS = { min: 1, max: 14 } as const;
export const AVAILABILITY_SECOND_DAYS = { min: 2, max: 30 } as const;
export const SEND_AT_HOURS = { min: 7, max: 12 } as const;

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
  | {
      readonly field: 'secondBefore' | 'finishSetupSecondDays' | 'availabilitySecondDays';
      readonly problem: 'order';
    };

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
    setup: Object.keys(REMINDER_RULE_DEFAULTS.setup),
    digests: Object.keys(REMINDER_RULE_DEFAULTS.digests),
  };
  const unknown = Object.keys(settings).find((field) => !allowed[key].includes(field));
  if (unknown !== undefined) return { field: unknown, problem: 'invalid' };
  if (key === 'session') return checkSession(settings);
  if (key === 'inactivity') return checkInactivity(settings);
  if (key === 'setup') return checkSetup(settings);
  if (key === 'digests') return checkDigests(settings);
  return checkBilling(settings);
}

function checkSetup(s: Json): RuleProblem | null {
  for (const field of ['finishSetup', 'examCountdown', 'availabilityNudge']) {
    if (!isBool(s[field])) return { field, problem: 'invalid' };
  }
  const ranges: readonly [string, { min: number; max: number }][] = [
    ['finishSetupFirstHours', FINISH_SETUP_HOURS],
    ['finishSetupSecondDays', FINISH_SETUP_DAYS],
    ['availabilityFirstDays', AVAILABILITY_FIRST_DAYS],
    ['availabilitySecondDays', AVAILABILITY_SECOND_DAYS],
    ['sendAtHour', SEND_AT_HOURS],
  ];
  for (const [field, range] of ranges) {
    if (!isWholeIn(s[field], range)) return { field, problem: 'invalid' };
  }
  if ((s.finishSetupSecondDays as number) * 24 <= (s.finishSetupFirstHours as number)) {
    return { field: 'finishSetupSecondDays', problem: 'order' };
  }
  if ((s.availabilitySecondDays as number) <= (s.availabilityFirstDays as number)) {
    return { field: 'availabilitySecondDays', problem: 'order' };
  }
  return null;
}

function checkDigests(s: Json): RuleProblem | null {
  const field = Object.keys(REMINDER_RULE_DEFAULTS.digests).find((name) => !isBool(s[name]));
  return field === undefined ? null : { field, problem: 'invalid' };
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
  for (const field of ['roomOpen', 'missedSession', 'ignoreQuietHours', 'rateSession']) {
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
