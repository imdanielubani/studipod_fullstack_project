import { cva, type VariantProps } from 'class-variance-authority';
import Image from 'next/image';
import type { ComponentProps, ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

/**
 * Buttons from the design system: 44px on tablet and desktop, 48px on phones (the mobile frames use
 * larger touch targets), radius 8, 14/20 medium label. The app shell also uses compact sizes:
 * `md` (40px, page actions and popups) and `sm` (32px, actions inside a list row).
 */
export const buttonVariants = cva(
  [
    'relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md',
    'text-body-md font-medium whitespace-nowrap',
    // Press feedback: a 3% squeeze that springs back (160ms, strong ease-out).
    'transition-[background-color,border-color,color,box-shadow,transform] duration-160 ease-out active:not-disabled:scale-[0.97]',
    'focus-visible:shadow-focus focus-visible:outline-none',
    'disabled:cursor-not-allowed aria-busy:cursor-progress',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-action-primary text-on-brand shadow-elevation-sm hover:bg-action-hover active:bg-action-pressed',
          'disabled:not-aria-busy:bg-action-disabled disabled:not-aria-busy:text-fg-disabled disabled:not-aria-busy:shadow-none',
          'aria-busy:shadow-none aria-busy:hover:bg-action-primary',
        ],
        secondary: [
          'border border-line-strong bg-action-secondary text-fg hover:bg-action-secondary-hover',
          'disabled:border-line disabled:bg-action-disabled disabled:text-fg-disabled',
        ],
        danger: [
          'bg-action-danger text-on-brand hover:bg-action-danger-hover',
          'disabled:not-aria-busy:bg-action-disabled disabled:not-aria-busy:text-fg-disabled',
          'aria-busy:hover:bg-action-danger',
        ],
      },
      size: {
        default: 'h-12 px-5 md:h-11',
        md: 'h-10 px-4',
        sm: 'h-8 px-3',
      },
      fullWidth: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'primary', size: 'default', fullWidth: false },
  },
);

type ButtonProps = ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Shows the spinner and `loadingLabel`, and blocks further clicks. */
    isLoading?: boolean;
    loadingLabel?: ReactNode;
  };

export function Button({
  className,
  variant,
  size,
  fullWidth,
  isLoading = false,
  loadingLabel,
  disabled,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <>
          <Spinner />
          <span>{loadingLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** 16px ring spinner for filled buttons (white on the brand or danger colour). */
export function Spinner({ className }: { className?: string }) {
  return (
    <Image
      src="/icons/ui/spinner-16-on-brand.svg"
      alt=""
      width={16}
      height={16}
      unoptimized
      className={cn('size-4 animate-spin motion-reduce:animate-none', className)}
    />
  );
}
