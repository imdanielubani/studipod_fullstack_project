import { formatClockMinutes } from '@/lib/clock';

import type {
  BillingRule,
  DigestsRule,
  FirstBefore,
  InactivityRule,
  SecondBefore,
  SessionRule,
  SetupRule,
} from '../api/contract';

/** Minutes before a session for each reminder choice. */
export const MINUTES_BEFORE: Record<FirstBefore | SecondBefore, number> = {
  '48h': 2880,
  '24h': 1440,
  '12h': 720,
  '6h': 360,
  '2h': 120,
  '1h': 60,
  '30m': 30,
};

export const BEFORE_LABELS: Record<FirstBefore | SecondBefore, string> = {
  '48h': '48 hours before',
  '24h': '24 hours before',
  '12h': '12 hours before',
  '6h': '6 hours before',
  '2h': '2 hours before',
  '1h': '1 hour before',
  '30m': '30 minutes before',
};

export const NO_SECOND = 'none';
export const NO_SECOND_LABEL = 'No second reminder';

export const COME_BACK_DAYS = [7, 14, 21, 30] as const;

/** The second reminder must come after the first (closer to the session). */
export function reminderOrderProblem(rule: SessionRule): string | null {
  if (!rule.secondBefore) return null;
  return MINUTES_BEFORE[rule.secondBefore] >= MINUTES_BEFORE[rule.firstBefore]
    ? 'Must be later than the first reminder.'
    : null;
}

export type RuleChange = { label: string; from: string; to: string };

const onOff = (value: boolean) => (value ? 'On' : 'Off');
const secondLabel = (value: SecondBefore | null) =>
  value ? BEFORE_LABELS[value] : NO_SECOND_LABEL;

/** What changed in the session rule, for the review popup and the changes bar. */
export function sessionChanges(saved: SessionRule, draft: SessionRule): RuleChange[] {
  const changes: RuleChange[] = [];
  if (saved.firstBefore !== draft.firstBefore) {
    changes.push({
      label: 'First reminder',
      from: BEFORE_LABELS[saved.firstBefore],
      to: BEFORE_LABELS[draft.firstBefore],
    });
  }
  if (saved.secondBefore !== draft.secondBefore) {
    changes.push({
      label: 'Second reminder',
      from: secondLabel(saved.secondBefore),
      to: secondLabel(draft.secondBefore),
    });
  }
  const switches: Array<[keyof SessionRule, string]> = [
    ['roomOpen', 'Room is open'],
    ['missedSession', 'Missed session'],
    ['rateSession', 'Ask for feedback'],
    ['ignoreQuietHours', 'Ignore quiet hours'],
  ];
  for (const [key, label] of switches) {
    if (saved[key] !== draft[key]) {
      changes.push({ label, from: onOff(Boolean(saved[key])), to: onOff(Boolean(draft[key])) });
    }
  }
  return changes;
}

/** What changed in the inactivity rule. */
export function inactivityChanges(saved: InactivityRule, draft: InactivityRule): RuleChange[] {
  const changes: RuleChange[] = [];
  if (saved.comeBack !== draft.comeBack) {
    changes.push({
      label: 'Come back reminders',
      from: onOff(saved.comeBack),
      to: onOff(draft.comeBack),
    });
  }
  if (saved.comeBackAfterDays !== draft.comeBackAfterDays) {
    changes.push({
      label: 'First reminder',
      from: `After ${saved.comeBackAfterDays} days`,
      to: `After ${draft.comeBackAfterDays} days`,
    });
  }
  if (saved.examDays !== draft.examDays) {
    changes.push({
      label: 'Exam day reminders',
      from: onOff(saved.examDays),
      to: onOff(draft.examDays),
    });
  }
  return changes;
}

/** "1 unsaved change", "2 unsaved changes". */
export const unsavedLine = (count: number, word = 'unsaved') =>
  `${count} ${word} change${count === 1 ? '' : 's'}`;

const DAY_LABEL = /^(\d+)d$/;

