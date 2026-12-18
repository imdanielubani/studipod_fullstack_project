'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState, type ReactNode } from 'react';

import type { RowAction } from '@/features/examination-management/components/shared/controls';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';

import type { FeedMenuEntry } from './feed-actions';
import { FeedActionDialog, type ActionDialogSpec } from './feed-dialogs';

const SEARCH_DELAY_MS = 300;

/** Row menus and the popup they open. */
export function useFeedMenu() {
  const router = useRouter();
  const [open, setOpen] = useState<{ spec: ActionDialogSpec; id: number } | null>(null);
  const openSpec = (spec: ActionDialogSpec) => setOpen({ spec, id: Date.now() });
  const rowActions = (entries: ReadonlyArray<FeedMenuEntry>): RowAction[] =>
    entries.map((entry) => ({
      key: entry.key,
      label: entry.label,
      icon: entry.icon,
      tone: entry.tone,
      onSelect: () => {
        if (entry.href) router.push(entry.href);
        else if (entry.spec) openSpec(entry.spec);
      },
    }));
  const dialog = open ? (
    <FeedActionDialog key={open.id} spec={open.spec} onClose={() => setOpen(null)} />
  ) : null;
  return { rowActions, openSpec, dialog };
}

/** Tab, search and filters of a Feed list. */
export function useListControls<K extends string>(
  initialTab: K,
  defaults: Readonly<Record<string, string>>,
) {
  const [tab, setTab] = useState<K>(initialTab);
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const [filters, setFilters] = useState<Record<string, string>>({ ...defaults });
  const [isFiltering, setIsFiltering] = useState(false);
  // Back to the first page whenever the tab, search or filters change.
  const pageKey = `${tab}|${search}|${JSON.stringify(filters)}`;
  const [paging, setPaging] = useState({ page: 1, key: pageKey });
  const page = paging.key === pageKey ? paging.page : 1;
  const setPage = useCallback((next: number) => setPaging({ page: next, key: pageKey }), [pageKey]);
  const activeFilters = Object.keys(defaults).filter(
    (key) => filters[key] !== defaults[key],
  ).length;
  return {
    tab,
    setTab,
    searchInput,
    setSearchInput,
    search,
    filters,
    setFilters,
    activeFilters,
    clearFilters: () => setFilters({ ...defaults }),
    isFiltering,
    setIsFiltering,
    page,
    setPage,
  };
}

/** The first cell of a row: a real link for keyboards, with a quiet second line. */
export function LinkCell({
  href,
  primary,
  secondary,
}: {
  href: Route;
  primary: ReactNode;
  secondary?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <Link
        href={href}
        className="truncate rounded-sm text-body-sm font-medium text-fg hover:text-link focus-visible:shadow-focus focus-visible:outline-none"
      >
        {primary}
      </Link>
      {secondary ? (
        <span className="truncate text-caption text-fg-secondary">{secondary}</span>
      ) : null}
    </div>
  );
}

/** Exams for the "Shared with" or "Exam" filter, from GET /admin/feed/filters. */
export function examOptions(
  exams: ReadonlyArray<{ id: string; name: string }>,
  allLabel = 'All exams',
  withEveryone = true,
): Array<{ value: string; label: string }> {
  return [
    { value: 'all', label: allLabel },
    ...(withEveryone
      ? [
          { value: 'everyone', label: 'Everyone' },
          { value: 'partners', label: 'Study partners' },
        ]
      : []),
    ...exams.map((exam) => ({ value: exam.id, label: exam.name })),
  ];
}
