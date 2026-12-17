import { addHours, format, isSameYear, isToday, isTomorrow, startOfHour } from 'date-fns';

import { formatTimeZone } from '@/features/account/lib/format';
import { formatClockAt } from '@/lib/clock';

import {
  ANNOUNCEMENT_LIMITS,
  SCHEDULE_LIMITS,
  type Announcement,
  type AnnouncementAudience,
  type AnnouncementInput,
  type AudienceFilter,
  type AudienceOption,
  type ChannelCounts,
} from '../api/contract';
import { formatCount } from './format';

export type AudienceMode = 'everyone' | 'some';
export type SendMode = 'now' | 'later';

/** What the composer holds: the words, channels, audience and when to send. */
export type AnnouncementDraft = {
  title: string;
  body: string;
  push: boolean;
  email: boolean;
  audienceMode: AudienceMode;
  countries: ReadonlyArray<string>;
  exams: ReadonlyArray<string>;
  verifiedOnly: boolean;
  sendMode: SendMode;
  /** "2026-12-18" and "09:30" (form values) in the administrator's time zone. */
  date: string;
  time: string;
};
export type DraftField = 'title' | 'body' | 'audience' | 'schedule';
export type DraftProblems = Partial<Record<DraftField, string>>;

export const EMPTY_DRAFT: AnnouncementDraft = {
  title: '',
  body: '',
  push: true,
  email: false,
  audienceMode: 'everyone',
  countries: [],
  exams: [],
  verifiedOnly: false,
  sendMode: 'now',
  date: '',
  time: '',
};

const FIELD_NAMES: Record<'title' | 'body', string> = { title: 'a title', body: 'a message' };

/** "12 of 50 characters", or how far over the limit the text is. */
export function counterLine(text: string, max: number): string {
  const length = text.trim().length;
  if (length > max) {
    const over = length - max;
    return `${formatCount(over)} character${over === 1 ? '' : 's'} over the limit of ${formatCount(max)}.`;
  }
  return `${formatCount(length)} of ${formatCount(max)} characters`;
}

const fieldProblem = (field: 'title' | 'body', text: string): string | undefined => {
  const value = text.trim();
  if (!value) return `Add ${FIELD_NAMES[field]}.`;
  const max = ANNOUNCEMENT_LIMITS[field];
  if (value.length > max) return `Keep it to ${formatCount(max)} characters.`;
  return undefined;
};

/** What stops the draft being sent, per field (empty when it can be sent). */
export function draftProblems(draft: AnnouncementDraft, now: number = Date.now()): DraftProblems {
  const problems: DraftProblems = {};
  const title = fieldProblem('title', draft.title);
  const body = fieldProblem('body', draft.body);
  const audience = audienceProblem(draft);
  const schedule = draft.sendMode === 'later' ? scheduleProblem(draft, now) : undefined;
  if (title) problems.title = title;
  if (body) problems.body = body;
  if (audience) problems.audience = audience;
  if (schedule) problems.schedule = schedule;
  return problems;
}

function audienceProblem(draft: AnnouncementDraft): string | undefined {
  if (draft.audienceMode === 'everyone') return undefined;
  if (draft.countries.length === 0 && draft.exams.length === 0) {
    return 'Choose at least one country or exam, or send it to every candidate.';
  }
  return undefined;
}

/** The chosen date and time, read in this browser's time zone; null when incomplete. */
export function draftScheduledAt(draft: Pick<AnnouncementDraft, 'date' | 'time'>): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.date) || !/^\d{2}:\d{2}$/.test(draft.time)) return null;
  const at = new Date(`${draft.date}T${draft.time}:00`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** Why the chosen time can't be used: missing, too soon or too far ahead. */
export function scheduleProblem(
  draft: Pick<AnnouncementDraft, 'date' | 'time'>,
  now: number,
): string | undefined {
  const at = draftScheduledAt(draft);
  if (!at) return 'Choose a date and a time.';
  if (at.getTime() < now + SCHEDULE_LIMITS.minLeadMs) {
    return 'Choose a time at least 10 minutes from now.';
  }
  if (at.getTime() > now + SCHEDULE_LIMITS.maxAheadMs) {
    return 'Choose a time within the next 30 days.';
  }
  return undefined;
}

/** A sensible first suggestion: the next full hour that is at least an hour away. */
export function suggestedSchedule(now: number): { date: string; time: string } {
  const at = startOfHour(addHours(new Date(now), 2));
  return { date: format(at, 'yyyy-MM-dd'), time: format(at, 'HH:mm') };
}

/** The date input's limits, in this browser's time zone. */
export function scheduleBounds(now: number): { min: string; max: string } {
  return {
    min: format(new Date(now + SCHEDULE_LIMITS.minLeadMs), 'yyyy-MM-dd'),
    max: format(new Date(now + SCHEDULE_LIMITS.maxAheadMs), 'yyyy-MM-dd'),
  };
}

/** This browser's time zone, for example "Greenwich Mean Time (UTC+0)". */
export function browserTimeZone(at: Date = new Date()): string {
  return formatTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone, at);
}

/** The audience the draft describes (everyone when that is chosen). */
export function draftFilter(draft: AnnouncementDraft): AudienceFilter {
  if (draft.audienceMode === 'everyone') {
    return { countries: [], exams: [], verifiedOnly: draft.verifiedOnly };
  }
  return { countries: draft.countries, exams: draft.exams, verifiedOnly: draft.verifiedOnly };
}

export const hasProblems = (problems: DraftProblems) => Object.keys(problems).length > 0;

