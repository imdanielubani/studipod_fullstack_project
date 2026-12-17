import { nowMinutes, today } from '@/features/calendar/lib/calendar-clock';
import {
  addDays,
  dayOfMonth,
  isIsoDate,
  shortDate,
  shortDateWithYear,
  shortWeekday,
} from '@/features/calendar/lib/calendar-dates';
import { formatClock } from '@/lib/utilities/clock';

import type { BookingRules, NewSessionInput } from '../../api/contract';
import {
  hasPerson,
  PEOPLE,
  personOf,
  type Person,
  type TimeSlot,
  type UpcomingGroup,
  type UpcomingSession,
  type Visibility,
} from '../../lib/sample-sessions';
import { groupFor } from '../../lib/session-dates';
import { useSessionsStore } from '../../lib/sessions-store';

/**
 * Choices and helpers for New session. "today" and "now" are the device's date and time (see
 * calendar-clock), as in Calendar and the rest of Sessions; the lengths, limits and expiry
 * follow the booking rules in the sessions store.
 */

function rules(): BookingRules {
  return useSessionsStore.getState().rules;
}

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

const DAYS_OFFERED = 28;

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
  const date = addDays(today(), offset);
  return {
    label: shortDate(date),
    longLabel: shortDateWithYear(date),
    weekday: shortWeekday(date),
    dayOfMonth: dayOfMonth(date),
    offset,
  };
}

export function todayDay(): CalendarDay {
  return calendarDay(0);
}

/** Dates for "Or choose another time": tomorrow and the four weeks after. */
export function calendarDays(): CalendarDay[] {
  return Array.from({ length: DAYS_OFFERED }, (_, i) => calendarDay(i + 1));
}

export function dayOf(label: string): CalendarDay | null {
  return [todayDay(), ...calendarDays()].find((day) => day.label === label) ?? null;
}

/** The time now, "17:05": when a Practise now session starts. */
function nowClock(): string {
  return toClock(nowMinutes());
}

/** Free times shared with partners, on today's dates. */
function freeTimes(): readonly TimeSlot[] {
  return useSessionsStore.getState().freeTimes;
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

/** Whole minutes within the custom length range (5 to 180 by default), or null. */
export function parseCustomMinutes(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,3}$/.test(trimmed)) return null;
  const minutes = Number(trimmed);
  const { min, max } = rules().customLength;
  return minutes >= min && minutes <= max ? minutes : null;
}

export function isPresetLength(minutes: number): boolean {
  return rules().sessionLengths.includes(minutes);
}

/** Your connected partners: from the API, or the sample's. */
export function connectedPartners(): Person[] {
  const partners = useSessionsStore.getState().partners;
  if (partners) return partners.filter(hasPerson).map(personOf);
  return Object.values(PEOPLE).filter((person) => person.isConnected);
}

/**
 * Partners shown for Practise now: connected and online. The API doesn't say who's online
 * yet, so with it every connected partner is offered.
 */
