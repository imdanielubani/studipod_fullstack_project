import type { AvatarTone } from '@/features/app-shell/components/avatar';

import type {
  CodeOption,
  DiscoverFacets,
  DiscoverQuery,
  FacetOption,
  PartnersOverview,
  SortOption,
  TimezoneRange,
} from '../api/contract';

export type DiscoverFilters = {
  /** One of My exams, or null for "All my exams" (where the list starts). */
  exam: string | null;
  matchSchedule: boolean;
  timezone: TimezoneRange;
  /** Education level ids. */
  education: readonly string[];
  /** Language code, or null for any language. */
  language: string | null;
  /** Country code, or null for every country. "My country" is the candidate's own code. */
  country: string | null;
};

/**
 * Where the filters start, and where Reset goes back to: nothing filtered. Everyone on any of
 * the candidate's exams ("All my exams"), any schedule, any timezone, every level, any
 * language and every country. Nothing narrows the list until the candidate picks it.
 */
export function defaultFilters(): DiscoverFilters {
  return {
    exam: null,
    matchSchedule: false,
    timezone: 'any',
    education: [],
    language: null,
    country: null,
  };
}

/** What Reset goes back to: the starting filters, with nothing applied. */
export const resetFilters = (): DiscoverFilters => defaultFilters();

function sameFilters(a: DiscoverFilters, b: DiscoverFilters): boolean {
  return (
    a.exam === b.exam &&
    a.matchSchedule === b.matchSchedule &&
    a.timezone === b.timezone &&
    a.language === b.language &&
    a.country === b.country &&
    a.education.length === b.education.length &&
    a.education.every((id) => b.education.includes(id))
  );
}

/** True while there is nothing to reset: the starting filters and nothing typed in the search. */
export function isAtStart(filters: DiscoverFilters, query = ''): boolean {
  return query.trim() === '' && sameFilters(filters, defaultFilters());
}

/**
 * Filters narrowing the list, shown as "Filters · 3" and as chips on phones: one exam
 * (not "All my exams"), the schedule, the timezone range, each level, a language and a
 * country ("My country" included). 0 at the start.
 */
export function activeFilterCount(filters: DiscoverFilters): number {
  return (
    Number(filters.exam !== null) +
    Number(filters.matchSchedule) +
    Number(filters.timezone !== 'any') +
    filters.education.length +
    Number(filters.language !== null) +
    Number(filters.country !== null)
  );
}

/** The request for a page of Discover; `examId` null asks for all of the candidate's exams. */
export function discoverQuery(
  filters: DiscoverFilters,
  q: string,
  sort: SortOption,
  limit: number,
  offset = 0,
): DiscoverQuery {
  return {
    examId: filters.exam,
    matchSchedule: filters.matchSchedule,
    timezone: filters.timezone,
    education: [...filters.education],
    language: filters.language,
    country: filters.country,
    q: q.trim(),
    sort,
    offset,
    limit,
  };
}

/** A menu choice; `count` is how many candidates have it, when the exam's facets are known. */
export type PlaceOption = CodeOption & { count?: number };

const byLabel = (a: CodeOption, b: CodeOption) => a.label.localeCompare(b.label, 'en-GB');

/**
 * A Language or Country menu: the exam's own values when known (`facet`), else every value
 * from the overview. The chosen value stays in the list even when nobody has it right now.
 */
export function placeOptions(
  facet: readonly FacetOption[] | null | undefined,
  fallback: readonly CodeOption[],
  selected: string | null,
): PlaceOption[] {
  const list: PlaceOption[] = facet
    ? facet.map(({ code, label, count }) => ({ code, label, count }))
    : fallback.map(({ code, label }) => ({ code, label }));
  if (!selected || list.some((entry) => entry.code === selected)) return list;
  const label = fallback.find((entry) => entry.code === selected)?.label ?? selected;
  return [...list, { code: selected, label, ...(facet ? { count: 0 } : {}) }].sort(byLabel);
}

/** Country menu after "All countries": "My country" first (when they have one), then the rest. */
export function countryOptions(
  facets: DiscoverFacets | null | undefined,
  overview: Pick<PartnersOverview, 'homeCountry' | 'options'>,
  selected: string | null,
): { home: PlaceOption | null; others: PlaceOption[] } {
  const list = placeOptions(facets?.countries, overview.options.countries, selected);
  const code = overview.homeCountry;
  if (!code) return { home: null, others: list };
  // Always offered as "My country", even when nobody else on the exam is from there.
  const home = list.find((entry) => entry.code === code) ?? {
    code,
    label: overview.options.countries.find((entry) => entry.code === code)?.label ?? code,
    ...(facets ? { count: 0 } : {}),
  };
  return { home, others: list.filter((entry) => entry.code !== code) };
}

/** "GMT+1"; empty when they gave no timezone. */
export function gmtLabel(offset: number | null): string {
  if (offset === null) return '';
  if (offset === 0) return 'GMT+0';
  return offset > 0 ? `GMT+${offset}` : `GMT${offset}`;
}

const TONES: readonly AvatarTone[] = ['blue', 'rose', 'green', 'brand', 'amber'];

/** A steady avatar colour per person, so the same person always looks the same. */
export function toneFor(id: string): AvatarTone {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return TONES[Math.abs(hash) % TONES.length] ?? 'blue';
}
