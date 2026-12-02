'use client';

import { CloudOff, SearchX, ShieldAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { isApiError } from '@/services/http/api-error';

import type { ItemStatus } from '../../api/contract';
import { flagEmoji } from '../../lib/format';

const STATE_BOX = 'flex min-h-[420px] items-center justify-center px-4 py-16';

/** A list failed to load: say so, offer a retry, and quote the reference. */
export function LoadError({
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
        title={title}
        description={
          reference
            ? `Nothing was changed. Try again — if it keeps happening, quote reference ${reference}.`
            : 'Nothing was changed. Try again — if it keeps happening, check the status page.'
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

/** Nothing in the list (yet). */
export function ListEmpty({
  icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={STATE_BOX}>
      <EmptyState icon={icon} title={title} description={description} actions={action} />
    </div>
  );
}

/** The search or filter matches nothing. */
export function NoResults({
  title,
  description,
  onClear,
  clearLabel = 'Clear search',
}: {
  title: string;
  description: string;
  onClear: () => void;
  clearLabel?: string;
}) {
  return (
    <ListEmpty
      icon={SearchX}
      title={title}
      description={description}
      action={
        <Button variant="secondary" onClick={onClear}>
          {clearLabel}
        </Button>
      }
    />
  );
}

/** The administrator can't see the catalogue (presentation only; the API checks too). */
export function NoAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the exams.view permission. Ask a Super Admin if you need it."
      />
    </div>
  );
}

/** Live / Hidden (or Shown / Hidden for the taxonomy). */
export function StatusBadge({
  status,
  liveLabel = 'Live',
}: {
  status: ItemStatus;
  liveLabel?: string;
}) {
  return status === 'live' ? (
    <Badge tone="success" showDot>
      {liveLabel}
    </Badge>
  ) : (
    <Badge tone="neutral" showDot>
      Hidden
    </Badge>
  );
}

/** Flag and country name. */
export function CountryName({ code, name }: { code: string; name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <span aria-hidden className="text-[16px] leading-none">
        {flagEmoji(code)}
      </span>
      <span className="truncate">{name}</span>
    </span>
  );
}
