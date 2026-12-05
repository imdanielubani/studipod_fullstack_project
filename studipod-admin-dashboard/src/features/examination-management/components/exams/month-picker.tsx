'use client';

import { useId } from 'react';

import { cn } from '@/lib/utils';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

type MonthPickerProps = {
  /** Chosen months, 1-12. */
  value: ReadonlyArray<number>;
  onChange: (months: number[]) => void;
};

/** "Usually sat in": twelve toggles. All twelve reads as all year; none as not stated. */
export function MonthPicker({ value, onChange }: MonthPickerProps) {
  const labelId = useId();
  const chosen = new Set(value);
  const toggle = (month: number) =>
    onChange(
      chosen.has(month)
        ? value.filter((item) => item !== month)
        : [...value, month].sort((a, b) => a - b),
    );
  const isAllYear = chosen.size === 12;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <span id={labelId} className="text-body-md font-medium text-fg">
          Usually sat in (optional)
        </span>
        <button
          type="button"
          onClick={() => onChange(isAllYear ? [] : MONTHS.map((_, index) => index + 1))}
          className="rounded-sm text-body-sm font-medium text-brand hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {isAllYear ? 'Clear' : 'All year'}
        </button>
      </div>
      <div
        role="group"
        aria-labelledby={labelId}
        className="grid grid-cols-6 gap-2 sm:grid-cols-12"
      >
        {MONTHS.map((short, index) => {
          const month = index + 1;
          const isOn = chosen.has(month);
          return (
            <button
              key={short}
              type="button"
              aria-pressed={isOn}
              aria-label={FULL_MONTHS[index]}
              onClick={() => toggle(month)}
              className={cn(
                'h-9 rounded-md border text-body-sm font-medium transition-[background-color,border-color,color] duration-150 ease-out motion-reduce:transition-none',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isOn
                  ? 'border-brand bg-brand-soft text-brand'
                  : 'border-line-strong bg-surface text-fg-secondary hover:bg-subtle',
              )}
            >
              {short}
            </button>
          );
        })}
      </div>
      <p className="text-body-sm text-fg-tertiary">
        Shown on the exam’s directory page. Leave empty when it isn’t fixed.
      </p>
    </div>
  );
}
