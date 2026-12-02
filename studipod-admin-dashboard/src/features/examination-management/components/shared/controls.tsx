'use client';

import { Check, ChevronDown, MoreHorizontal, Search, type LucideIcon } from 'lucide-react';
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';

import { FieldMessage } from '@/components/ui/text-field';
import { cn } from '@/lib/utils';

import { matchesQuery } from '../../lib/format';
import { MENU_ITEM_CLASS, Popover } from './popover';

export type TabItem<K extends string> = { key: K; label: string; count?: number };

/**
 * Segmented tabs ("All · 46 | Live · 44 | Hidden · 2"). The white pill slides
 * to the selected tab; reduced motion makes it jump.
 */
export function SegmentedTabs<K extends string>({
  tabs,
  value,
  onChange,
  label,
  className,
}: {
  tabs: ReadonlyArray<TabItem<K>>;
  value: K;
  onChange: (key: K) => void;
  label: string;
  className?: string;
}) {
  const listRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const selected = listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!selected) return;
    setIndicator({ left: selected.offsetLeft, width: selected.offsetWidth });
  }, [value, tabs]);

  const focusTab = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.key);
    listRef.current?.querySelector<HTMLElement>(`[data-tab="${next.key}"]`)?.focus();
  };

  return (
    <div className={cn('max-w-full overflow-x-auto', className)}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className="relative inline-flex min-w-max gap-0.5 rounded-lg bg-subtle p-1"
      >
        {indicator ? (
          <span
            aria-hidden
            className="absolute top-1 bottom-1 rounded-md bg-surface shadow-elevation-xs transition-[left,width] duration-200 ease-ui-out"
            style={{ left: indicator.left, width: indicator.width }}
          />
        ) : null}
        {tabs.map((tab, index) => {
          const isSelected = tab.key === value;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              data-tab={tab.key}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight') focusTab(index + 1);
                if (event.key === 'ArrowLeft') focusTab(index - 1);
              }}
              className={cn(
                'relative h-8 rounded-md px-3 text-body-md whitespace-nowrap transition-colors',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isSelected ? 'font-medium text-fg' : 'text-fg-secondary hover:text-fg',
                !indicator && isSelected && 'bg-surface shadow-elevation-xs',
              )}
            >
              {tab.count === undefined ? tab.label : `${tab.label} · ${tab.count}`}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Search box in a card toolbar. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  label: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        'flex h-10 min-w-0 items-center gap-2 rounded-md border border-line bg-surface px-3 transition-[border-color,box-shadow]',
        'focus-within:border-focus focus-within:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
        className,
      )}
    >
      <Search aria-hidden className="size-[18px] shrink-0 text-icon" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary [&::-webkit-search-cancel-button]:hidden"
      />
    </label>
  );
}

export type FilterOption = { value: string; label: string; leading?: ReactNode };

const SEARCHABLE_FROM = 10;

