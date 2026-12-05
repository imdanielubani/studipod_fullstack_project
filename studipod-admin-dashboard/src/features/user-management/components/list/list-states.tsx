'use client';

import { CloudOff, ShieldAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

/**
 * Where a state sits in the list card: centred in the space a page of rows takes,
 * under the table header on desktop. Errors sit at the top.
 */
const STATE_BOX = 'flex min-h-[420px] justify-center px-5 pt-16 pb-20 lg:min-h-[546px]';
const ENTER = 'animate-in fade-in-0 slide-in-from-bottom-1 animation-duration-300 ease-ui-out';

/** Nothing to show: empty tab, or nothing matches the search or filters. */
export function ListState({
  icon,
  tone = 'neutral',
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  tone?: 'brand' | 'neutral';
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={cn(STATE_BOX, 'items-center')}>
      <EmptyState
        icon={icon}
        tone={tone}
        title={title}
        description={description}
        actions={action}
        className={ENTER}
      />
    </div>
  );
}

/** The list failed to load: nothing changed, try again, and quote the reference. */
export function ListError({
  title,
  error,
  onRetry,
  isRetrying,
}: {
  title: string;
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
}) {
  const reference = isApiError(error) ? error.requestId : undefined;
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={CloudOff}
        tone="danger"
        className={ENTER}
        title={title}
        description={
          reference
            ? `No account was changed. Try again — if it keeps happening, quote reference ${reference}.`
            : 'No account was changed. Try again — if it keeps happening, check your connection.'
        }
        actions={
          <>
            <Button
              variant="secondary"
              onClick={onRetry}
              isLoading={isRetrying}
              loadingLabel="Trying again…"
            >
              Try again
            </Button>
            <Link href="/dashboard" className={buttonVariants({ variant: 'ghost' })}>
              Go to Dashboard
            </Link>
          </>
        }
      />
    </div>
  );
}

/** Without users.view the card explains why it is empty (the API checks too). */
export function NoUsersAccess() {
  return (
    <div className={cn(STATE_BOX, 'items-center')}>
      <EmptyState
        icon={ShieldAlert}
        className={ENTER}
        title="You don’t have access to this page"
        description="It needs the users.view permission. Ask a Super Admin if you need it."
      />
    </div>
  );
}
