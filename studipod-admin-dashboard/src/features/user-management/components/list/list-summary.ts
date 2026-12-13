import type { Option, UserFilterOptions, UserFilters, UserTab } from '../../api/contract';
import { PLAN_LABELS, STATUS_LABELS, formatCount, plural } from '../../lib/format';

const NOUNS: Record<UserTab, string> = {
  all: 'user',
  suspended: 'suspended user',
  blocked: 'blocked user',
};

const SUSPENDED_NOTE = 'suspended automatically by the safety rules';

/**
 * "Showing 1–8 of 12,480 users", "Showing 1 of 1 user", and on one page
 * "Showing 3 of 3 requests". `notes` follow after middle dots.
 */
export function showingLine(
  from: number,
  to: number,
  total: number,
  noun: string,
  notes: ReadonlyArray<string> = [],
): string {
  const range =
    from === 1 && to === total ? formatCount(total) : `${formatCount(from)}–${formatCount(to)}`;
  return [`Showing ${range} of ${plural(total, noun)}`, ...notes].join(' · ');
}

/** The footer of a users tab, with the filters that are on ("· Bulgaria, USMLE Step 1, Plus"). */
export function usersFooter(
  tab: UserTab,
  page: number,
  pageSize: number,
  shown: number,
  total: number,
  filterLabels: ReadonlyArray<string>,
): string {
  const from = (page - 1) * pageSize + 1;
  const notes = [
    ...(tab === 'suspended' ? [SUSPENDED_NOTE] : []),
    ...(filterLabels.length > 0 ? [filterLabels.join(', ')] : []),
  ];
  return showingLine(from, from + shown - 1, total, NOUNS[tab], notes);
}

const labelOf = (options: ReadonlyArray<Option> | undefined, value: string | null) =>
  value ? (options?.find((option) => option.value === value)?.label ?? value) : null;

/** The values of the filters that are on, in the popup's order. */
export function activeFilterLabels(
  filters: UserFilters,
  options: UserFilterOptions | undefined,
): string[] {
  return [
    labelOf(options?.countries, filters.country),
    labelOf(options?.exams, filters.exam),
    filters.plan ? PLAN_LABELS[filters.plan] : null,
    filters.status ? STATUS_LABELS[filters.status] : null,
    labelOf(options?.professions, filters.profession),
    labelOf(options?.educationLevels, filters.educationLevel),
  ].filter((label): label is string => label !== null);
}
