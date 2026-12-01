'use client';

import Image from 'next/image';
import { useId, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

import { FieldMessage } from './field-message';

type CheckboxProps = Omit<ComponentProps<'input'>, 'type' | 'children'> & {
  label: ReactNode;
  error?: ReactNode;
  /** Label text style; the design uses 13/18 for consent and 14/20 elsewhere. */
  labelClassName?: string;
};

/**
 * 18px checkbox from the design: brand fill with a white check when ticked, white with a
 * danger border when invalid, subtle fill with a grey check when disabled. A real
 * checkbox input sits on top, so keyboard, forms and screen readers work natively.
 */
export function Checkbox({
  label,
  error,
  labelClassName,
  id,
  className,
  checked,
  disabled,
  'aria-describedby': describedBy,
  ...inputProps
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const invalid = Boolean(error);
  const checkIcon = disabled
    ? '/icons/ui/check-14-disabled.svg'
    : '/icons/ui/check-14-on-brand.svg';

  return (
    <div className={cn('flex w-full flex-col gap-1', className)}>
      <div className="flex w-full items-start gap-2">
        <span className="relative mt-px grid size-[18px] shrink-0 place-items-center">
          <input
            id={inputId}
            type="checkbox"
            checked={checked}
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={
              [invalid ? messageId : null, describedBy ?? null].filter(Boolean).join(' ') ||
              undefined
            }
            className="peer absolute inset-0 z-10 m-0 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
            {...inputProps}
          />
          <span
            aria-hidden
            className={cn(
              'grid size-[18px] place-items-center rounded-xs border transition-colors',
              'peer-focus-visible:shadow-focus',
              disabled
                ? 'border-transparent bg-subtle'
                : invalid
                  ? 'border-danger bg-surface peer-checked:border-transparent peer-checked:bg-action-primary'
                  : 'border-line-strong bg-surface peer-checked:border-transparent peer-checked:bg-action-primary',
              '[&>img]:invisible peer-checked:[&>img]:visible',
            )}
          >
            <Image src={checkIcon} alt="" width={14} height={14} unoptimized className="size-3.5" />
          </span>
        </span>
        <label
          htmlFor={inputId}
          className={cn(
            'min-w-0 flex-1 cursor-pointer text-body-sm',
            disabled ? 'cursor-not-allowed text-fg-disabled' : 'text-fg-secondary',
            labelClassName,
          )}
        >
          {label}
        </label>
      </div>
      {error ? <FieldMessage id={messageId}>{error}</FieldMessage> : null}
    </div>
  );
}
