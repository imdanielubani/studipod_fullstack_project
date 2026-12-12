'use client';

import { ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useId, type ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { FieldMessage } from '@/components/ui/text-field';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import { MATCHING_LIMITS, type LimitedField } from '../api/contract';

export {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';

export const MATCHING_CRUMB = { label: 'Matching', href: '/matching' };

/** The administrator can't see matching (presentation only; the API checks too). */
export function NoMatchingAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the matching.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/**
 * A whole-number field with a unit after it ("7 days"). Typing keeps the raw
 * text; the number reaches the draft as soon as it parses, so checks run live.
 */
export function NumberField({
  label,
  value,
  onChange,
  limits,
  unit,
  helper,
  error,
  disabled,
  className,
  hideLabel = false,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  /** A matching rule's limits, or explicit ones for other settings screens. */
  limits: LimitedField | { readonly min: number; readonly max: number };
  unit?: string;
  helper?: ReactNode;
  error?: ReactNode;
  disabled?: boolean;
  className?: string;
  /** For compact rows where the label is shown elsewhere. */
  hideLabel?: boolean;
}) {
  const id = useId();
  const messageId = `${id}-message`;
  const { min, max } = typeof limits === 'string' ? MATCHING_LIMITS[limits] : limits;
  const message = error ?? helper;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <label
        htmlFor={id}
        className={cn('text-body-md font-medium text-fg', hideLabel && 'sr-only')}
      >
        {label}
      </label>
      <div
        className={cn(
          'flex h-10 items-center gap-2 rounded-md border bg-surface pr-3 transition-[border-color,box-shadow]',
          error
            ? 'border-danger'
            : 'border-line-strong focus-within:border-focus focus-within:shadow-[0_0_0_1px_var(--sp-border-focus),0_0_0_4px_rgb(37_99_235/0.35)]',
          disabled && 'bg-subtle',
        )}
      >
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          value={Number.isNaN(value) ? '' : value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={message ? messageId : undefined}
          onChange={(event) =>
            onChange(event.target.value === '' ? NaN : Number(event.target.value))
          }
          className="h-full min-w-0 flex-1 bg-transparent pl-3 text-body-md text-fg tabular-nums outline-none disabled:cursor-not-allowed disabled:text-fg-disabled [&::-webkit-inner-spin-button]:appearance-none"
        />
        {unit ? <span className="shrink-0 text-body-sm text-fg-secondary">{unit}</span> : null}
      </div>
      {message ? (
        <FieldMessage id={messageId} tone={error ? 'error' : 'neutral'}>
          {message}
        </FieldMessage>
      ) : null}
    </div>
  );
}

/** A thin horizontal meter (0 to 1) that grows in; reduced motion shows it in place. */
export function Meter({
  value,
  tone = 'brand',
  label,
  className,
}: {
  value: number;
  tone?: 'brand' | 'success' | 'warning' | 'danger' | 'muted';
  label?: string;
  className?: string;
}) {
  const width = `${Math.max(0, Math.min(1, value)) * 100}%`;
  return (
    <div
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-subtle', className)}
    >
      <div
        className={cn(
          'h-full origin-left rounded-full motion-safe:animate-in motion-safe:ease-ui-out motion-safe:animation-duration-500 motion-safe:fade-in-0 motion-safe:slide-in-from-left-4',
          tone === 'brand' && 'bg-action',
          tone === 'success' && 'bg-icon-success',
          tone === 'warning' && 'bg-icon-warning',
          tone === 'danger' && 'bg-icon-danger',
          tone === 'muted' && 'bg-line-strong',
        )}
        style={{ width }}
      />
    </div>
  );
}
