'use client';

import type { KeyboardEvent } from 'react';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

type ChoiceChipsProps<TValue extends string> = {
  labelledBy: string;
  options: readonly { value: TValue; label: string }[];
  value: TValue | null;
  onChange: (value: TValue) => void;
};

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };

/**
 * One choice from a few chips (a cancellation reason, a free time): a radio group whose chosen
 * chip is blue with a tick. Arrow keys move and choose, as in any radio group.
 */
export function ChoiceChips<TValue extends string>({
  labelledBy,
  options,
  value,
  onChange,
}: ChoiceChipsProps<TValue>) {
  const focusIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const move = MOVES[event.key];
    if (move === undefined) return;
    event.preventDefault();
    const next = options[(focusIndex + move + options.length) % options.length];
    if (!next) return;
    onChange(next.value);
    const group = event.currentTarget;
    requestAnimationFrame(() =>
      group.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus(),
    );
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="flex flex-wrap gap-2"
    >
      {options.map((option, index) => {
        const isChosen = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={isChosen}
            data-value={option.value}
            tabIndex={index === focusIndex ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-body-sm font-medium md:h-9',
              'transition-[background-color,border-color,color] duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
              isChosen
                ? 'border-focus bg-brand-soft text-info-fg'
                : 'border-line-strong bg-surface text-fg hover:bg-subtle',
            )}
          >
            {isChosen ? <ShellIcon name="check" size={14} className="animate-pop" /> : null}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
