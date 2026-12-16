import { format, isSameYear, isToday } from 'date-fns';

import {
  ANNOUNCEMENT_LIMITS,
  type Announcement,
  type AnnouncementInput,
  type ChannelCounts,
} from '../api/contract';
import { formatCount } from './format';

export type AnnouncementDraft = AnnouncementInput;
export type DraftField = 'title' | 'body';
export type DraftProblems = Partial<Record<DraftField, string>>;

export const EMPTY_DRAFT: AnnouncementDraft = { title: '', body: '', push: true, email: false };

const FIELD_NAMES: Record<DraftField, string> = { title: 'a title', body: 'a message' };

/** "12 of 50 characters", or how far over the limit the text is. */
export function counterLine(text: string, max: number): string {
  const length = text.trim().length;
  if (length > max) {
    const over = length - max;
    return `${formatCount(over)} character${over === 1 ? '' : 's'} over the limit of ${formatCount(max)}.`;
  }
  return `${formatCount(length)} of ${formatCount(max)} characters`;
}

const fieldProblem = (field: DraftField, text: string): string | undefined => {
  const value = text.trim();
  if (!value) return `Add ${FIELD_NAMES[field]}.`;
  const max = ANNOUNCEMENT_LIMITS[field];
  if (value.length > max) return `Keep it to ${formatCount(max)} characters.`;
  return undefined;
};

/** What stops the draft being sent, per field (empty when it can be sent). */
export function draftProblems(draft: AnnouncementDraft): DraftProblems {
  const problems: DraftProblems = {};
  const title = fieldProblem('title', draft.title);
  const body = fieldProblem('body', draft.body);
  if (title) problems.title = title;
  if (body) problems.body = body;
  return problems;
}

export const hasProblems = (problems: DraftProblems) => Object.keys(problems).length > 0;

/** The draft as sent: trimmed words, and push only when push is set up. */
export function draftToInput(draft: AnnouncementDraft, pushAvailable: boolean): AnnouncementInput {
  return {
    title: draft.title.trim(),
    body: draft.body.trim(),
    push: draft.push && pushAvailable,
    email: draft.email,
  };
}

/** "1,234 candidates" (or "1 candidate"). */
export const candidates = (count: number) =>
  `${formatCount(count)} candidate${count === 1 ? '' : 's'}`;

/** The audience line under the composer. */
export function audienceLine(audience: number): string {
  return `Goes to ${candidates(audience)}. Each person’s notification settings and quiet hours apply to push and email; in-app always arrives. Suspended, blocked and closed accounts get nothing.`;
}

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

/** "You can send the next one at 14:32." while the 10-minute gap runs. */
export function waitLine(nextAllowedAt: string): string {
  return `One announcement can go out every 10 minutes. You can send the next one at ${format(new Date(nextAllowedAt), 'HH:mm')}.`;
}

/** "Today, 09:04", "12 Dec, 18:30" or "12 Dec 2025, 18:30". */
export function announcementWhen(iso: string): string {
  const date = new Date(iso);
  if (isToday(date)) return `Today, ${format(date, 'HH:mm')}`;
  return format(date, isSameYear(date, new Date()) ? 'd MMM, HH:mm' : 'd MMM yyyy, HH:mm');
}

/** "842 delivered, 391 skipped, 12 failed" for a channel that was used. */
export function countsLine(counts: ChannelCounts): string {
  return `${formatCount(counts.delivered)} delivered, ${formatCount(counts.skipped)} skipped, ${formatCount(counts.failed)} failed`;
}

/** Who sent it, or a plain word when that administrator no longer exists. */
export const sentByName = (item: Pick<Announcement, 'createdBy'>) =>
  item.createdBy?.name ?? 'A former administrator';
