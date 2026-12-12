import { isApiError } from '@/services/http/api-error';

import {
  FACTOR_KEYS,
  MATCHING_ERROR_CODES,
  MATCHING_LIMITS,
  type FactorKey,
  type LimitedField,
  type MatchingSettings,
  type Rating,
  type RequestStatus,
  type SortOption,
  type TimezoneRange,
  type Visibility,
  type Weekday,
} from '../api/contract';

export const FACTOR_LABELS: Record<FactorKey, { label: string; description: string }> = {
  exam: {
    label: 'Exam and format',
    description: 'Same exam, and more when they sit it in the same month.',
  },
  availability: {
    label: 'Availability',
    description: 'Exam days and times of day they both picked in onboarding.',
  },
  subjects: { label: 'Subjects', description: 'Subjects they are both studying.' },
  weakAreas: {
    label: 'Weak areas',
    description: 'The other person is strong where this candidate is weak.',
  },
  profession: {
    label: 'Profession',
    description: 'Same profession, or the same profession group.',
  },
  timezone: { label: 'Timezone', description: 'How many hours apart their local times are.' },
};

export const RATING_LABELS: Record<Rating, string> = {
  excellent: 'Excellent match',
  veryGood: 'Very good match',
  good: 'Good match',
  fair: 'Fair match',
};

export const RATING_TONES: Record<Rating, 'success' | 'brand' | 'info' | 'neutral'> = {
  excellent: 'success',
  veryGood: 'brand',
  good: 'info',
  fair: 'neutral',
};

export const SORT_LABELS: Record<SortOption, string> = {
  best: 'Best match',
  online: 'Online now',
  sessions: 'Most sessions completed',
  newest: 'Newest members',
};

export const TIMEZONE_LABELS: Record<TimezoneRange, (hours: number) => string> = {
  any: () => 'Any',
  near: (hours) => `± ${hours} ${hours === 1 ? 'hour' : 'hours'}`,
  same: () => 'Same',
};

export const WEEKDAY_LABELS: Record<Weekday, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export const STATUS_LABELS: Record<RequestStatus, string> = {
  pending: 'Pending',
  accepted: 'Accepted',
  declined: 'Declined',
  withdrawn: 'Withdrawn',
  expired: 'Expired',
};

export const STATUS_TONES: Record<RequestStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  pending: 'warning',
  accepted: 'success',
  declined: 'danger',
  withdrawn: 'neutral',
  expired: 'neutral',
};

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  'same-exam': 'People preparing for the same exam',
  everyone: 'Everyone on StudiPod',
  'invite-only': 'Invite only (hidden from Discover)',
};

/** Rules the backend always applies. Shown for reference; they can't be changed. */
export const FIXED_RULES: ReadonlyArray<{ title: string; detail: string }> = [
  {
    title: 'Same exam only',
    detail: 'Discover lists people preparing for the exam the candidate chose.',
  },
  {
    title: 'Visibility is respected',
    detail: 'People who chose invite only never appear; they can still send requests.',
  },
  {
    title: 'Blocks hide both people',
    detail: 'When either person blocked the other, neither sees the other anywhere.',
  },
  {
    title: 'Only active accounts',
    detail: 'Suspended, blocked and deactivated accounts never appear.',
  },
  {
    title: 'Verified and set up',
    detail: 'Email confirmed and onboarding finished before anyone appears or can connect.',
  },
  {
    title: 'Partners leave Discover',
    detail: 'People who are already partners are shown in My partners instead.',
  },
];

export const weightTotal = (weights: MatchingSettings['weights']) =>
  FACTOR_KEYS.reduce((sum, key) => sum + weights[key], 0);

const LIMIT_UNITS: Record<LimitedField, string> = {
  weight: '%',
  rating: '%',
  minimumScore: '%',
  nearTimezoneHours: ' hours',
  pageSize: ' cards',
  onlineWindowMinutes: ' minutes',
  requestExpiryDays: ' days',
  noteMaxLength: ' characters',
  weeklyRequestLimit: ' requests',
  reaskCooldownDays: ' days',
};

