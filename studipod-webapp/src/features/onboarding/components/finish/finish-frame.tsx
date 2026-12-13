import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { TransitionAnchor } from '@/components/motion/page-transition';
import { buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';

type FinishFrameProps = {
  children: ReactNode;
  /** The single primary action ("See my matches"); Finding your study partners has none. */
  action?: { label: ReactNode; href: Route; onClick?: () => void };
  className?: string;
};

/**
 * Centred frame for the screens after the last step (design 09, 10 and No matches yet).
 * Tablet and desktop: the content sits in the middle of the step area, then a divider and
 * one right-aligned primary button. Phones: the content starts at the top and the button is
 * pinned to the bottom, full width. There is no Back on these screens.
 */
export function FinishFrame({ children, action, className }: FinishFrameProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6">
      <div className="-mx-1 flex min-h-0 flex-1 flex-col px-1 md:justify-center lg:overflow-y-auto lg:pb-1">
        <div
          className={cn(
            'flex w-full enter-stagger flex-col items-center gap-6 text-center',
            className,
          )}
        >
          {children}
        </div>
      </div>

      {action ? (
        <>
          <span aria-hidden className="hidden h-px w-full shrink-0 bg-line md:block" />
          <TransitionAnchor name="onboarding-actions">
            <div
              className={cn(
                'fixed inset-x-0 bottom-0 z-20 flex items-center justify-end gap-3 border-t border-line bg-surface px-5 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]',
                'md:static md:z-auto md:border-0 md:bg-transparent md:p-0',
              )}
            >
              <Link
                href={action.href}
                onClick={action.onClick}
                className={cn(buttonVariants({ variant: 'primary' }), 'flex-1 md:flex-none')}
              >
                {action.label}
              </Link>
            </div>
          </TransitionAnchor>
        </>
      ) : null}
    </div>
  );
}
