'use client';

import Image from 'next/image';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';

import { Dialog } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

export type SelectOption = {
  value: string;
  label: string;
  /** Shorter label for the closed field on phones, e.g. "Postgraduate degree". */
  shortLabel?: string;
  /** Grey text on the right of the row, e.g. a group ("Health") or a timezone. */
  meta?: string;
};

type SearchMode =
  /** A plain list. */
  | 'none'
  /** A search row at the top of the list (Profession, Region). */
  | 'panel'
  /** The field itself becomes the search box when focused (Exam). */
  | 'inline';

type SelectFieldProps = {
  label: string;
  /** Right of the label, e.g. "Optional". */
  hint?: string;
  /** Interactive content right of the label, e.g. a "Remove" link. */
  labelAside?: ReactNode;
  /** `filled`: subtle grey field (most selects). `outline`: white with a strong border (Region). */
  appearance?: 'filled' | 'outline';
  placeholder: string;
  options: readonly SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  /** Title of the bottom sheet (or centred popup) on phones. */
  sheetTitle: string;
  /** Phones: list the options in a centred popup instead of the bottom sheet. */
  isCentredOnPhone?: boolean;
  closeLabel: string;
  search?: SearchMode;
  searchPlaceholder?: string;
  /**
   * Called as the candidate types. When given, the parent supplies `options` for the query
   * (a server-side catalogue); otherwise options are filtered here by label.
   */
  onQueryChange?: (query: string) => void;
  /**
   * The chosen option when `options` may leave it out (a parent showing only part of a long
   * list), so the field still shows its name.
   */
  selectedOption?: SelectOption;
  /** Under the list while more options than shown match: "Type to find 280 more". */
  listFooter?: ReactNode;
  /**
   * Shown instead of the list when a search finds nothing. `close` shuts the list without
   * returning focus to the field (for an action that opens something else).
   */
  renderNoResults?: (query: string, close: () => void) => ReactNode;
  disabled?: boolean;
  error?: ReactNode;
  isInvalid?: boolean;
  id?: string;
  className?: string;
  /** Used by react-hook-form to focus the field after a failed submit. */
  triggerRef?: RefObject<HTMLButtonElement | HTMLInputElement | null>;
};

const CHEVRON = '/icons/onboarding/chevron-down-18-default.svg';

function matches(option: SelectOption, query: string): boolean {
  return option.label.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
}

/**
 * Select from the design system (Select/*): a 44px field (48px on phones) that opens a list.
 * Tablet and desktop: a popover 6px below the field (radius 12, 8px padding, 34px rows, a
 * brand tick on the chosen row) that grows in from 97% (150ms). Phones: a bottom sheet with
 * 42px rows. Optional search, either as a row at the top of the list or in the field itself.
 * Keyboard: arrows move, Enter chooses, Escape closes and returns focus to the field.
 */
