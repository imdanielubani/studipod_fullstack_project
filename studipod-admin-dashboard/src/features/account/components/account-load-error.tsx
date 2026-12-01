'use client';

import { CloudOff } from 'lucide-react';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { isApiError } from '@/services/http/api-error';

type AccountLoadErrorProps = {
  title: string;
  /** Explanation; `reference` is the request ID to quote to support, when the API gave one. */
  describe: (reference: string | undefined) => string;
  error: unknown;
  onRetry: () => void;
  isRetrying: boolean;
  className?: string;
};

/** A request on an account page failed: say so, offer a retry, and quote the reference. */
export function AccountLoadError({
  title,
  describe,
  error,
  onRetry,
  isRetrying,
  className,
}: AccountLoadErrorProps) {
  const description = describe(isApiError(error) ? error.requestId : undefined);

  return (
    <EmptyState
      icon={CloudOff}
      tone="danger"
      title={title}
      description={description}
      className={className}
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
  );
}
