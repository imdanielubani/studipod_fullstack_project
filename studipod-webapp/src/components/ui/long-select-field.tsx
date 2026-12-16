'use client';

import { useState, type ComponentProps, type ReactNode } from 'react';

import { SelectField, type SelectOption } from '@/components/ui/select-field';
import { optionWindow } from '@/lib/utilities/option-window';

type SelectFieldProps = ComponentProps<typeof SelectField>;

type LongSelectFieldProps = Omit<
  SelectFieldProps,
  'search' | 'onQueryChange' | 'selectedOption' | 'listFooter' | 'options'
> & {
  options: readonly SelectOption[];
  /** Always first while the search leaves them in ("All my exams"). */
  pinned?: readonly SelectOption[];
  searchPlaceholder: string;
  /** "Type to find 280 more exams". */
  moreLabel: (count: number) => string;
  /** With more options than this, the list gets a search row. */
  searchFrom?: number;
  /** Options listed at once; searching reaches the rest. */
  listed?: number;
  renderNoResults?: (query: string, close: () => void) => ReactNode;
};

const SEARCH_FROM = 8;
const LISTED = 50;

/**
 * A select for lists that can be long (a candidate may prepare for up to 1000 exams): short
 * lists stay plain; longer ones get a search row and list at most `listed` options, with a
 * line saying how many more a search can find. Never renders the whole list at once.
 */
export function LongSelectField({
  options,
  pinned = [],
  searchPlaceholder,
  moreLabel,
  searchFrom = SEARCH_FROM,
  listed = LISTED,
  renderNoResults,
  value,
  ...fieldProps
}: LongSelectFieldProps) {
  const [query, setQuery] = useState('');
  if (options.length <= searchFrom) {
    return <SelectField {...fieldProps} value={value} options={[...pinned, ...options]} />;
  }
  const window = optionWindow(options, query, listed);
  const pinnedShown = optionWindow(pinned, query, pinned.length).options;
  return (
    <SelectField
      {...fieldProps}
      value={value}
      search="panel"
      searchPlaceholder={searchPlaceholder}
      onQueryChange={setQuery}
      options={[...pinnedShown, ...window.options]}
      selectedOption={[...pinned, ...options].find((option) => option.value === value)}
      listFooter={
        window.hidden > 0 ? (
          <p className="animate-fade-in px-3 py-2 text-caption text-fg-tertiary">
            {moreLabel(window.hidden)}
          </p>
        ) : null
      }
      renderNoResults={renderNoResults}
    />
  );
}