export function SelectField({
  label,
  hint,
  labelAside,
  appearance = 'filled',
  placeholder,
  options,
  value,
  onChange,
  sheetTitle,
  isCentredOnPhone = false,
  closeLabel,
  search = 'none',
  searchPlaceholder,
  onQueryChange,
  selectedOption,
  listFooter,
  renderNoResults,
  disabled = false,
  error,
  isInvalid = false,
  id,
  className,
  triggerRef,
}: SelectFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const labelId = `${fieldId}-label`;
  const listId = `${fieldId}-list`;
  const messageId = `${fieldId}-message`;
  const isWide = useMediaQuery(TABLET_UP);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected =
    options.find((option) => option.value === value) ??
    (selectedOption && selectedOption.value === value ? selectedOption : null);
  const visible =
    search !== 'none' && query.trim() && !onQueryChange
      ? options.filter((option) => matches(option, query))
      : options;
  const invalid = isInvalid || Boolean(error);
  const isInline = search === 'inline' && isWide;

  const updateQuery = (next: string) => {
    setQuery(next);
    setActiveIndex(0);
    onQueryChange?.(next);
  };

  const open = () => {
    if (disabled) return;
    const chosen = visible.findIndex((option) => option.value === value);
    setActiveIndex(Math.max(0, chosen));
    setIsOpen(true);
  };

  const close = (returnFocus = true) => {
    setIsOpen(false);
    if (query) updateQuery('');
    if (returnFocus) focusWithoutKeyboard((isInline ? inputRef : buttonRef).current);
  };

  /** Shuts the list for an action that opens something else (focus goes there instead). */
  const closeForAction = () => {
    setIsOpen(false);
    if (query) updateQuery('');
  };

  const choose = (option: SelectOption) => {
    onChange(option.value);
    close();
  };

  // Close the popover on a click outside it (tablet and desktop).
  useEffect(() => {
    if (!isOpen || !isWide) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
        onQueryChange?.('');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [isOpen, isWide, onQueryChange]);

  // Move focus into the list (or its search row) when it opens.
  useEffect(() => {
    if (!isOpen || isInline) return;
    // Touch screens: the list takes focus, so the keyboard waits for a tap on the search.
    const hasSearch = search === 'panel' || search === 'inline';
    if (!hasSearch || !focusWithoutKeyboard(searchRef.current)) listRef.current?.focus();
  }, [isOpen, isInline, search]);

  // Keep the highlighted row in view.
  useEffect(() => {
    if (!isOpen) return;
    listRef.current
      ?.querySelector(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  const onListKeyDown = (event: KeyboardEvent) => {
    const last = visible.length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (!isOpen) open();
        else setActiveIndex((index) => Math.min(last, index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        setActiveIndex((index) => Math.max(0, index - 1));
        break;
      case 'Home':
        if (event.currentTarget instanceof HTMLInputElement) break;
        event.preventDefault();
        setActiveIndex(0);
        break;
      case 'End':
        if (event.currentTarget instanceof HTMLInputElement) break;
        event.preventDefault();
        setActiveIndex(last);
        break;
      case 'Enter': {
        // Never let Enter reach the step form while the list is open, even with no match.
        if (!isOpen) break;
        event.preventDefault();
        const option = visible[activeIndex];
        if (option) choose(option);
        break;
      }
      case 'Escape':
        if (isOpen) {
          event.preventDefault();
          event.stopPropagation();
          close();
        }
        break;
      case 'Tab':
        if (isOpen && isWide) close(false);
        break;
      default:
    }
  };

  const activeId = isOpen && visible[activeIndex] ? `${listId}-${activeIndex}` : undefined;
  const describedBy = error ? messageId : undefined;
  const displayLabel = selected ? (!isWide && selected.shortLabel) || selected.label : null;
  const showNoResults = Boolean(query.trim()) && visible.length === 0 && renderNoResults;

  const list = (
    <OptionList
      id={listId}
      labelledBy={labelId}
      listRef={listRef}
      options={visible}
      value={value}
      activeIndex={activeIndex}
      onHover={setActiveIndex}
      onChoose={choose}
      onKeyDown={onListKeyDown}
      isFocusable={search === 'none'}
      activeId={activeId}
      dense={isWide}
    />
  );

  const searchRow =
    search === 'none' ? null : (
      <SearchInput
        inputRef={searchRef}
        value={query}
        onChange={updateQuery}
        placeholder={searchPlaceholder ?? ''}
        controls={listId}
        activeId={activeId}
        onKeyDown={onListKeyDown}
        size={isWide ? 'panel' : search === 'inline' ? 'sheet-focus' : 'sheet'}
      />
    );

  return (
    <div ref={rootRef} className={cn('flex w-full flex-col gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <span
          id={labelId}
          className={cn('text-body-md font-medium', disabled ? 'text-fg-tertiary' : 'text-fg')}
        >
          {label}
        </span>
        {hint ? <span className="text-caption text-fg-tertiary">{hint}</span> : null}
        {labelAside}
      </div>

      <div className="relative">
        {isInline ? (
          <div
            className={cn(
              'flex h-12 w-full items-center gap-2 rounded-md border px-4 md:h-11',
              'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
              invalid
                ? 'border-danger bg-subtle focus-within:shadow-focus-danger'
                : 'border-line bg-subtle focus-within:border-focus focus-within:bg-surface focus-within:shadow-focus',
              disabled && 'cursor-not-allowed',
            )}
          >
            <input
              ref={(node) => {
                inputRef.current = node;
                if (triggerRef) triggerRef.current = node;
              }}
              id={fieldId}
              type="text"
              role="combobox"
              aria-labelledby={labelId}
              aria-expanded={isOpen}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={activeId}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              autoComplete="off"
              spellCheck={false}
              disabled={disabled}
              placeholder={selected?.label ?? placeholder}
              value={isOpen ? query : (selected?.label ?? '')}
              onClick={open}
              onChange={(event) => {
                if (!isOpen) setIsOpen(true);
                updateQuery(event.target.value);
              }}
              onKeyDown={onListKeyDown}
              className={cn(
                'peer min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary',
                isOpen && selected && 'placeholder:text-fg',
                'disabled:cursor-not-allowed disabled:text-fg-disabled',
              )}
            />
            <Image
              src={isOpen ? '/icons/onboarding/search-18-tertiary.svg' : CHEVRON}
              alt=""
              width={18}
              height={18}
              unoptimized
              className="size-[18px] shrink-0"
            />
          </div>
        ) : (
          <button
            ref={(node) => {
              buttonRef.current = node;
              if (triggerRef) triggerRef.current = node;
            }}
            id={fieldId}
            type="button"
            aria-haspopup="listbox"
            aria-expanded={isOpen}
            aria-controls={isOpen ? listId : undefined}
            aria-labelledby={`${labelId} ${fieldId}`}
            aria-describedby={describedBy}
            disabled={disabled}
            onClick={() => (isOpen ? close() : open())}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                open();
              }
            }}
            className={cn(
              'flex h-12 w-full cursor-pointer items-center gap-2 rounded-md border px-4 text-left md:h-11',
              appearance === 'outline' && !disabled ? 'bg-surface' : 'bg-subtle',
              'transition-[border-color,box-shadow,background-color] duration-150 ease-out',
              'focus-visible:outline-none',
              invalid
                ? 'border-danger focus-visible:shadow-focus-danger'
                : cn(
                    appearance === 'outline' ? 'border-line-strong' : 'border-line',
                    'focus-visible:border-focus focus-visible:shadow-focus',
                  ),
              'disabled:cursor-not-allowed',
            )}
          >
            <span
              className={cn(
                'min-w-0 flex-1 truncate text-body-md',
                displayLabel ? 'text-fg' : disabled ? 'text-fg-disabled' : 'text-fg-tertiary',
              )}
            >
              {displayLabel ?? placeholder}
            </span>
            <Image
              src={CHEVRON}
              alt=""
              width={18}
              height={18}
              unoptimized
              className="size-[18px] shrink-0"
            />
          </button>
        )}

        {isOpen && isWide ? (
          <div
            className={cn(
              'absolute inset-x-0 top-[calc(100%+6px)] z-30 flex max-h-[400px] origin-top animate-pop flex-col gap-1 overflow-y-auto rounded-lg border border-line bg-surface p-2 [animation-duration:150ms]',
              showNoResults && search === 'inline' ? 'shadow-elevation-md' : 'shadow-elevation-lg',
            )}
          >
            {search === 'panel' ? searchRow : null}
            {showNoResults ? renderNoResults?.(query, closeForAction) : list}
            {showNoResults ? null : listFooter}
          </div>
        ) : null}
      </div>

      {error ? <FieldMessage id={messageId}>{error}</FieldMessage> : null}

      {isWide ? null : (
        <Dialog
          isSheetOnPhone={!isCentredOnPhone}
          open={isOpen}
          labelledBy={`${fieldId}-sheet-title`}
          onDismiss={() => close()}
          contentClassName={
            isCentredOnPhone
              ? 'gap-2'
              : search === 'inline'
                ? 'gap-4 pb-[max(32px,env(safe-area-inset-bottom))]'
                : 'gap-2 px-4 pb-[max(32px,env(safe-area-inset-bottom))]'
          }
        >
          <div className="flex h-7 items-center justify-between gap-3">
            <h2 id={`${fieldId}-sheet-title`} className="text-h3 font-semibold text-fg">
              {sheetTitle}
            </h2>
            {search === 'inline' ? null : (
              <button
                type="button"
                onClick={() => close()}
                aria-label={closeLabel}
                className="-m-2 grid size-9 cursor-pointer place-items-center rounded-md focus-visible:shadow-focus focus-visible:outline-none"
              >
                <Image
                  src="/icons/onboarding/x-20-tertiary.svg"
                  alt=""
                  width={20}
                  height={20}
                  unoptimized
                />
              </button>
            )}
          </div>
          {searchRow}
          <div className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto">
            {showNoResults ? renderNoResults?.(query, closeForAction) : list}
            {showNoResults ? null : listFooter}
          </div>
        </Dialog>
      )}
    </div>
  );
}

type OptionListProps = {
  id: string;
  labelledBy: string;
  listRef: RefObject<HTMLUListElement | null>;
  options: readonly SelectOption[];
  value: string | null;
  activeIndex: number;
  activeId: string | undefined;
  onHover: (index: number) => void;
  onChoose: (option: SelectOption) => void;
  onKeyDown: (event: KeyboardEvent) => void;
  /** Without a search box the list itself takes focus and handles the keys. */
  isFocusable: boolean;
  /** 34px rows in the popover, 42px in the sheet. */
  dense: boolean;
};

function OptionList({
  id,
  labelledBy,
  listRef,
  options,
  value,
  activeIndex,
  activeId,
  onHover,
  onChoose,
  onKeyDown,
  isFocusable,
  dense,
}: OptionListProps) {
  return (
    <ul
      ref={listRef}
      id={id}
      role="listbox"
      aria-labelledby={labelledBy}
      aria-activedescendant={isFocusable ? activeId : undefined}
      tabIndex={isFocusable ? -1 : undefined}
      onKeyDown={isFocusable ? onKeyDown : undefined}
      className={cn('flex flex-col outline-none', dense ? 'gap-1' : 'gap-2')}
    >
      {options.map((option, index) => {
        const isSelected = option.value === value;
        return (
          <li
            key={option.value}
            id={`${id}-${index}`}
            data-index={index}
            role="option"
            aria-selected={isSelected}
            onPointerMove={() => onHover(index)}
            onClick={() => onChoose(option)}
            className={cn(
              'flex cursor-pointer items-center gap-2 rounded-md px-3 text-body-sm text-fg',
              'transition-colors duration-100 ease-out',
              dense ? 'min-h-[34px] py-2' : 'min-h-[42px] py-3',
              index === activeIndex && 'bg-subtle',
            )}
          >
            <span className="min-w-0 flex-1">{option.label}</span>
            {option.meta ? (
              <span className="shrink-0 text-caption whitespace-nowrap text-fg-tertiary">
                {option.meta}
              </span>
            ) : null}
            {isSelected ? (
              <Image
                src="/icons/onboarding/check-16-brand.svg"
                alt=""
                width={16}
                height={16}
                unoptimized
                className="size-4 shrink-0"
              />
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

type SearchInputProps = {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  controls: string;
  activeId: string | undefined;
  onKeyDown: (event: KeyboardEvent) => void;
  /** `panel`: 40px filled row. `sheet`: 44px filled row. `sheet-focus`: 48px white field (Find your exam). */
  size: 'panel' | 'sheet' | 'sheet-focus';
};

function SearchInput({
  inputRef,
  value,
  onChange,
  placeholder,
  controls,
  activeId,
  onKeyDown,
  size,
}: SearchInputProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 rounded-md px-3',
        size === 'panel' && 'h-10 bg-subtle',
        size === 'sheet' && 'h-11 bg-subtle',
        size === 'sheet-focus' &&
          'h-12 border border-line bg-subtle focus-within:border-focus focus-within:bg-surface focus-within:shadow-focus',
      )}
    >
      <Image
        src="/icons/onboarding/search-16-tertiary.svg"
        alt=""
        width={16}
        height={16}
        unoptimized
        className="size-4 shrink-0"
      />
      <input
        ref={inputRef}
        type="search"
        role="combobox"
        aria-label={placeholder}
        aria-expanded
        aria-controls={controls}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        className={cn(
          'min-w-0 flex-1 bg-transparent text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden',
          size === 'sheet-focus' ? 'text-body-md' : 'text-body-sm',
        )}
      />
    </div>
  );
}
