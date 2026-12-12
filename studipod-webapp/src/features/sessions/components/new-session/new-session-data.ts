import {
  CUSTOM_LENGTH_MAX,
  CUSTOM_LENGTH_MIN,
  PEOPLE,
  PRACTISE_NOW_EXPIRY_MS,
  REQUEST_EXPIRY_DAYS,
  SESSION_LENGTHS,
  SHARED_FREE_TIMES,
  type Person,
  type TimeSlot,
  type UpcomingGroup,
  type UpcomingSession,
  type Visibility,
} from '../../lib/sample-sessions';

/**
 * Choices and helpers for New session. UI only: "today" is Thursday 26 November 2026 at
 * 16:50, Europe/London, as in the rest of the Sessions sample data.
 */

export type SessionType = 'scheduled' | 'now';

export const NEW_SESSION_STEPS = ['details', 'whoWhen', 'review'] as const;
export type NewSessionStep = (typeof NEW_SESSION_STEPS)[number];

export const EXAM = 'Final FRCA';
/** The candidate's study group for the exam ("My group"). */
export const EXAM_GROUP = 'Final FRCA, Sep 2027';
export const EXAM_OPTIONS = [EXAM] as const;

export const SUBJECTS = [
  'Pharmacology',
  'Physiology',
  'Physics & clinical measurement',
  'Clinical anaesthesia',
  'Exam practice',
] as const;

export const VISIBILITIES: readonly Visibility[] = ['private', 'group', 'open'];

/** Times the time picker offers: every half hour from 07:00 to 22:00. */
export const START_TIMES: readonly string[] = Array.from({ length: 31 }, (_, index) =>
  toClock(7 * 60 + index * 30),
);

const TODAY = { year: 2026, monthIndex: 10, day: 26 } as const;
const NOW_CLOCK = '16:50';
const DAYS_OFFERED = 28;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type CalendarDay = {
  /** "Tue 1 Dec": the form sessions keep. */
  label: string;
  /** "Tue 1 Dec 2026": the date field. */
  longLabel: string;
  weekday: string;
  dayOfMonth: number;
  /** Days after today (0 is today). */
  offset: number;
};

function calendarDay(offset: number): CalendarDay {
  const date = new Date(Date.UTC(TODAY.year, TODAY.monthIndex, TODAY.day + offset));
  const weekday = WEEKDAYS[date.getUTCDay()] ?? '';
  const month = MONTHS[date.getUTCMonth()] ?? '';
  const label = `${weekday} ${date.getUTCDate()} ${month}`;
  return {
    label,
    longLabel: `${label} ${date.getUTCFullYear()}`,
    weekday,
    dayOfMonth: date.getUTCDate(),
    offset,
  };
}

export const TODAY_DAY = calendarDay(0);

/** Dates for "Or choose another time": tomorrow and the four weeks after. */
export const CALENDAR_DAYS: readonly CalendarDay[] = Array.from({ length: DAYS_OFFERED }, (_, i) =>
  calendarDay(i + 1),
);

export function dayOf(label: string): CalendarDay | null {
  if (label === TODAY_DAY.label) return TODAY_DAY;
  return CALENDAR_DAYS.find((day) => day.label === label) ?? null;
}

function toMinutes(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(':').map(Number);
  return hours * 60 + minutes;
}

function toClock(totalMinutes: number): string {
  const wrapped = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = Math.floor(wrapped / 60);
  const minutes = wrapped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function addMinutes(clock: string, minutes: number): string {
  return toClock(toMinutes(clock) + minutes);
}

/** Whole minutes from 5 to 180, or null. */
export function parseCustomMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const minutes = Number(trimmed);
  return minutes >= CUSTOM_LENGTH_MIN && minutes <= CUSTOM_LENGTH_MAX ? minutes : null;
}

export function isPresetLength(minutes: number): boolean {
  return (SESSION_LENGTHS as readonly number[]).includes(minutes);
}

/** Partners shown for Practise now: connected and online. */
export function onlinePartners(): Person[] {
  return Object.values(PEOPLE).filter((person) => person.isOnline && person.isConnected);
}

export type NewSessionDraft = {
  type: SessionType;
  exam: string;
  subject: string | null;
  minutes: number;
  visibility: Visibility;
  /** Scheduled: everyone invited. */
  invitees: readonly string[];
  /** Practise now: the one online partner. */
  nowPartnerId: string | null;
  slotId: string | null;
  customDate: string | null;
  customStart: string | null;
  message: string;
  addToCalendar: boolean;
};

/** A day and start chosen before the form opens (from a free slot in Calendar). */
export type StartingTime = { date: string | null; start: string | null };

