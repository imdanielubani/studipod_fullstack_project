'use client';

import { useId, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

type SwitchProps = {
  label: ReactNode;
  /** Grey line under the label, e.g. what the setting shows ("Medical doctor"). */
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
};

/**
 * Switch row (design Switch): label on the left (with an optional grey description under
 * it), a 40×24 track on the right. On is brand blue with the white knob to the right; the
 * knob slides (160ms, strong ease-out).
 */
export function Switch({ label, description, checked, onChange, disabled = false }: SwitchProps) {
  const id = useId();
  const descriptionId = `${id}-description`;
  return (
    <div className="flex items-center gap-4">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <label
          htmlFor={id}
          className={cn(
            'text-body-md font-medium text-fg',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer',
          )}
        >
          {label}
        </label>
        {description ? (
          <p id={descriptionId} className="text-body-sm text-fg-secondary">
            {description}
          </p>
        ) : null}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descriptionId : undefined}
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
