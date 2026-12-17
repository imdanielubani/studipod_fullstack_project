'use client';

import { useId, useState, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

import { FieldMessage } from './field-message';

type TextFieldProps = Omit<ComponentProps<'input'>, 'size'> & {
  label: ReactNode;
  /** Content to the right of the label (for example "Forgot password?"). */
  labelAside?: ReactNode;
  /** Element inside the field before the input (for example a card icon). */
  leading?: ReactNode;
  /** Element inside the field after the input (for example the "Show" toggle). */
  trailing?: ReactNode;
  /** Error under the field; also marks it invalid. */
  error?: ReactNode;
  /** Marks the field invalid without a message (the message is shown elsewhere). */
  isInvalid?: boolean;
  /** Extra content under the field, such as password rules. */
  footer?: ReactNode;
  /** `filled`: subtle grey field (most forms). `outline`: white with a strong border (Settings). */
  appearance?: 'filled' | 'outline';
};

/**
 * Labelled input from the design system: 44px (48px on phones), subtle fill (or white with a
 * strong border, `outline`), 1px border, radius 8. Invalid fields get the danger border; disabled fields dim label and value.
 */
export function TextField({
  label,
  labelAside,
  leading,
  trailing,
  error,
  isInvalid = false,
  footer,
  appearance = 'filled',
  id,
  className,
  disabled,
  'aria-describedby': describedBy,
  ...inputProps
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const invalid = isInvalid || Boolean(error);
  const describedByIds = [error ? messageId : null, describedBy ?? null].filter(Boolean).join(' ');

  return (
    <div className={cn('flex w-full flex-col gap-2', className)}>
      <div className="flex w-full items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className={cn('text-body-md font-medium', disabled ? 'text-fg-tertiary' : 'text-fg')}
        >
          {label}
        </label>
        {labelAside}
      </div>
      <div
        className={cn(
          'flex h-12 w-full items-center gap-2 rounded-md border px-4 transition-[border-color,box-shadow,background-color] duration-150 ease-out md:h-11',
          (appearance === 'outline' || invalid) && !disabled ? 'bg-surface' : 'bg-subtle',
          invalid
            ? 'border-danger focus-within:shadow-focus-danger'
            : cn(
                appearance === 'outline' ? 'border-line-strong' : 'border-line',
                'focus-within:border-focus focus-within:bg-surface focus-within:shadow-focus',
              ),
        )}
      >
        {leading}
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedByIds || undefined}
          className={cn(
            'min-w-0 flex-1 bg-transparent text-body-md text-fg outline-none placeholder:text-fg-tertiary',
            'disabled:cursor-not-allowed disabled:text-fg-disabled',
          )}
          {...inputProps}
        />
        {trailing}
      </div>
      {error ? <FieldMessage id={messageId}>{error}</FieldMessage> : null}
      {footer}
    </div>
  );
}

type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'> & {
  showLabel: string;
  hideLabel: string;
};

/** Password input with the "Show" / "Hide" text toggle from the design. */
export function PasswordField({ showLabel, hideLabel, disabled, ...props }: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      {...props}
      disabled={disabled}
      type={isVisible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          onClick={() => setIsVisible((visible) => !visible)}
          disabled={disabled}
          aria-pressed={isVisible}
          className={cn(
            'shrink-0 cursor-pointer rounded-sm text-caption font-medium text-link hover:underline',
            'focus-visible:shadow-focus focus-visible:outline-none',
            'disabled:cursor-not-allowed disabled:text-fg-disabled disabled:no-underline',
          )}
        >
          {isVisible ? hideLabel : showLabel}
        </button>
      }
    />
  );
}
