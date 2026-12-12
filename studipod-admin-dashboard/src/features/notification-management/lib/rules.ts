import type {
  BillingRule,
  FirstBefore,
  InactivityRule,
  SecondBefore,
  SessionRule,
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