/** The draft as sent: trimmed words, push only when push is set up, the time in UTC. */
export function draftToInput(draft: AnnouncementDraft, pushAvailable: boolean): AnnouncementInput {
  const at = draft.sendMode === 'later' ? draftScheduledAt(draft) : null;
  return {
    title: draft.title.trim(),
    body: draft.body.trim(),
    push: draft.push && pushAvailable,
    email: draft.email,
    audience: draftFilter(draft),
    scheduledAt: at ? at.toISOString() : null,
  };
}

/** The filter with names from the catalogue choices (the id when it isn't there). */
export function nameAudience(
  filter: AudienceFilter,
  options: { countries: ReadonlyArray<AudienceOption>; exams: ReadonlyArray<AudienceOption> },
): AnnouncementAudience {
  const named = (values: ReadonlyArray<string>, list: ReadonlyArray<AudienceOption>) =>
    values.map((value) => ({
      value,
      label: list.find((option) => option.value === value)?.label ?? value,
    }));
  return {
    countries: named(filter.countries, options.countries),
    exams: named(filter.exams, options.exams),
    verifiedOnly: filter.verifiedOnly,
  };
}

/** Countries said with "the": "the United Kingdom", "the Netherlands". */
const WITH_THE =
  /^(United |Netherlands$|Philippines$|Gambia$|Bahamas$|Maldives$|Czech Republic$|Dominican Republic$|Central African Republic$|Democratic Republic|Republic of)/;
const countryName = (label: string) => (WITH_THE.test(label) ? `the ${label}` : label);

/** "A, B or C". */
function either(words: ReadonlyArray<string>): string {
  if (words.length <= 1) return words[0] ?? '';
  return `${words.slice(0, -1).join(', ')} or ${words.at(-1)}`;
}

/**
 * The audience in words: "Every active candidate", "Candidates preparing for Final FRCA in
 * the United Kingdom", "Candidates in Nigeria with a verified email".
 */
export function audienceWords(audience: AnnouncementAudience): string {
  const exams = audience.exams.map((exam) => exam.label);
  const countries = audience.countries.map((country) => countryName(country.label));
  const verified = audience.verifiedOnly ? ' with a verified email' : '';
  if (exams.length === 0 && countries.length === 0) return `Every active candidate${verified}`;
  const preparing = exams.length > 0 ? ` preparing for ${either(exams)}` : '';
  const place = countries.length > 0 ? ` in ${either(countries)}` : '';
  return `Candidates${preparing}${place}${verified}`;
}

/** "1 person" or "312 people". */
export const people = (count: number) =>
  `${formatCount(count)} ${count === 1 ? 'person' : 'people'}`;

/** "Candidates preparing for Final FRCA in the United Kingdom: 312 people". */
export const audienceSentence = (audience: AnnouncementAudience, count: number) =>
  `${audienceWords(audience)}: ${people(count)}`;

/** "Today at 2:30 PM", "Tomorrow at 9:00 AM" or "Friday 18 December at 9:00 AM". */
export function scheduleWhen(iso: string): string {
  const date = new Date(iso);
  const time = formatClockAt(date);
  if (isToday(date)) return `Today at ${time}`;
  if (isTomorrow(date)) return `Tomorrow at ${time}`;
  return `${format(date, isSameYear(date, new Date()) ? 'EEEE d MMMM' : 'EEEE d MMMM yyyy')} at ${time}`;
}

/** scheduleWhen inside a sentence: "tomorrow at 9:00 AM", "on Friday 18 December at 9:00 AM". */
export function scheduleWhenInline(iso: string): string {
  const when = scheduleWhen(iso);
  return /^(Today|Tomorrow) /.test(when)
    ? `${when.charAt(0).toLowerCase()}${when.slice(1)}`
    : `on ${when}`;
}

/** "1,234 candidates" (or "1 candidate"). */
export const candidates = (count: number) =>
  `${formatCount(count)} candidate${count === 1 ? '' : 's'}`;

/** The note under the composer. */
export const DELIVERY_NOTE =
  'Each person’s notification settings and quiet hours apply to push and email; in-app always arrives. Suspended, blocked and closed accounts get nothing.';

/** "In-app, push and email" for the channels an announcement goes out on. */
export function channelsLine(input: Pick<AnnouncementInput, 'push' | 'email'>): string {
  const names = ['In-app'];
  if (input.push) names.push('push');
  if (input.email) names.push('email');
  if (names.length === 1) return 'In-app only';
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** True while another announcement can't be sent yet. */
export function isWaiting(nextAllowedAt: string | null, now: number): boolean {
  return nextAllowedAt !== null && Date.parse(nextAllowedAt) > now;
}

/** "You can send the next one at 2:32 PM." while the 10-minute gap runs. */
export function waitLine(nextAllowedAt: string): string {
  return `One announcement can go out every 10 minutes. You can send the next one at ${formatClockAt(nextAllowedAt)}, or schedule it for later.`;
}

/** "Today, 9:04 AM", "12 Dec, 6:30 PM" or "12 Dec 2025, 6:30 PM". */
export function announcementWhen(iso: string): string {
  const date = new Date(iso);
  if (isToday(date)) return `Today, ${formatClockAt(date)}`;
  return `${format(date, isSameYear(date, new Date()) ? 'd MMM' : 'd MMM yyyy')}, ${formatClockAt(date)}`;
}

/** "842 delivered, 391 skipped, 12 failed" for a channel that was used. */
export function countsLine(counts: ChannelCounts): string {
  return `${formatCount(counts.delivered)} delivered, ${formatCount(counts.skipped)} skipped, ${formatCount(counts.failed)} failed`;
}

/** Who sent it, or a plain word when that administrator no longer exists. */
export const sentByName = (item: Pick<Announcement, 'createdBy'>) =>
  item.createdBy?.name ?? 'A former administrator';
