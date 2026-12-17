import type { AvatarTone } from '@/features/app-shell/components/avatar';
import { examSchedule } from '@/features/examinations/lib/exam-schedule';
import type { MyExam } from '@/features/examinations/api';
import type { GroupSummary } from '@/features/groups/api';
import type { CandidateCard, MatchKind } from '@/features/matching/api';
import { toneFor } from '@/features/matching/lib/discover-filters';
import { partnerPresence } from '@/features/matching/lib/partner-presence';
import type { PresenceStatus } from '@/lib/presence/presence-status';

import { daysUntil } from './sample-home';

/**
 * What Home's cards show, whether it comes from the APIs or from the sample. The mappers
 * here are pure so the rules are unit tested.
 */

/** A recommended partner on Home. */
export type HomePartner = {
  id: string;
  name: string;
  firstName: string;
  initials: string;
  tone: AvatarTone;
  photoUrl: string | null;
  profession: string;
  city: string;
  /** The candidate's own exam the match is on (sent with a request). */
  examId: string;
  examName: string;
  /** Same exam, or a related one in the same category. */
  matchKind: MatchKind;
  /** Their exam: the same as `examName` for an exact match. */
  theirExamName: string;
  /** Their exam's category ("Anaesthetics"); null when it has none. */
  categoryName: string | null;
  match: number;
  /** Why you match, as Discover words it (the exam line first). */
  reasons: readonly string[];
  /** Shorter reasons for the narrow phone cards; the full ones when there are none. */
  reasonsShort?: readonly string[];
  /** A request from you is waiting for their answer. */
  isRequested: boolean;
  /**
   * Online, offline (with when last seen) or null when they or you hide it, as Find partners
   * and Messages show it. Left out by the sample: nothing is shown.
   */
  presence?: PresenceStatus;
};

/**
 * A study group on Home: one for the candidate's exams that they are in (invite-only ones
 * too), or an open one they could join.
 */
export type HomeGroup = {
  id: string;
  name: string;
  initials: string;
  members: number;
  /** No room left: Join isn't offered. */
  isFull: boolean;
  /** They are in it already: the row offers Open, not Join. */
  isMember: boolean;
};

/** A Discover card as Home shows it. Hidden fields arrive empty and stay empty. */
export function partnerFromCard(card: CandidateCard, examName: string): HomePartner {
  return {
    id: card.id,
    name: card.name,
    firstName: card.firstName,
    initials: card.initials,
    tone: toneFor(card.id),
    photoUrl: card.photoUrl,
    profession: card.profession,
    city: card.city,
    examId: card.examId,
    examName,
    matchKind: card.matchKind,
    theirExamName: card.theirExamName || examName,
    categoryName: card.categoryName,
    match: card.match,
    reasons: card.reasons.map((reason) => reason.text),
    isRequested: card.relation === 'requested',
    presence: partnerPresence(card),
  };
}

/**
 * Home's suggestions from a recommended Discover page, in the API's order: people with no
 * request yet or one you sent (shown as Request sent). Partners and people whose request
 * waits in Requests are never suggested, even from an older API that still lists them.
 * `examNameOf` names the exam when the card leaves it empty (an older API).
 */
export function recommendedPartners(
  cards: readonly CandidateCard[],
  shown: number,
  examNameOf: (card: CandidateCard) => string,
): HomePartner[] {
  return cards
    .filter((card) => card.relation === 'none' || card.relation === 'requested')
    .slice(0, shown)
    .map((card) => partnerFromCard(card, card.examName || examNameOf(card)));
}

export function groupFromSummary(group: GroupSummary): HomeGroup {
  return {
    id: group.id,
    name: group.name,
    initials: group.initials,
    members: group.memberCount,
    isFull: group.isFull,
    isMember: Boolean(group.myRole),
  };
}

/** A group joined from Home, and where it sat in the list. */
export type JoinedGroup = { group: HomeGroup; index: number };

/**
 * Once you join, the list loads again with that group among yours at the top; Home keeps it
 * where it was (now "Open") until the page is left, so the list doesn't jump under the pointer.
 */
export function withJoined(
  groups: readonly HomeGroup[],
  joined: readonly JoinedGroup[],
): readonly HomeGroup[] {
  const shown = groups.filter((group) => !joined.some((entry) => entry.group.id === group.id));
  return [...joined]
    .sort((a, b) => a.index - b.index)
    .reduce<readonly HomeGroup[]>(
      (list, entry) => [...list.slice(0, entry.index), entry.group, ...list.slice(entry.index)],
      shown,
    );
}

/** The exam line under the greeting. */
export type ExamLine =
  | { kind: 'day'; name: string; date: string; days: number }
  | { kind: 'month'; name: string; month: string }
  | { kind: 'none'; name: string };

/** The next exam day with a countdown, else the month from onboarding, else just the name. */
export function examLineOf(
  exam: Pick<MyExam, 'name' | 'examDays' | 'examMonth'>,
  now: Date,
): ExamLine {
  const schedule = examSchedule(exam, now);
  if (schedule.kind === 'day') {
    return {
      kind: 'day',
      name: exam.name,
      date: schedule.date,
      days: daysUntil(schedule.date, now),
    };
  }
  if (schedule.kind === 'month') return { kind: 'month', name: exam.name, month: schedule.month };
  return { kind: 'none', name: exam.name };
}

/** Practice time for the tile: whole minutes under an hour, else hours to one decimal. */
export function practiceAmount(
  minutes: number,
): { unit: 'minutes'; minutes: number } | { unit: 'hours'; hours: number } {
  if (minutes > 0 && minutes < 60) return { unit: 'minutes', minutes };
  return { unit: 'hours', hours: Math.round((minutes / 60) * 10) / 10 };
}
