'use client';

import { useId, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type SwitchProps = {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

/**
 * Switch row (design Switch): label on the left, a 40×24 track on the right. On is brand
 * blue with the white knob to the right; the knob slides (160ms, strong ease-out).
 */
export function Switch({ label, checked, onChange, disabled = false }: SwitchProps) {
  const id = useId();
  return (
    <div className="flex items-center gap-4">
      <label
        htmlFor={id}
        className="min-w-0 flex-1 cursor-pointer text-body-md font-medium text-fg"
      >
        {label}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-10 shrink-0 cursor-pointer rounded-full transition-colors duration-160 ease-out',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
          checked ? 'bg-action-primary' : 'bg-line-strong',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-elevation-xs transition-transform duration-160 ease-out',
            checked && 'translate-x-4',
          )}
        />
      </button>
    </div>
  );
}
