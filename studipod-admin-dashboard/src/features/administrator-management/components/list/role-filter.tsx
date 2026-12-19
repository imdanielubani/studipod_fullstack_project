'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';

import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import {
  FILTER_TRIGGER_CLASS,
  SearchField,
} from '@/features/examination-management/components/shared/controls';
import {
  MENU_ITEM_CLASS,
  Popover,
} from '@/features/examination-management/components/shared/popover';
import { ROLE_LIMITS } from '@/features/role-management/api/contract';
import { useRolePickerPages } from '@/features/role-management/api/queries';
import { cn } from '@/lib/utils';

const SEARCH_DELAY_MS = 300;
const PANEL_WIDTH_PX = 280;
const ROLE_ITEM_SELECTOR = '[data-role-option]';

/** The role the list is filtered by. Its name stays on the button whatever is loaded. */
export type RoleChoice = { id: string; name: string };

type RoleFilterProps = {
  value: RoleChoice | null;
  onChange: (role: RoleChoice | null) => void;
};

/**
 * Toolbar filter for the administrators list. It looks like the other filter buttons but
 * reaches every role: it searches on the server and loads the next page when the list is
 * scrolled to the end or "Load more roles" is chosen. "All roles" clears it.
 */
export function RoleFilter({ value, onChange }: RoleFilterProps) {
  const label = value?.name ?? 'All roles';
  return (
    <Popover
      label="Role"
      width={PANEL_WIDTH_PX}
      gap={6}
      triggerLabel={`Role: ${label}`}
      triggerClassName={FILTER_TRIGGER_CLASS}
      triggerContent={
        <>
          <span className="max-w-48 truncate max-md:hidden">{label}</span>
          <span className="md:hidden">Role</span>
        </>
      }
    >
      {/* Mounted only while open, so roles load when the filter is first used. */}
      <RoleFilterPanel value={value} onChange={onChange} />
    </Popover>
  );
}

/** Keeps the panel open when an action inside it ("Load more roles") is chosen. */
const keepOpen = (event: MouseEvent) => event.stopPropagation();

function RoleFilterPanel({ value, onChange }: RoleFilterProps) {
  const [searchInput, setSearchInput] = useState('');
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const pages = useRolePickerPages(search);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pages;
  const roles = pages.data?.pages.flatMap((page) => page.items) ?? [];
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // After "Load more roles", focus moves to the first role of the new page.
  const focusFromRef = useRef<number | null>(null);

  // Scrolling to the end of the list loads the next page.
  useEffect(() => {
    const end = endRef.current;
    if (!end || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { root: end.closest<HTMLElement>('[role="menu"]'), rootMargin: '48px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const loadedCount = roles.length;
  useEffect(() => {
    const from = focusFromRef.current;
    if (from === null || loadedCount <= from) return;
    focusFromRef.current = null;
    listRef.current?.querySelectorAll<HTMLElement>(ROLE_ITEM_SELECTOR)[from]?.focus();
  }, [loadedCount]);

  const loadMore = (event: MouseEvent) => {
    keepOpen(event);
    if (isFetchingNextPage) return;
    focusFromRef.current = loadedCount;
    void fetchNextPage();
  };

  return (
    <>
      <div className="p-1 pb-2">
        <SearchField
          value={searchInput}
          onChange={(next) => setSearchInput(next.slice(0, ROLE_LIMITS.search))}
          placeholder="Search roles"
          label="Search roles"
          className="h-9"
        />
      </div>
      <button
        type="button"
        role="menuitemradio"
        aria-checked={value === null}
        onClick={() => onChange(null)}
        className={cn(MENU_ITEM_CLASS, 'aria-checked:bg-subtle')}
      >
        <span className="min-w-0 flex-1 truncate">All roles</span>
      </button>
      <div ref={listRef} className="flex flex-col gap-0.5">
        {roles.map((role) => (
          <button
            key={role.id}
            type="button"
            role="menuitemradio"
            data-role-option
            aria-checked={role.id === value?.id}
            onClick={() => onChange({ id: role.id, name: role.name })}
            className={cn(MENU_ITEM_CLASS, 'aria-checked:bg-subtle')}
          >
            <span className="min-w-0 flex-1 truncate">{`${role.name} · ${role.memberCount}`}</span>
          </button>
        ))}
      </div>
      <div ref={endRef} aria-hidden className="h-px shrink-0" />
      <RoleFilterStatus
        pages={pages}
        search={search}
        isEmpty={roles.length === 0}
        onLoadMore={loadMore}
      />
    </>
  );
}

function RoleFilterStatus({
  pages,
  search,
  isEmpty,
  onLoadMore,
}: {
  pages: ReturnType<typeof useRolePickerPages>;
  search: string;
  isEmpty: boolean;
  onLoadMore: (event: MouseEvent) => void;
}) {
  const note = (text: string) => (
    <p role="status" className="px-3 py-2 text-body-sm text-fg-secondary">
      {text}
    </p>
  );
  if (pages.isPending) return note('Loading roles…');
  if (pages.isError && !pages.isFetchingNextPage) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
        <p role="status" className="text-body-sm text-danger-fg">
          We couldn’t load the roles.
        </p>
        <button
          type="button"
          role="menuitem"
          onClick={(event) => {
            keepOpen(event);
            void pages.refetch();
          }}
          className={cn(MENU_ITEM_CLASS, 'w-auto font-medium')}
        >
          Try again
        </button>
      </div>
    );
  }
  if (pages.hasNextPage) {
    // Stays mounted while the page loads so keyboard focus isn't lost.
    return (
      <button
        type="button"
        role="menuitem"
        aria-disabled={pages.isFetchingNextPage || undefined}
        onClick={onLoadMore}
        className={cn(
          MENU_ITEM_CLASS,
          'justify-center font-medium',
          pages.isFetchingNextPage && 'text-fg-secondary',
        )}
      >
        {pages.isFetchingNextPage ? 'Loading more roles…' : 'Load more roles'}
      </button>
    );
  }
  if (isEmpty) return note(search ? `No roles match “${search}”.` : 'There are no roles yet.');
  return null;
}
