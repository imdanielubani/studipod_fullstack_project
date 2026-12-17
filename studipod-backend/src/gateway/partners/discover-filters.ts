import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import type { SortOption, TimezoneRange } from '../../modules/matching/matching.constants';
import {
  compareExamTier,
  examSubjects,
  type MatchResult,
} from '../../modules/matching/match-score';
import {
  fullName,
  type CandidateAnswers,
  type PoolMember,
} from '../../modules/matching/matching-pool.service';
import { cityOf, offsetOf } from './partner-views';

// Discover's filters, search, order and filter options, as pure functions over scored
// candidates. The webapp's development mock (mock-partners-api.ts) follows the same rules.

export interface DiscoverEntry {
  readonly member: PoolMember;
  readonly result: MatchResult;
  /** Online as the viewer may see it: hidden people are offline. */
  readonly online: boolean;
}

export interface DiscoverFilters {
  readonly matchSchedule: boolean;
  readonly timezone: TimezoneRange;
  readonly nearTimezoneHours: number;
  readonly language: string | null;
  readonly country: string | null;
  readonly onlyMyCountry: boolean;
}

/** The viewer as the filters need them. */
export interface DiscoverViewer {
  /** Hours from UTC now, or null without a timezone: the timezone filter is then ignored. */
  readonly offset: number | null;
  /** ISO code, or null without one: "only my country" is then ignored. */
  readonly homeCountry: string | null;
  /** Their exam-day slots ("2027-09-14|evening"); empty turns "Match my schedule" off. */
  readonly slots: ReadonlySet<string>;
}

export interface FacetOption {
  readonly code: string;
  readonly label: string;
  /** Candidates with this value among those passing every filter but language and country. */
  readonly count: number;
}

export interface DiscoverFacets {
  readonly languages: readonly FacetOption[];
  readonly countries: readonly FacetOption[];
}

/**
 * The exam-day slots someone picked in onboarding, "date|slot". Weekly availability isn't
 * stored yet; when it is, its windows join these and "Match my schedule" needs no other change.
 */
export function scheduleSlots(answers: CandidateAnswers): Set<string> {
  return new Set((answers['exam-days']?.days ?? []).map((day) => `${day.date}|${day.slot}`));
}

export function viewerOf(answers: CandidateAnswers, now: Date): DiscoverViewer {
  return {
    offset: offsetOf(answers, now),
    homeCountry: answers.location?.homeCountry || null,
    slots: scheduleSlots(answers),
  };
}

/** At least one exam day and part of the day in common. Nobody passes without any. */
function sharesSchedule(viewer: DiscoverViewer, theirs: CandidateAnswers): boolean {
  return [...scheduleSlots(theirs)].some((slot) => viewer.slots.has(slot));
}

function timezoneFits(
  viewer: DiscoverViewer,
  theirs: CandidateAnswers,
  filters: DiscoverFilters,
  now: Date,
): boolean {
  if (filters.timezone === 'any' || viewer.offset === null) return true;
  const theirOffset = offsetOf(theirs, now);
  if (theirOffset === null) return false;
  const distance = Math.abs(theirOffset - viewer.offset);
  return filters.timezone === 'same' ? distance === 0 : distance <= filters.nearTimezoneHours;
}

/** The country asked for: `country` wins over "only my country"; null for every country. */
export function countryWanted(viewer: DiscoverViewer, filters: DiscoverFilters): string | null {
  if (filters.country) return filters.country;
  return filters.onlyMyCountry ? viewer.homeCountry : null;
}

/**
 * Schedule and timezone: everything but the place filters. Partners are found by exam, so
 * nothing here looks at profession or education level (the old education filter is gone).
 */
export function passesCoreFilters(
  entry: DiscoverEntry,
  viewer: DiscoverViewer,
  filters: DiscoverFilters,
  now: Date,
): boolean {
  const theirs = entry.member.answers;
  if (filters.matchSchedule && viewer.slots.size > 0 && !sharesSchedule(viewer, theirs)) {
    return false;
  }
  return timezoneFits(viewer, theirs, filters, now);
}

/** Language and country. */
export function passesPlaceFilters(
  entry: DiscoverEntry,
  viewer: DiscoverViewer,
  filters: DiscoverFilters,
): boolean {
  const theirs = entry.member.answers;
  if (filters.language && !(theirs['study-style']?.languages ?? []).includes(filters.language)) {
    return false;
  }
  const country = countryWanted(viewer, filters);
  return !country || theirs.location?.homeCountry === country;
}