/** "Mon 14 Dec 2026" for a "YYYY-MM-DD" date, or null if it isn't one. */
function longLabelOf(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.getUTCDate() !== Number(match[3])) return null;
  const weekday = WEEKDAYS[date.getUTCDay()] ?? '';
  const month = MONTHS[date.getUTCMonth()] ?? '';
  return `${weekday} ${date.getUTCDate()} ${month} ${date.getUTCFullYear()}`;
}

/**
 * A "YYYY-MM-DD" date and "HH:MM" start from the address, kept only when the form offers
 * them: a day in "Or choose another time" and a half-hour start between 07:00 and 22:00.
 */
export function startingTimeOf(date: string | null, start: string | null): StartingTime {
  const longLabel = date ? longLabelOf(date) : null;
  const offered = CALENDAR_DAYS.find((day) => day.longLabel === longLabel);
  return {
    date: offered?.label ?? null,
    start: start && START_TIMES.includes(start) ? start : null,
  };
}

export function initialDraft(
  inviteeId: string | null,
  startingTime: StartingTime = { date: null, start: null },
): NewSessionDraft {
  const isChosen = Boolean(startingTime.date || startingTime.start);
  return {
    type: 'scheduled',
    exam: EXAM,
    subject: null,
    minutes: 60,
    visibility: 'private',
    invitees: inviteeId && PEOPLE[inviteeId] ? [inviteeId] : [],
    nowPartnerId: null,
    slotId: isChosen ? null : (SHARED_FREE_TIMES[0]?.id ?? null),
    customDate: startingTime.date,
    customStart: startingTime.start,
    message: '',
    addToCalendar: true,
  };
}

/** The people the invitation goes to. */
export function inviteesOf(draft: NewSessionDraft): Person[] {
  const ids = draft.type === 'now' ? [draft.nowPartnerId] : draft.invitees;
  return ids.flatMap((id) => (id && PEOPLE[id] ? [PEOPLE[id]] : []));
}

export type ChosenTime = { date: string; start: string; end: string };

/** The time chosen in Who & when: a shared free slot, or another date and start. */
export function chosenTime(draft: NewSessionDraft): ChosenTime | null {
  if (draft.type === 'now') {
    return { date: TODAY_DAY.label, start: NOW_CLOCK, end: addMinutes(NOW_CLOCK, draft.minutes) };
  }
  const slot: TimeSlot | undefined = SHARED_FREE_TIMES.find((entry) => entry.id === draft.slotId);
  if (slot) {
    return { date: slot.date, start: slot.start, end: addMinutes(slot.start, draft.minutes) };
  }
  if (draft.customDate && draft.customStart) {
    return {
      date: draft.customDate,
      start: draft.customStart,
      end: addMinutes(draft.customStart, draft.minutes),
    };
  }
  return null;
}

/** An upcoming session already at the chosen date and start, if any. */
export function findClash(
  upcoming: readonly UpcomingSession[],
  time: ChosenTime | null,
): UpcomingSession | null {
  if (!time) return null;
  return upcoming.find((entry) => entry.date === time.date && entry.start === time.start) ?? null;
}

function groupOf(offset: number): UpcomingGroup {
  if (offset === 0) return 'today';
  // Today is a Thursday: this week runs to Sunday, next week to the Sunday after.
  if (offset <= 3) return 'thisWeek';
  if (offset <= 10) return 'nextWeek';
  return 'later';
}

let sentCount = 0;

/** The Proposed sessions a sent invitation adds to Upcoming: one per invitee. */
export function buildProposedSessions(draft: NewSessionDraft): UpcomingSession[] {
  const time = chosenTime(draft);
  if (!time || !draft.subject) return [];
  const day = dayOf(time.date);
  const offset = day?.offset ?? DAYS_OFFERED;
  const isNow = draft.type === 'now';
  const expires = isNow
    ? `today at ${addMinutes(NOW_CLOCK, PRACTISE_NOW_EXPIRY_MS / 60_000)}`
    : calendarDay(REQUEST_EXPIRY_DAYS).label;
  sentCount += 1;
  return inviteesOf(draft).map((person) => ({
    id: `new-${sentCount}-${person.id}`,
    title: draft.subject ?? '',
    subject: draft.subject ?? '',
    exam: draft.exam,
    partnerId: person.id,
    status: 'proposed',
    group: groupOf(offset),
    weekday: day?.weekday ?? time.date.split(' ')[0] ?? '',
    dayOfMonth: day?.dayOfMonth ?? 0,
    date: time.date,
    start: time.start,
    end: time.end,
    minutes: draft.minutes,
    isToday: offset === 0,
    visibility: draft.visibility,
    expires,
    joinOpensAt: addMinutes(time.start, -10),
    timeline: [
      { kind: 'proposed', by: 'you', at: 'Just now' },
      { kind: 'partnerAnswers' },
      {
        kind: 'inProgress',
        startsAt: offset === 0 ? `today at ${time.start}` : `${time.date} at ${time.start}`,
      },
      { kind: 'completed' },
    ],
  }));
}