export function rangeMessage(field: LimitedField): string {
  const { min, max } = MATCHING_LIMITS[field];
  return `Use a whole number from ${min} to ${max}${LIMIT_UNITS[field]}.`;
}

const inRange = (value: number, field: LimitedField) => {
  const { min, max } = MATCHING_LIMITS[field];
  return Number.isInteger(value) && value >= min && value <= max;
};

const SIMPLE_FIELDS = [
  'nearTimezoneHours',
  'pageSize',
  'onlineWindowMinutes',
  'requestExpiryDays',
  'noteMaxLength',
  'weeklyRequestLimit',
  'reaskCooldownDays',
] as const satisfies ReadonlyArray<LimitedField & keyof MatchingSettings>;

/** Problems with a draft, keyed by field ("weights", "ratings.good", "pageSize"…). */
export function settingsErrors(settings: MatchingSettings): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const key of FACTOR_KEYS) {
    if (!inRange(settings.weights[key], 'weight'))
      errors[`weights.${key}`] = rangeMessage('weight');
  }
  const total = weightTotal(settings.weights);
  if (total !== 100) errors.weights = `The weights add up to ${total}%. Make them add up to 100%.`;

  const { excellent, veryGood, good } = settings.ratings;
  for (const [key, value] of Object.entries(settings.ratings)) {
    if (!inRange(value, 'rating')) errors[`ratings.${key}`] = rangeMessage('rating');
  }
  if (!(excellent > veryGood && veryGood > good)) {
    errors.ratings = 'Each rating needs a higher score than the one below it.';
  }
  if (!inRange(settings.minimumScore, 'minimumScore')) {
    errors.minimumScore = rangeMessage('minimumScore');
  } else if (settings.minimumScore >= good) {
    errors.minimumScore = `Keep the minimum below the Good match score (${good}%).`;
  }
  for (const field of SIMPLE_FIELDS) {
    if (!inRange(settings[field], field)) errors[field] = rangeMessage(field);
  }
  if (!settings.sortOptions.includes('best')) {
    errors.sortOptions = 'Best match must stay on.';
  }
  return errors;
}

const ISSUE_MESSAGES: Record<string, string> = {
  sum: 'The weights must add up to 100%.',
  order: 'Each rating needs a higher score than the one below it.',
  below_good: 'Keep the minimum below the Good match score.',
  must_include_best: 'Best match must stay on.',
  unique: 'Each option can only be on once.',
  range: 'This value is out of range.',
  invalid: 'Choose from the options listed.',
};

/** Where a server problem shows: weights and ratings show theirs above the group. */
function fieldKey(field: string): string {
  if (field.startsWith('weights')) return field === 'weights' ? 'weights' : field;
  if (field.startsWith('ratings')) return field === 'ratings' ? 'ratings' : field;
  return field.split('.')[0] ?? field;
}

/** Field problems from a VALIDATION_FAILED save, keyed like `settingsErrors`. */
export function serverErrors(error: unknown): Record<string, string> {
  if (!isApiError(error) || error.code !== MATCHING_ERROR_CODES.validation) return {};
  const errors: Record<string, string> = {};
  for (const { field, issue } of error.fieldErrors) {
    errors[fieldKey(field)] ??= ISSUE_MESSAGES[issue] ?? 'Check this value.';
  }
  return errors;
}

export const sameSettings = (a: MatchingSettings, b: MatchingSettings) =>
  JSON.stringify(a) === JSON.stringify(b);

/** "11 Dec 2026" */
export function formatDay(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(value));
}

/** "11 Dec 2026, 14:05" */
export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export const formatCount = (value: number) => value.toLocaleString('en-GB');
export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`;

/** "5.5 hours", "45 minutes" or "Not enough replies yet". */
export function formatReplyTime(hours: number | null): string {
  if (hours === null) return 'Not enough replies yet';
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} minutes`;
  const rounded = Math.round(hours * 10) / 10;
  return `${rounded.toLocaleString('en-GB')} ${rounded === 1 ? 'hour' : 'hours'}`;
}

/** A request reference to quote, when the backend sent one. */
export const referenceOf = (error: unknown) => (isApiError(error) ? error.requestId : undefined);
