'use client';

import { ChevronDown, MoreHorizontal, Search, type LucideIcon } from 'lucide-react';
import {
  useEffect,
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

export type TabItem<K extends string> = {
  key: K;
  label: string;
  count?: number;
  /** Shorter label on tablets and phones ("Regions" for "Regions & time zones"). */
  compactLabel?: string;
  /** Phones show the label without the count. */
  hideCountOnPhone?: boolean;
};

const withCount = (label: string, count: number | undefined) =>
  count === undefined ? label : `${label} · ${count.toLocaleString('en-GB')}`;

function TabLabel<K extends string>({ tab }: { tab: TabItem<K> }) {
  const full = withCount(tab.label, tab.count);
  const compact = withCount(tab.compactLabel ?? tab.label, tab.count);
  const phone = tab.hideCountOnPhone ? (tab.compactLabel ?? tab.label) : compact;
  if (full === compact && compact === phone) return full;
  return (
    <>
      <span className="max-lg:hidden">{full}</span>
      <span className="max-md:hidden lg:hidden">{compact}</span>
      <span className="md:hidden">{phone}</span>
    </>
  );
}

/**
 * Segmented tabs ("All · 46 | Live · 44 | Hidden · 2"). The track spans the
 * toolbar on tablets and phones. The white pill slides to the selected tab;
 * reduced motion makes it jump.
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

  // Labels change length between breakpoints; follow the selected tab.
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(() => {
      const selected = list.querySelector<HTMLElement>('[aria-selected="true"]');
      if (selected) setIndicator({ left: selected.offsetLeft, width: selected.offsetWidth });
    });
    list.querySelectorAll('[role="tab"]').forEach((tab) => observer.observe(tab));
    return () => observer.disconnect();
  }, [tabs]);

  const focusTab = (index: number) => {
    const next = tabs[(index + tabs.length) % tabs.length];
    if (!next) return;
    onChange(next.key);
    listRef.current?.querySelector<HTMLElement>(`[data-tab="${next.key}"]`)?.focus();
  };

  return (
    <div className={cn('w-full max-w-full overflow-x-auto lg:w-auto', className)}>
      <div
        ref={listRef}
        role="tablist"
        aria-label={label}
        className="relative flex w-full min-w-max gap-1 rounded-lg bg-subtle p-1 lg:inline-flex lg:w-auto"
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
              // Labels shorten on small screens; the name stays the full one.
              aria-label={withCount(tab.label, tab.count)}
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(tab.key)}
              onKeyDown={(event) => {
                if (event.key === 'ArrowRight') focusTab(index + 1);
                if (event.key === 'ArrowLeft') focusTab(index - 1);
              }}
              className={cn(
                'relative h-8 shrink-0 rounded-md px-3 text-body-md font-medium whitespace-nowrap transition-colors',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isSelected ? 'text-fg' : 'text-fg-secondary hover:text-fg',
                !indicator && isSelected && 'bg-surface shadow-elevation-xs',
              )}
            >
              <TabLabel tab={tab} />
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
        'flex h-9 min-w-0 items-center gap-2 rounded-md border border-line bg-surface pr-2 pl-3 transition-[border-color,box-shadow]',
        'focus-within:border-focus focus-within:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
        className,
      )}
    >
      <Search aria-hidden className="size-4 shrink-0 text-icon" />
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

export type FilterOption = {
  value: string;
  label: string;
  /** Count after a middle dot in the list ("United Kingdom · 14"). */
  count?: number | string;
  leading?: ReactNode;
};

/** Lists longer than the designed ones (about ten options) get a search box. */
const SEARCHABLE_FROM = 16;

/** The toolbar filter button ("All countries"), shared by filters with their own panel. */
export const FILTER_TRIGGER_CLASS = cn(
  'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md border border-line-strong bg-surface px-4 text-body-md font-medium whitespace-nowrap text-fg',
  'hover:bg-action-secondary-hover focus-visible:shadow-focus focus-visible:outline-none',
);

