import type { BadgeTone } from '@/components/ui/badge';
import { isApiError } from '@/services/http/api-error';

import {
  BOOKINGS_ERROR_CODES,
  type AdminSession,
  type BookingSettings,
  type CancelReason,
  type DisputeStatus,
  type FeedbackTag,
  type SessionKind,
  type SessionStatus,
  type SessionTab,
  type TimelineEntry,
  type Visibility,
} from '../api/contract';

const numberFormat = new Intl.NumberFormat('en-GB');
export const formatCount = (value: number) => numberFormat.format(value);
export const formatPercent = (ratio: number) => `${Math.round(ratio * 100)}%`;

/** "1 strike", "3 strikes". */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const shortDayFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});
const timeFormat = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/** "11 Dec 2026" (UTC). */
export const formatDay = (value: string) => shortDayFormat.format(new Date(value));

/** "11 Dec 2026, 14:05" (UTC). */
export const formatDateTime = (value: string) =>
  `${shortDayFormat.format(new Date(value))}, ${timeFormat.format(new Date(value))}`;

/** "Thu 26 Nov 2026" and "19:00 to 20:00" (UTC), for a session's slot. */
export function formatSlot(startsAt: string, endsAt: string): { day: string; time: string } {
  return {
    day: dayFormat.format(new Date(startsAt)),
    time: `${timeFormat.format(new Date(startsAt))} to ${timeFormat.format(new Date(endsAt))}`,
  };
}

/** "45 min", "1 hour", "1 hour 30 min". */
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  const hourText = hours === 1 ? '1 hour' : `${hours} hours`;
  return rest === 0 ? hourText : `${hourText} ${rest} min`;
}

/** "2 hours 5 min" of practice, or "None yet". */
export function formatPractised(minutes: number): string {
  return minutes === 0 ? 'None yet' : formatMinutes(minutes);
}

export const TAB_LABELS: Record<SessionTab, { label: string; short: string }> = {
  upcoming: { label: 'Upcoming', short: 'Upcoming' },
  requests: { label: 'Requests', short: 'Requests' },
  inProgress: { label: 'In progress', short: 'Live' },
  history: { label: 'History', short: 'History' },
};

export const STATUS_LABELS: Record<SessionStatus, string> = {
  proposed: 'Waiting for an answer',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  declined: 'Declined',
  expired: 'Expired',
  noShow: 'No-show',
};

const STATUS_TONES: Record<SessionStatus, BadgeTone> = {
  proposed: 'info',
  confirmed: 'success',
  completed: 'success',
  cancelled: 'neutral',
  declined: 'neutral',
  expired: 'neutral',
  noShow: 'danger',
};

/** The badge for a session: live sessions and pending new times read differently. */
export function sessionBadge(session: Pick<AdminSession, 'status' | 'phase' | 'pendingTime'>): {
  label: string;
  tone: BadgeTone;
} {
  if (session.status === 'confirmed' && session.phase === 'inProgress') {
    return { label: 'In progress', tone: 'brand' };
  }
  if (session.status === 'confirmed' && session.pendingTime) {
    return { label: 'New time proposed', tone: 'warning' };
  }
  return { label: STATUS_LABELS[session.status], tone: STATUS_TONES[session.status] };
}

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  private: 'Private',
  group: 'My group',
  open: 'Open',
};

export const VISIBILITY_DETAILS: Record<Visibility, string> = {
  private: 'Only the people invited.',
  group: 'Members of their study group can ask to join.',
  open: 'Any candidate can ask to join.',
};

export const KIND_LABELS: Record<SessionKind, string> = {
  booked: 'Booked',
  instant: 'Practise now',
};

export const CANCEL_REASON_LABELS: Record<CancelReason, string> = {
  cameUp: 'Something came up',
  unwell: 'Feeling unwell',
  work: 'Clashes with work',
  other: 'Other',
  admin: 'Cancelled by StudiPod',
};