/** Toolbar button that opens a single-choice list ("All countries"). Long lists get a search box. */
export function FilterMenu({
  label,
  options,
  value,
  onChange,
  className,
}: {
  label: string;
  options: ReadonlyArray<FilterOption>;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}) {
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value);
  const visible = options.filter((option) => matchesQuery(query, option.label));

  return (
    <Popover
      label={label}
      width={260}
      triggerClassName={cn(
        'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-body-md font-medium whitespace-nowrap text-fg',
        'hover:bg-action-secondary-hover focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
      triggerContent={
        <>
          <span className="sr-only">{`${label}: `}</span>
          {selected?.label ?? label}
        </>
      }
    >
      {options.length >= SEARCHABLE_FROM ? (
        <div className="p-1 pb-2">
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search"
            label={`Search ${label.toLowerCase()}`}
            className="h-9"
          />
        </div>
      ) : null}
      {visible.map((option) => (
        <button
          key={option.value}
          type="button"
          role="menuitemradio"
          aria-checked={option.value === value}
          onClick={() => {
            onChange(option.value);
            setQuery('');
          }}
          className={MENU_ITEM_CLASS}
        >
          {option.leading}
          <span className="min-w-0 flex-1 truncate">{option.label}</span>
          {option.value === value ? (
            <Check aria-hidden className="size-4 shrink-0 text-icon-brand" />
          ) : null}
        </button>
      ))}
      {visible.length === 0 ? (
        <p className="px-3 py-2 text-body-sm text-fg-secondary">Nothing matches.</p>
      ) : null}
    </Popover>
  );
}

export type RowAction = {
  key: string;
  label: string;
  icon: LucideIcon;
  tone?: 'danger';
  onSelect: () => void;
};

/** The ⋯ button at the end of a row. */
export function RowMenu({
  itemName,
  actions,
}: {
  itemName: string;
  actions: ReadonlyArray<RowAction>;
}) {
  if (actions.length === 0) return null;
  return (
    <Popover
      label={`Actions for ${itemName}`}
      width={240}
      triggerLabel={`Actions for ${itemName}`}
      triggerClassName="grid size-8 shrink-0 place-items-center rounded-md text-icon transition-colors hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
      triggerContent={<MoreHorizontal aria-hidden className="size-[18px]" />}
    >
      {actions.map(({ key, label, icon: Icon, tone, onSelect }) => (
        <button
          key={key}
          type="button"
          role="menuitem"
          onClick={onSelect}
          className={cn(MENU_ITEM_CLASS, tone === 'danger' && 'text-danger-fg')}
        >
          <Icon
            aria-hidden
            className={cn(
              'size-4 shrink-0',
              tone === 'danger' ? 'text-icon-danger' : 'text-icon-strong',
            )}
          />
          {label}
        </button>
      ))}
    </Popover>
  );
}

/** On/off switch with a label and an explanation. */
export function SwitchField({
  checked,
  onChange,
  label,
  description,
  disabled,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}) {
  const labelId = useId();
  const descriptionId = useId();
  return (
    <div className="flex items-center gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p id={labelId} className="text-body-md font-medium text-fg">
          {label}
        </p>
        {description ? (
          <p id={descriptionId} className="text-caption text-fg-secondary">
            {description}
          </p>
        ) : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descriptionId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-6 w-10 shrink-0 items-center rounded-full transition-colors duration-200 ease-ui-out',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50',
          checked ? 'bg-action' : 'bg-line-strong',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-5 rounded-full bg-white shadow-elevation-xs transition-transform duration-200 ease-ui-out',
            checked ? 'translate-x-[18px]' : 'translate-x-0.5',
          )}
        />
      </button>
    </div>
  );
}

type SelectFieldProps = Omit<ComponentProps<'select'>, 'onChange'> & {
  label: string;
  options: ReadonlyArray<{ value: string; label: string }>;
  onChange: (value: string) => void;
  placeholder?: string;
  helper?: ReactNode;
  error?: ReactNode;
};

/** Labelled native select styled like the text fields. */
export function SelectField({
  label,
  options,
  onChange,
  placeholder,
  helper,
  error,
  id,
  className,
  ...props
}: SelectFieldProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const messageId = `${selectId}-message`;
  const message = error ?? helper;
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <label htmlFor={selectId} className="text-body-md font-medium text-fg">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          onChange={(event) => onChange(event.target.value)}
          className={cn(
            'h-10 w-full appearance-none rounded-md border bg-surface pr-10 pl-3 text-body-md text-fg transition-[border-color,box-shadow] outline-none',
            error
              ? 'border-danger'
              : 'border-line focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
            'disabled:cursor-not-allowed disabled:bg-subtle disabled:text-fg-disabled',
          )}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled>
              {placeholder}
            </option>
          ) : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-[18px] -translate-y-1/2 text-icon"
        />
      </div>
      {message ? (
        <FieldMessage id={messageId} tone={error ? 'error' : 'neutral'}>
          {message}
        </FieldMessage>
      ) : null}
    </div>
  );
}

/** Labelled multi-line text field. */
export function TextAreaField({
  label,
  helper,
  className,
  id,
  ...props
}: ComponentProps<'textarea'> & { label: string; helper?: ReactNode }) {
  const generatedId = useId();
  const areaId = id ?? generatedId;
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <label htmlFor={areaId} className="text-body-md font-medium text-fg">
        {label}
      </label>
      <textarea
        id={areaId}
        aria-describedby={helper ? `${areaId}-message` : undefined}
        rows={4}
        className="w-full resize-y rounded-md border border-line bg-surface px-3 py-2 text-body-md text-fg outline-none placeholder:text-fg-tertiary focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]"
        {...props}
      />
      {helper ? (
        <FieldMessage id={`${areaId}-message`} tone="neutral">
          {helper}
        </FieldMessage>
      ) : null}
    </div>
  );
}