/**
 * Toolbar button that opens a single-choice list ("All countries"). The chosen
 * option is shaded. Phones show `phoneLabel` on the button ("Country").
 */
export function FilterMenu({
  label,
  options,
  value,
  onChange,
  width = 232,
  phoneLabel,
  className,
}: {
  label: string;
  options: ReadonlyArray<FilterOption>;
  value: string;
  onChange: (value: string) => void;
  /** Panel width in px. */
  width?: number;
  phoneLabel?: string;
  className?: string;
}) {
  const [query, setQuery] = useState('');
  const selected = options.find((option) => option.value === value);
  const visible = options.filter((option) => matchesQuery(query, option.label));

  return (
    <Popover
      label={label}
      width={width}
      gap={6}
      triggerClassName={cn(FILTER_TRIGGER_CLASS, className)}
      triggerContent={
        <>
          <span className="sr-only">{`${label}: `}</span>
          {phoneLabel ? (
            <>
              <span className="max-md:hidden">{selected?.label ?? label}</span>
              <span className="md:hidden">{phoneLabel}</span>
            </>
          ) : (
            (selected?.label ?? label)
          )}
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
          className={cn(MENU_ITEM_CLASS, 'aria-checked:bg-subtle')}
        >
          {option.leading}
          <span className="min-w-0 flex-1 truncate">
            {option.count === undefined ? option.label : `${option.label} · ${option.count}`}
          </span>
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
  width = 232,
}: {
  itemName: string;
  actions: ReadonlyArray<RowAction>;
  /** Panel width in px. */
  width?: number;
}) {
  if (actions.length === 0) return null;
  return (
    <Popover
      label={`Actions for ${itemName}`}
      width={width}
      alignInset={7}
      triggerLabel={`Actions for ${itemName}`}
      // The 18px icon sits flush with the row's right edge, as designed.
      triggerClassName="-my-[7px] -mr-[7px] grid size-8 shrink-0 place-items-center rounded-md text-icon transition-colors hover:bg-subtle hover:text-icon-strong focus-visible:shadow-focus focus-visible:outline-none"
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
              'size-[18px] shrink-0',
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
  description?: ReactNode;
  disabled?: boolean;
}) {
  const labelId = useId();
  const descriptionId = useId();
  return (
    <div className="flex items-center gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p id={labelId} className="text-body-sm font-medium text-fg">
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
          'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-200 ease-ui-out',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-50',
          checked ? 'bg-action' : 'bg-line-strong',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-4 rounded-full bg-white shadow-elevation-xs transition-transform duration-200 ease-ui-out',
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
            // The placeholder option shows in the quieter placeholder colour.
            placeholder && !props.value && 'text-fg-tertiary',
            error
              ? 'border-danger'
              : 'border-line-strong focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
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
            <option key={option.value} value={option.value} className="text-fg">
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
  error,
  className,
  id,
  ...props
}: ComponentProps<'textarea'> & { label: string; helper?: ReactNode; error?: ReactNode }) {
  const generatedId = useId();
  const areaId = id ?? generatedId;
  const message = error ?? helper;
  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <label htmlFor={areaId} className="text-body-md font-medium text-fg">
        {label}
      </label>
      <textarea
        id={areaId}
        aria-invalid={error ? true : undefined}
        aria-describedby={message ? `${areaId}-message` : undefined}
        rows={4}
        className={cn(
          'w-full resize-none rounded-md border bg-surface px-3 py-2 text-body-md text-fg outline-none placeholder:text-fg-tertiary',
          error
            ? 'border-danger'
            : 'border-line focus:border-focus focus:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
        )}
        {...props}
      />
      {message ? (
        <FieldMessage id={`${areaId}-message`} tone={error ? 'error' : 'neutral'}>
          {message}
        </FieldMessage>
      ) : null}
    </div>
  );
}