export const DISPUTE_LABELS: Record<DisputeStatus, { label: string; tone: BadgeTone }> = {
  open: { label: 'Open', tone: 'warning' },
  upheld: { label: 'No-show kept', tone: 'neutral' },
  reversed: { label: 'No-show reversed', tone: 'success' },
};

/** Who did it, for the timeline: a candidate, an administrator, or StudiPod itself. */
function actorName(entry: TimelineEntry): string {
  if (entry.actor.type === 'system') return 'StudiPod';
  return (
    entry.actor.fullName ?? (entry.actor.type === 'admin' ? 'An administrator' : 'A candidate')
  );
}

/** One line of the session timeline, in plain words. */
export function timelineText(entry: TimelineEntry): string {
  const who = actorName(entry);
  switch (entry.kind) {
    case 'proposed':
      return `${who} proposed the session`;
    case 'confirmed':
      return `${who} accepted`;
    case 'newTimeProposed':
      return `${who} suggested a new time`;
    case 'newTimeAccepted':
      return `${who} accepted the new time`;
    case 'declined':
      return `${who} declined`;
    case 'withdrawn':
      return `${who} withdrew the request`;
    case 'cancelled':
      return `${who} cancelled the session`;
    case 'expired':
      return 'The request expired without an answer';
    case 'completed':
      return 'The session ended';
    case 'noShow':
      return `${who} marked a no-show`;
    case 'noShowReversed':
      return `${who} reversed the no-show`;
    case 'lateCancellationCleared':
      return `${who} cleared the late cancellation`;
    case 'disputed':
      return `${who} disputed the no-show`;
    case 'disputeResolved':
      return `${who} resolved the dispute`;
  }
}

/** Limits the backend applies; the settings form checks the same ones. */
export const SETTINGS_LIMITS = {
  requestExpiryDays: { min: 1, max: 30 },
  sessionLength: { min: 5, max: 180 },
  sessionLengthCount: { min: 1, max: 6 },
  customLength: { min: 5, max: 240 },
  maxPeople: { min: 2, max: 100 },
  lateCancellationHours: { min: 0, max: 48 },
  joinOpensMinutes: { min: 0, max: 60 },
  noShowAfterMinutes: { min: 1, max: 60 },
  practiseNowExpirySeconds: { min: 30, max: 600 },
  weeklyBookingLimit: { min: 1, max: 100 },
  windowDays: { min: 7, max: 90 },
  flagAfterStrikes: { min: 1, max: 20 },
  restrictionDays: { min: 1, max: 90 },
} as const;
export type LimitKey = keyof typeof SETTINGS_LIMITS;

const inRange = (value: number, key: LimitKey) =>
  Number.isInteger(value) && value >= SETTINGS_LIMITS[key].min && value <= SETTINGS_LIMITS[key].max;

const rangeMessage = (key: LimitKey) =>
  `Enter a whole number from ${SETTINGS_LIMITS[key].min} to ${SETTINGS_LIMITS[key].max}.`;