/** A stored billing timing ("3d") as "3 days before"; anything else as written. */
export function billingTiming(rule: BillingRule, key: string, fallback: string): string {
  const value = rule[key];
  if (typeof value !== 'string') return fallback;
  const days = DAY_LABEL.exec(value)?.[1];
  if (!days) return value;
  return `${days} day${days === '1' ? '' : 's'} before`;
}

/** A stored billing switch, or the designed default. */
export function billingSwitch(rule: BillingRule, key: string, fallback: boolean): boolean {
  const value = rule[key];
  return typeof value === 'boolean' ? value : fallback;
}

// Getting started and Updates (the scheduled reminders and digests).

/** Choices for the getting started timings, all inside the backend's ranges. */
export const FINISH_SETUP_HOURS = [12, 24, 48, 72] as const;
export const FINISH_SETUP_DAYS = [2, 3, 5, 7, 14] as const;
export const AVAILABILITY_FIRST_DAYS = [1, 2, 3, 5, 7] as const;
export const AVAILABILITY_SECOND_DAYS = [3, 5, 7, 10, 14, 30] as const;
export const SEND_AT_HOURS = [7, 8, 9, 10, 11, 12] as const;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
export const hoursAfterLabel = (hours: number) => `${plural(hours, 'hour')} after sign-up`;
export const daysAfterSignUpLabel = (days: number) => `${plural(days, 'day')} after sign-up`;
export const daysAfterFinishingLabel = (days: number) => `${plural(days, 'day')} after finishing`;
/** "7:00 AM" for the hour 7. */
export const hourLabel = (hour: number) => formatClockMinutes(hour * 60);

export type SetupProblems = Partial<
  Record<'finishSetupSecondDays' | 'availabilitySecondDays', string>
>;

/** Each second reminder must come after its first one (as the backend checks). */
export function setupProblems(rule: SetupRule): SetupProblems {
  const problems: SetupProblems = {};
  if (rule.finishSetupSecondDays * 24 <= rule.finishSetupFirstHours) {
    problems.finishSetupSecondDays = 'Must be later than the first reminder.';
  }
  if (rule.availabilitySecondDays <= rule.availabilityFirstDays) {
    problems.availabilitySecondDays = 'Must be later than the first reminder.';
  }
  return problems;
}

/** What changed in the getting started rule. */
export function setupChanges(saved: SetupRule, draft: SetupRule): RuleChange[] {
  const rows: Array<[keyof SetupRule, string, (value: never) => string]> = [
    ['finishSetup', 'Finish setting up reminders', onOff],
    ['finishSetupFirstHours', 'First finish setting up reminder', hoursAfterLabel],
    ['finishSetupSecondDays', 'Second finish setting up reminder', daysAfterSignUpLabel],
    ['examCountdown', 'Exam countdown', onOff],
    ['availabilityNudge', 'Study days reminders', onOff],
    ['availabilityFirstDays', 'First study days reminder', daysAfterFinishingLabel],
    ['availabilitySecondDays', 'Second study days reminder', daysAfterFinishingLabel],
    ['sendAtHour', 'Sent from', hourLabel],
  ];
  return changedRows(saved, draft, rows);
}

/** What changed in the updates rule. */
export function digestsChanges(saved: DigestsRule, draft: DigestsRule): RuleChange[] {
  const rows: Array<[keyof DigestsRule, string, (value: never) => string]> = [
    ['newPeople', 'New people on your exam', onOff],
    ['newPeopleEmail', 'New people by email', onOff],
    ['newExams', 'New in the Exam directory', onOff],
    ['newExamsPush', 'New exams by push', onOff],
    ['weeklySummary', 'Weekly summary', onOff],
    ['weeklySummaryPush', 'Weekly summary by push', onOff],
  ];
  return changedRows(saved, draft, rows);
}

function changedRows<T extends Record<string, unknown>>(
  saved: T,
  draft: T,
  rows: Array<[keyof T, string, (value: never) => string]>,
): RuleChange[] {
  return rows
    .filter(([key]) => saved[key] !== draft[key])
    .map(([key, label, format]) => ({
      label,
      from: format(saved[key] as never),
      to: format(draft[key] as never),
    }));
}
