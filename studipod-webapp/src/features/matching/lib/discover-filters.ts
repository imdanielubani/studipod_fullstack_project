import type { AvatarTone } from '@/features/app-shell/components/avatar';

import type { DiscoverQuery, PartnersOverview, SortOption, TimezoneRange } from '../api/contract';

export type DiscoverFilters = {
  /** Chosen first: nothing is listed, and no other filter can be set, until there is one. */
  exam: string | null;
  matchSchedule: boolean;
  timezone: TimezoneRange;
  /** Education level ids. */
  education: readonly string[];
  /** Language code, or null for any language. */
  language: string | null;
  /** Country code, or null for every country. */
  country: string | null;
  onlyMyCountry: boolean;
};

/** Where the filters start: the main exam and the defaults set on the admin dashboard. */
export function defaultFilters(overview: PartnersOverview): DiscoverFilters {
  return {
    exam: overview.myExams[0]?.id ?? null,
    ...overview.rules.discoverDefaults,
    education: [],
    language: null,
    country: null,
  };
}

/** What Reset goes back to: the usual filters, with the exam to choose again first. */
export const resetFilters = (defaults: DiscoverFilters): DiscoverFilters => ({
  ...defaults,
  exam: null,
});

/**
 * Filters narrowing the list, shown as "Filters · 3" and as chips on phones: the exam
 * (once chosen), the schedule, the timezone range, each level, a language and a country.
 * "Only my country" is a standing preference, so it isn't counted.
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

/** The request for a page of Discover; null until an exam is chosen. */
export function discoverQuery(
  filters: DiscoverFilters,
  q: string,
  sort: SortOption,
  limit: number,
  offset = 0,
): DiscoverQuery | null {
  if (filters.exam === null) return null;
  return {
    examId: filters.exam,
    matchSchedule: filters.matchSchedule,
    timezone: filters.timezone,
    education: [...filters.education],
    language: filters.language,
    country: filters.country,
    onlyMyCountry: filters.onlyMyCountry,
    q: q.trim(),
    sort,
    offset,
    limit,
  };
}

export function gmtLabel(offset: number): string {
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
