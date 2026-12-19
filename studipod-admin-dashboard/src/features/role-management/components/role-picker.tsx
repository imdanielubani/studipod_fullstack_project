'use client';

import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

import { Button } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/text-field';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import { SearchField } from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';

import { ROLE_LIMITS, type RoleRow } from '../api/contract';
import { useRolePickerPages } from '../api/queries';

const SEARCH_DELAY_MS = 300;
const OPTION_SELECTOR = '[role="option"]:not([aria-disabled="true"])';

export type RolePickerProps = {
  label: string;
  /** The chosen role id ('' for none). */
  value: string;
  onChange: (role: RoleRow) => void;
  placeholder?: string;
  helper?: string;
  error?: string | null;
  disabled?: boolean;
  /** Roles left out of the list (for example the role being deleted). */
  excludeIds?: ReadonlyArray<string>;
  /** Marked "(current)" in the list. */
  currentRoleId?: string;
  className?: string;
};

const optionLabel = (role: RoleRow, currentRoleId?: string) =>
  role.id === currentRoleId ? `${role.name} (current)` : role.name;

/** Moves focus between the options with the arrow keys, Home and End. */
function moveFocus(event: KeyboardEvent<HTMLElement>, list: HTMLElement | null) {
  const options = Array.from(list?.querySelectorAll<HTMLElement>(OPTION_SELECTOR) ?? []);
  if (options.length === 0) return;
  const at = options.indexOf(document.activeElement as HTMLElement);
  const last = options.length - 1;
  const next: Record<string, number> = {
    ArrowDown: at < 0 ? 0 : Math.min(at + 1, last),
    ArrowUp: at <= 0 ? 0 : at - 1,
    Home: 0,
    End: last,
  };
  const target = next[event.key];
  if (target === undefined) return;
  event.preventDefault();
  options[target]?.focus();
}

/**
 * A searchable role picker that reaches every role: it searches on the server (by name)
 * and loads the next page when the list is scrolled to the end or "Load more roles" is
 * chosen. The server still refuses a role whose permissions the actor doesn't hold.
 */
export function RolePicker({
  label,
  value,
  onChange,
  placeholder = 'Choose a role',
  helper,
  error,
  disabled = false,
  excludeIds = [],
  currentRoleId,
  className,
}: RolePickerProps) {
  const id = useId();
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;
  const panelId = `${id}-panel`;
  const messageId = `${id}-message`;
  const [isOpen, setIsOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [chosen, setChosen] = useState<RoleRow | null>(null);
  const search = useDebouncedValue(searchInput, SEARCH_DELAY_MS).trim();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const pages = useRolePickerPages(search, !disabled);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = pages;
  const loaded = pages.data?.pages.flatMap((page) => page.items) ?? [];
  const roles = loaded.filter((role) => !excludeIds.includes(role.id));
  const selected =
    loaded.find((role) => role.id === value) ?? (chosen?.id === value ? chosen : null);
  const message = error ?? helper;
  const isOpenNow = isOpen && !disabled;

  // Scrolling to the end of the list loads the next page.
  useEffect(() => {
    const end = endRef.current;
    if (!isOpenNow || !end || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && hasNextPage && !isFetchingNextPage) {
          void fetchNextPage();
        }
      },
      { root: listRef.current, rootMargin: '48px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [isOpenNow, hasNextPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    if (isOpenNow) panelRef.current?.querySelector('input')?.focus();
  }, [isOpenNow]);

  const close = () => {
    setIsOpen(false);
    setSearchInput('');
    triggerRef.current?.focus();
  };

  const choose = (role: RoleRow) => {
    setChosen(role);
    onChange(role);
    close();
  };

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      // Close the list, not the dialog around it.
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.target instanceof HTMLInputElement && event.key !== 'ArrowDown') return;
    moveFocus(event, listRef.current);
  };

  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <span id={labelId} className="text-body-md font-medium text-fg">
        {label}
      </span>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpenNow}
        aria-controls={isOpenNow ? panelId : undefined}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-describedby={message ? messageId : undefined}
        disabled={disabled}
        onClick={() => (isOpenNow ? close() : setIsOpen(true))}
        className={cn(
          'flex h-10 w-full items-center gap-2 rounded-md border bg-surface pr-3 pl-3 text-left text-body-md text-fg transition-[border-color,box-shadow] outline-none',
          error
            ? 'border-danger'
            : 'border-line-strong focus-visible:border-focus focus-visible:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
          'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-disabled',
        )}
      >
        <span
          id={valueId}
          className={cn('min-w-0 flex-1 truncate', !selected && 'text-fg-tertiary')}
        >
          {selected ? optionLabel(selected, currentRoleId) : placeholder}
        </span>
        <ChevronDown
          aria-hidden
          className={cn(
            'size-[18px] shrink-0 text-icon transition-transform duration-150 ease-ui-out',
            isOpenNow && 'rotate-180',
          )}
        />
      </button>

      {isOpenNow ? (
        <div
          ref={panelRef}
          id={panelId}
          onKeyDown={onPanelKeyDown}
          className="flex animate-in flex-col gap-2 rounded-md border border-line bg-surface p-2 shadow-elevation-sm ease-ui-out animation-duration-150 slide-in-from-top-1"
        >
          <SearchField
            value={searchInput}
            onChange={(next) => setSearchInput(next.slice(0, ROLE_LIMITS.search))}
            placeholder="Search roles"
            label={`Search ${label.toLowerCase()}`}
          />
          <div ref={listRef} className="max-h-60 overflow-y-auto overscroll-contain">
            <div role="listbox" aria-labelledby={labelId} className="flex flex-col gap-0.5">
              {roles.map((role) => (
                <RoleOption
                  key={role.id}
                  label={optionLabel(role, currentRoleId)}
                  isSelected={role.id === value}
                  onChoose={() => choose(role)}
                />
              ))}
            </div>
            <div ref={endRef} aria-hidden className="h-px" />
            <PickerStatus
              pages={pages}
              search={search}
              isEmpty={roles.length === 0}
              hasMore={Boolean(hasNextPage)}
              onLoadMore={() => void fetchNextPage()}
            />
          </div>
        </div>
      ) : null}

      {message ? (
        <FieldMessage id={messageId} tone={error ? 'error' : 'neutral'}>
          {message}
        </FieldMessage>
      ) : null}
    </div>
  );
}

function RoleOption({
  label,
  isSelected,
  onChoose,
}: {
  label: string;
  isSelected: boolean;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      onClick={onChoose}
      className={cn(
        'flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-body-md text-fg transition-colors duration-150 ease-ui-out',
        'hover:bg-subtle focus-visible:bg-subtle focus-visible:outline-none aria-selected:font-medium',
      )}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {isSelected ? <Check aria-hidden className="size-4 shrink-0 text-icon-strong" /> : null}
    </button>
  );
}

function PickerStatus({
  pages,
  search,
  isEmpty,
  hasMore,
  onLoadMore,
}: {
  pages: ReturnType<typeof useRolePickerPages>;
  search: string;
  isEmpty: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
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
        <Button variant="secondary" className="h-9" onClick={() => void pages.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (pages.isFetchingNextPage) return note('Loading more roles…');
  if (hasMore) {
    return (
      <div className="px-1 pt-1">
        <Button variant="secondary" fullWidth className="h-9" onClick={onLoadMore}>
          Load more roles
        </Button>
      </div>
    );
  }
  if (isEmpty) return note(search ? `No roles match “${search}”.` : 'There are no other roles.');
  return null;
}