export function passesFilters(
  entry: DiscoverEntry,
  viewer: DiscoverViewer,
  filters: DiscoverFilters,
  now: Date,
): boolean {
  return (
    passesCoreFilters(entry, viewer, filters, now) && passesPlaceFilters(entry, viewer, filters)
  );
}

function facet(counts: Map<string, number>, label: (code: string) => string): FacetOption[] {
  return [...counts]
    .map(([code, count]) => ({ code, label: label(code), count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'en-GB'));
}

/** The languages and home countries among these candidates, by name, with how many each. */
export function facetsOf(
  entries: readonly DiscoverEntry[],
  catalogue: CatalogueSnapshot,
): DiscoverFacets {
  const languages = new Map<string, number>();
  const countries = new Map<string, number>();
  for (const { member } of entries) {
    for (const code of new Set(member.answers['study-style']?.languages ?? [])) {
      languages.set(code, (languages.get(code) ?? 0) + 1);
    }
    const home = member.answers.location?.homeCountry;
    if (home) countries.set(home, (countries.get(home) ?? 0) + 1);
  }
  return {
    languages: facet(languages, (code) => catalogue.language(code)?.name ?? code),
    countries: facet(countries, (code) => catalogue.countryName(code)),
  };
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

type Sorter = (a: DiscoverEntry, b: DiscoverEntry, sessions: ReadonlyMap<string, number>) => number;

const byMatch = (a: DiscoverEntry, b: DiscoverEntry) => b.result.percent - a.result.percent;
const sessionsOf = (entry: DiscoverEntry, sessions: ReadonlyMap<string, number>) =>
  sessions.get(entry.member.user.id) ?? 0;

/** More shared exams first, then the viewer's primary exam, then the score. */
const byExamsThenMatch = (a: DiscoverEntry, b: DiscoverEntry) =>
  compareExamTier(a.result, b.result) || byMatch(a, b);

/**
 * "Best match" ranks by exams first (`compareExamTier`: more shared exams, then a match on
 * the viewer's primary exam), then the score. The other orders keep their own key first
 * (online, sessions, newest) and use the exams, then the score, to break ties.
 */
const SORTERS: Record<SortOption, Sorter> = {
  best: byExamsThenMatch,
  online: (a, b) => Number(b.online) - Number(a.online) || byExamsThenMatch(a, b),
  sessions: (a, b, sessions) =>
    sessionsOf(b, sessions) - sessionsOf(a, sessions) || byExamsThenMatch(a, b),
  newest: (a, b) =>
    b.member.user.createdAt.getTime() - a.member.user.createdAt.getTime() || byExamsThenMatch(a, b),
};

/** Ordered by `sort`, then by id so pages never overlap. `sessions` counts completed sessions. */
export function sortEntries<T extends DiscoverEntry>(
  entries: readonly T[],
  sort: SortOption,
  sessions: ReadonlyMap<string, number> = new Map(),
): T[] {
  return [...entries].sort(
    (a, b) => SORTERS[sort](a, b, sessions) || a.member.user.id.localeCompare(b.member.user.id),
  );
}

/**
 * People sharing an exam before people on a related exam (same category), each part in the
 * order asked for. Discover lists them this way on one exam and under "All my exams".
 */
export function exactFirst<T extends DiscoverEntry>(entries: readonly T[]): T[] {
  const exact = (entry: DiscoverEntry) => entry.result.kind === 'exact';
  return [...entries.filter(exact), ...entries.filter((entry) => !exact(entry))];
}

/**
 * Recommendations (Home › Recommended partners): everyone sharing an exam before anyone on a
 * related exam. Among people sharing an exam: more shared exams first, then a match on the
 * viewer's primary exam, then people at or above the minimum score in Matching ›
 * Configuration before the rest, each part in the order asked for. People on a related exam
 * follow: at or above the minimum first. So a short list is never empty while someone shares
 * an exam or a category: when fewer than a page reach the minimum, the best of the rest fill it.
 */
export function recommendedFirst<T extends DiscoverEntry>(
  entries: readonly T[],
  minimumScore: number,
): T[] {
  const below = (entry: DiscoverEntry) => Number(entry.result.percent < minimumScore);
  // Array.prototype.sort is stable: equal entries keep the order asked for.
  return [...entries].sort((a, b) => compareExamTier(a.result, b.result) || below(a) - below(b));
}
