import type { Route } from 'next';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { MAX_QUERY_LENGTH, type DirectoryQuery, type ExamFilters } from '../api/contract';

/** The filter value for "every category" or "every country". */
export const ALL = 'all';

/** The directory's search and filters, as shown. Category and country are ids or ALL. */
export type DirectoryFilters = {
  query: string;
  category: string;
  country: string;
};

/** The filters as the URL gave them: unchecked, and null where left out. */
export type DirectoryParams = {
  query: string;
  category: string | null;
  country: string | null;
};

/** A single search-param value, or null for none or several. */
export function parseParam(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

/** Search text from the URL, as typed (the field shows it), at most MAX_QUERY_LENGTH. */
export function parseQuery(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, MAX_QUERY_LENGTH) : '';
}

/** Where the category filter starts: the candidate's own field, else every category. */
export function defaultCategory(filters: ExamFilters): string {
  return filters.defaultCategory ?? ALL;
}

/**
 * The URL's filters checked against what the directory offers. A category or country it
 * doesn't list falls back to the default, so an old link still opens a sensible list.
 */
export function resolveFilters(params: DirectoryParams, filters: ExamFilters): DirectoryFilters {
  const { category, country } = params;
  const isCategory =
    category === ALL || filters.categories.some((option) => option.id === category);
  const isCountry = filters.countries.some((option) => option.code === country);
  return {
    query: params.query,
    category: category !== null && isCategory ? category : defaultCategory(filters),
    country: country !== null && isCountry ? country : ALL,
  };
}

/** What the API is asked for: ALL is left out. */
export function directoryQuery({ query, category, country }: DirectoryFilters): DirectoryQuery {
  return {
    ...(query.trim() ? { q: query.trim() } : {}),
    ...(category !== ALL ? { category } : {}),
    ...(country !== ALL ? { country } : {}),
  };
}

/**
 * `?q=MRC&category=all&country=GB` for the filters. Defaults are left out, so the plain
 * directory stays `/exams`.
 */
export function directorySearch(filters: DirectoryFilters, startCategory: string): string {
  const params = new URLSearchParams();
  if (filters.query.trim()) params.set('q', filters.query.trim());
  if (filters.category !== startCategory) params.set('category', filters.category);
  if (filters.country !== ALL) params.set('country', filters.country);
  const search = params.toString();
  return search ? `?${search}` : '';
}

/** `/exams/gb-primary-frca`. */
export function directoryExamHref(id: string): Route {
  return `${SHELL_ROUTES.examDirectory}/${encodeURIComponent(id)}` as Route;
}

/**
 * "Mar · Jun · Oct" in the viewer's language; all twelve months is "All year"; none is
 * null (not stated).
 */
export function formatUsualMonths(
  months: readonly number[],
  locale: string,
  allYear: string,
): string | null {
  if (months.length === 0) return null;
  if (months.length === 12) return allYear;
  const format = new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' });
  return months.map((month) => format.format(Date.UTC(2000, month - 1, 1))).join(' · ');
}
