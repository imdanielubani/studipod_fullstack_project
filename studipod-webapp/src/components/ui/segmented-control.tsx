'use client';

import { useId } from 'react';

import { cn } from '@/lib/utilities/cn';

export type SegmentOption<T extends string> = { value: T; label: string };

type SegmentedControlProps<T extends string> = {
  /** Accessible name of the group (usually the visible label's id is better: `labelledBy`). */
  labelledBy?: string;
  label?: string;
  name?: string;
  options: readonly SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  /** `md`: 36px items (40 on phones), radius 12 track. */
  className?: string;
};

/**
 * Segmented control (design Segmented): a subtle track with equal options; the chosen one is
 * a white raised pill. The pill slides between options (220ms, ease-in-out: it moves on
 * screen) instead of jumping. Native radios underneath give arrow keys and semantics.
 */
export function SegmentedControl<T extends string>({
  labelledBy,
  label,
  name,
  options,
  value,
  onChange,
  disabled = false,
  className,
}: SegmentedControlProps<T>) {
  const generatedName = useId();
  const groupName = name ?? generatedName;
  const selectedIndex = options.findIndex((option) => option.value === value);
  // No highlight until something is chosen (an unanswered question shows no answer).
  const hasSelection = selectedIndex >= 0;
  const index = Math.max(0, selectedIndex);
  const count = options.length;

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-label={labelledBy ? undefined : label}
      className={cn('relative flex gap-1 rounded-lg bg-subtle p-1', className)}
    >
      <span
        aria-hidden
        className={cn(
          'absolute inset-y-1 left-1 rounded-md bg-surface shadow-elevation-xs transition-[transform,opacity] duration-220 ease-in-out',
          !hasSelection && 'opacity-0',
        )}
        style={{
          width: `calc((100% - 8px - ${(count - 1) * 4}px) / ${count})`,
          transform: `translateX(calc(${index} * (100% + 4px)))`,
        }}
      />
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              'relative z-10 flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-md px-1 text-body-md font-medium whitespace-nowrap md:h-9',
              'transition-colors duration-150 ease-out has-focus-visible:shadow-focus',
              isSelected ? 'text-fg' : 'text-fg-secondary hover:text-fg',
              disabled && 'cursor-not-allowed opacity-60',
            )}
          >
            <input
              type="radio"
              name={groupName}
              value={option.value}
              checked={isSelected}
              disabled={disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
