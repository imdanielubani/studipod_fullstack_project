import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import type { SortOption, TimezoneRange } from '../../modules/matching/matching.constants';
import { examSubjects, type MatchResult } from '../../modules/matching/match-score';
import {
  fullName,
  type CandidateAnswers,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import { cityOf, offsetOf } from './partner-views';

// Discover's filters, search and order, as pure functions over scored candidates.

export interface DiscoverEntry {
  readonly member: PoolMember;
  readonly result: MatchResult;
  readonly online: boolean;
}

export interface DiscoverFilters {
  readonly matchSchedule: boolean;
  readonly timezone: TimezoneRange;
  readonly nearTimezoneHours: number;
  readonly education: readonly string[];
  readonly language: string | null;
  readonly country: string | null;
  readonly onlyMyCountry: boolean;
}

function sharesExamDay(mine: CandidateAnswers, theirs: CandidateAnswers): boolean {
  const myDays = mine['exam-days']?.days ?? [];
  if (myDays.length === 0) return true;
  const slots = new Set((theirs['exam-days']?.days ?? []).map((day) => `${day.date}|${day.slot}`));
  return myDays.some((day) => slots.has(`${day.date}|${day.slot}`));
}

function timezoneFits(
  mine: CandidateAnswers,
  theirs: CandidateAnswers,
  filters: DiscoverFilters,
  now: Date,
): boolean {
  if (filters.timezone === 'any') return true;
  const distance = Math.abs(offsetOf(theirs, now) - offsetOf(mine, now));
  return filters.timezone === 'same' ? distance === 0 : distance <= filters.nearTimezoneHours;
}

function educationFits(theirs: CandidateAnswers, levels: readonly string[]): boolean {
  if (levels.length === 0) return true;
  if (theirs.visibility?.showEducationLevel === false) return false;
  const level = theirs.profession?.educationLevelId;
  return !!level && levels.includes(level);
}

export function passesFilters(
  entry: DiscoverEntry,
  mine: CandidateAnswers,
  filters: DiscoverFilters,
  now: Date,
): boolean {
  const theirs = entry.member.answers;
  const home = theirs.location?.homeCountry ?? null;
  if (filters.matchSchedule && !sharesExamDay(mine, theirs)) return false;
  if (!timezoneFits(mine, theirs, filters, now)) return false;
  if (!educationFits(theirs, filters.education)) return false;
  if (filters.language && !(theirs['study-style']?.languages ?? []).includes(filters.language)) {
    return false;
  }
  if (filters.country && home !== filters.country) return false;
  if (filters.onlyMyCountry && mine.location && home !== mine.location.homeCountry) return false;
  return true;
}

/** Name, city or a subject of the exam, in part and ignoring case. */
export function matchesSearch(
  entry: DiscoverEntry,
  query: string,
  catalogue: CatalogueSnapshot,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  const { member, result } = entry;
  const haystack = [
    fullName(member.user),
    cityOf(member.answers, catalogue),
    ...examSubjects(member.answers, result.examId).subjects,
  ];
  return haystack.some((value) => value.toLowerCase().includes(needle));
}

const SORTERS: Record<SortOption, (a: DiscoverEntry, b: DiscoverEntry) => number> = {
  best: (a, b) => b.result.percent - a.result.percent,
  online: (a, b) => Number(b.online) - Number(a.online) || b.result.percent - a.result.percent,
  // Sessions aren't tracked yet, so everyone has 0: best match decides.
  sessions: (a, b) => b.result.percent - a.result.percent,
  newest: (a, b) => b.member.user.createdAt.getTime() - a.member.user.createdAt.getTime(),
};

export function sortEntries(entries: readonly DiscoverEntry[], sort: SortOption): DiscoverEntry[] {
  return [...entries].sort(
    (a, b) => SORTERS[sort](a, b) || a.member.user.id.localeCompare(b.member.user.id),
  );
}