/** Every problem with a draft, keyed by field path ("maxPeople.group"). Empty when valid. */
export function settingsErrors(settings: BookingSettings): Record<string, string> {
  const errors: Record<string, string> = {};
  const check = (field: string, value: number, key: LimitKey) => {
    if (!inRange(value, key)) errors[field] = rangeMessage(key);
  };

  check('requestExpiryDays', settings.requestExpiryDays, 'requestExpiryDays');
  check('lateCancellationHours', settings.lateCancellationHours, 'lateCancellationHours');
  check('joinOpensMinutes', settings.joinOpensMinutes, 'joinOpensMinutes');
  check('noShowAfterMinutes', settings.noShowAfterMinutes, 'noShowAfterMinutes');
  check('practiseNowExpirySeconds', settings.practiseNowExpirySeconds, 'practiseNowExpirySeconds');
  check('weeklyBookingLimit', settings.weeklyBookingLimit, 'weeklyBookingLimit');
  check('maxPeople.private', settings.maxPeople.private, 'maxPeople');
  check('maxPeople.group', settings.maxPeople.group, 'maxPeople');
  check('maxPeople.open', settings.maxPeople.open, 'maxPeople');
  check('reliability.windowDays', settings.reliability.windowDays, 'windowDays');
  check('reliability.flagAfterStrikes', settings.reliability.flagAfterStrikes, 'flagAfterStrikes');
  check('reliability.restrictionDays', settings.reliability.restrictionDays, 'restrictionDays');

  const lengths = settings.sessionLengths;
  const { min: fewest, max: most } = SETTINGS_LIMITS.sessionLengthCount;
  if (lengths.length < fewest || lengths.length > most) {
    errors.sessionLengths = `Offer from ${fewest} to ${most} lengths.`;
  } else if (lengths.some((length) => !inRange(length, 'sessionLength'))) {
    errors.sessionLengths = `Each length must be from ${SETTINGS_LIMITS.sessionLength.min} to ${SETTINGS_LIMITS.sessionLength.max} minutes.`;
  } else if (new Set(lengths).size !== lengths.length) {
    errors.sessionLengths = 'Each length can only be offered once.';
  }

  const custom = settings.customLength;
  if (!inRange(custom.min, 'customLength'))
    errors['customLength.min'] = rangeMessage('customLength');
  if (!inRange(custom.max, 'customLength'))
    errors['customLength.max'] = rangeMessage('customLength');
  else if (inRange(custom.min, 'customLength') && custom.min >= custom.max) {
    errors['customLength.max'] = 'The longest must be more than the shortest.';
  }

  if (!settings.visibility.private) {
    errors['visibility.private'] = 'Private sessions must stay on.';
  }
  return errors;
}

const ISSUE_MESSAGES: Record<string, string> = {
  range: 'This value is out of range.',
  unique: 'Each length can only be offered once.',
  order: 'The longest must be more than the shortest.',
  required: 'Private sessions must stay on.',
  invalid: 'Check this value.',
};

/** Where a server problem shows: every length problem shows above the lengths. */
function fieldKey(field: string): string {
  const path = field.replace(/^settings\./, '');
  return path.startsWith('sessionLengths') ? 'sessionLengths' : path;
}

/** Field problems from a VALIDATION_FAILED save, keyed like `settingsErrors`. */
export function serverErrors(error: unknown): Record<string, string> {
  if (!isApiError(error) || error.code !== BOOKINGS_ERROR_CODES.validation) return {};
  const errors: Record<string, string> = {};
  for (const { field, issue } of error.fieldErrors) {
    errors[fieldKey(field)] ??= ISSUE_MESSAGES[issue] ?? 'Check this value.';
  }
  return errors;
}

/** Lengths in order with no repeats, as they are saved. */
export function normaliseSettings(settings: BookingSettings): BookingSettings {
  return {
    ...settings,
    sessionLengths: [...new Set(settings.sessionLengths)].sort((a, b) => a - b),
  };
}

export const sameSettings = (a: BookingSettings, b: BookingSettings) =>
  JSON.stringify(normaliseSettings(a)) === JSON.stringify(normaliseSettings(b));

/** A reference to quote to support, when the server sent one. */
export function referenceOf(error: unknown): string | null {
  return isApiError(error) ? (error.requestId ?? null) : null;
}

export const FEEDBACK_TAG_LABELS: Record<FeedbackTag, string> = {
  wellPrepared: 'Well prepared',
  clearExplanations: 'Clear explanations',
  goodQuestions: 'Good questions',
  encouraging: 'Encouraging',
  focused: 'Focused',
  onTime: 'On time',
  startedLate: 'Started late',
  offTopic: 'Went off topic',
  unprepared: 'Unprepared',
  connectionProblems: 'Connection problems',
};

/** "4 of 5", for screen readers and the rating's text. */
export const ratingLabel = (rating: number) => `${rating} of 5`;

/** "Average rating 4.3 from 12 ratings", or "No ratings yet". */
export function averageRatingLine(average: number | null, count: number): string {
  if (average === null || count === 0) return 'No ratings yet';
  return `Average rating ${average.toFixed(1)} from ${plural(count, 'rating')}`;
}
