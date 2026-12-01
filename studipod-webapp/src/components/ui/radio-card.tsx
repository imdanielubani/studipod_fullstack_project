'use client';

import { useId, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type RadioCardProps = {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: ReactNode;
  /** Pill beside the title, e.g. "Recommended". */
  badge?: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  /** `md`: 16px padding, 14/20 title (Study style, Visibility). `sm`: 12/8 padding, 13/18 title (timezones). */
  size?: 'md' | 'sm';
  /** Radio on the right (Study style, Visibility) or the left (timezones, home country). */
  radioSide?: 'start' | 'end';
  className?: string;
};

/**
 * Radio card (design RadioCard): white with a 1px border; selected turns brand-soft with a
 * 2px blue border and a ringed radio. The second pixel of the border is an inset shadow, so
 * the card never changes size, and the ring eases in over 150ms. A native radio underneath
 * keeps arrow-key movement and screen-reader semantics.
 */
export function RadioCard({
  name,
  value,
  checked,
  onChange,
  title,
  badge,
  description,
  disabled = false,
  size = 'md',
  radioSide = 'end',
  className,
}: RadioCardProps) {
  const id = useId();
  const radio = (
    <span
      aria-hidden
      className={cn(
        'size-5 shrink-0 rounded-full border bg-surface transition-[box-shadow,border-color] duration-150 ease-out',
        checked
          ? 'border-focus shadow-[inset_0_0_0_5px_var(--color-border-focus)]'
          : 'border-line-strong',
      )}
    />
  );

  return (
    <label
      htmlFor={id}
      className={cn(
        'relative flex cursor-pointer items-center rounded-lg border transition-[background-color,border-color,box-shadow] duration-150 ease-out',
        'has-focus-visible:shadow-focus',
        size === 'md' ? 'gap-3 p-4' : 'gap-3 px-3 py-2',
        size === 'sm' && 'rounded-md',
        checked
          ? 'border-focus bg-brand-soft shadow-[inset_0_0_0_1px_var(--color-border-focus)] has-focus-visible:shadow-[inset_0_0_0_1px_var(--color-border-focus),var(--shadow-focus)]'
          : 'border-line bg-surface',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <input
        id={id}
        type="radio"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
        className="peer sr-only"
      />
      {radioSide === 'start' ? radio : null}
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span
            className={cn('font-medium text-fg', size === 'md' ? 'text-body-md' : 'text-body-sm')}
          >
            {title}
          </span>
          {badge}
        </span>
        {description ? (
          <span
            className={cn('text-fg-secondary', size === 'md' ? 'text-body-sm' : 'text-caption')}
          >
            {description}
          </span>
        ) : null}
      </span>
      {radioSide === 'end' ? radio : null}
    </label>
  );
}