export function onlinePartners(): Person[] {
  const partners = connectedPartners();
  return useSessionsStore.getState().partners ? partners : partners.filter((p) => p.isOnline);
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

/**
 * A "YYYY-MM-DD" date and "HH:MM" start from the address (a free slot in Calendar). The date
 * becomes a label ("Mon 14 Dec") if it is a real date; whether the form offers it is checked
 * in the browser, which knows today's date (see offeredDate). The start is kept only if it
 * is a half hour between 07:00 and 22:00.
 */
export function startingTimeOf(date: string | null, start: string | null): StartingTime {
  return {
    date: date && isIsoDate(date) ? shortDate(date) : null,
    start: start && START_TIMES.includes(start) ? start : null,
  };
}

/** The label back if "Or choose another time" offers that date today, otherwise null. */
export function offeredDate(label: string | null): string | null {
  return label && calendarDays().some((day) => day.label === label) ? label : null;
}

/** The length a new session starts with when none is preferred. */
export const DEFAULT_SESSION_MINUTES = 60;

/**
 * The candidate's usual session length (Settings › Profile) when the booking rules allow it:
 * one of the lengths offered, or a custom length within the custom range. Otherwise 60.
 */
export function startingMinutes(preferred: number | null | undefined): number {
  if (!preferred || !Number.isInteger(preferred)) return DEFAULT_SESSION_MINUTES;
  const { sessionLengths, customLength } = rules();
  if (sessionLengths.includes(preferred)) return preferred;
  const isCustomAllowed =
    customLength.enabled && preferred >= customLength.min && preferred <= customLength.max;
  return isCustomAllowed ? preferred : DEFAULT_SESSION_MINUTES;
}

export function initialDraft(
  inviteeId: string | null,
  startingTime: StartingTime = { date: null, start: null },
  type: SessionType = 'scheduled',
  preferredMinutes: number | null = null,
): NewSessionDraft {
  const isChosen = Boolean(startingTime.date || startingTime.start);
  const { status, exams } = useSessionsStore.getState();
  return {
    type,
    exam: exams?.[0]?.name ?? EXAM,
    subject: null,
    minutes: startingMinutes(preferredMinutes),
    visibility: 'private',
    // Partners from the API may still be loading: keep the id, it shows once they arrive.
    invitees: inviteeId && (hasPerson(inviteeId) || status !== 'sample') ? [inviteeId] : [],
    nowPartnerId: null,
    slotId: isChosen ? null : (freeTimes()[0]?.id ?? null),
    customDate: startingTime.date,
    customStart: startingTime.start,
    message: '',
    addToCalendar: true,
  };
}

/** The people the invitation goes to. */
export function inviteesOf(draft: NewSessionDraft): Person[] {
  const ids = draft.type === 'now' ? [draft.nowPartnerId] : draft.invitees;
  return ids.flatMap((id) => (id && hasPerson(id) ? [personOf(id)] : []));
}

export type ChosenTime = { date: string; start: string; end: string };

/** The time chosen in Who & when: a shared free slot, or another date and start. */
export function chosenTime(draft: NewSessionDraft): ChosenTime | null {
  if (draft.type === 'now') {
    const start = nowClock();
    return { date: todayDay().label, start, end: addMinutes(start, draft.minutes) };
  }
  const slot: TimeSlot | undefined = freeTimes().find((entry) => entry.id === draft.slotId);
  if (slot) {
    return { date: slot.date, start: slot.start, end: addMinutes(slot.start, draft.minutes) };
  }
  const customDate = offeredDate(draft.customDate);
  if (customDate && draft.customStart) {
    return {
      date: customDate,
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
  return groupFor(addDays(today(), offset), today());
}

let sentCount = 0;

/** The Proposed sessions a sent invitation adds to Upcoming: one per invitee. */
export function buildProposedSessions(draft: NewSessionDraft): UpcomingSession[] {
  const time = chosenTime(draft);
  if (!time || !draft.subject) return [];
  const day = dayOf(time.date);
  const offset = day?.offset ?? DAYS_OFFERED;
  const isNow = draft.type === 'now';
  const { practiseNowExpirySeconds, requestExpiryDays, joinOpensMinutes } = rules();
  const expires = isNow
    ? `today at ${formatClock(addMinutes(nowClock(), Math.ceil(practiseNowExpirySeconds / 60)))}`
    : calendarDay(requestExpiryDays).label;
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
    joinOpensAt: addMinutes(time.start, -joinOpensMinutes),
    timeline: [
      { kind: 'proposed', by: 'you', at: 'Just now' },
      { kind: 'partnerAnswers' },
      {
        kind: 'inProgress',
        startsAt:
          offset === 0
            ? `today at ${formatClock(time.start)}`
            : `${time.date} at ${formatClock(time.start)}`,
      },
      { kind: 'completed' },
    ],
  }));
}

/** The exact start of the chosen time, for the API (now for Practise now). */
export function startsAtOf(draft: NewSessionDraft): string | null {
  if (draft.type === 'now') return new Date().toISOString();
  const slot = freeTimes().find((entry) => entry.id === draft.slotId);
  if (slot?.startsAt) return slot.startsAt;
  const time = chosenTime(draft);
  const day = time ? dayOf(time.date) : null;
  if (!time || !day) return null;
  const date = addDays(today(), day.offset);
  const [year = 0, month = 1, dayOfMonthValue = 1] = date.split('-').map(Number);
  const [hours = 0, minutes = 0] = time.start.split(':').map(Number);
  return new Date(year, month - 1, dayOfMonthValue, hours, minutes).toISOString();
}

/** The draft as the API takes it; null until it's complete. */
export function newSessionInput(draft: NewSessionDraft, examId: string): NewSessionInput | null {
  const startsAt = startsAtOf(draft);
  const invitees = inviteesOf(draft);
  if (!draft.subject || !startsAt || invitees.length === 0) return null;
  return {
    title: draft.subject,
    examId,
    subject: draft.subject,
    kind: draft.type === 'now' ? 'instant' : 'booked',
    visibility: draft.visibility,
    startsAt,
    minutes: draft.minutes,
    inviteeIds: invitees.map((person) => person.id),
    ...(draft.message.trim() ? { message: draft.message.trim() } : {}),
  };
}
