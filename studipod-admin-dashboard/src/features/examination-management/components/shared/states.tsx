'use client';

import { CloudOff, SearchX, ShieldAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Flag } from '@/components/ui/flag';
import { isApiError } from '@/services/http/api-error';

import type { ItemStatus } from '../../api/contract';

/**
 * Where a state sits in the list card: it fills the card body below the toolbar
 * (the rest of the screen, never shorter than a page of rows), centred.
 */
const STATE_BOX = cn('flex items-center justify-center px-5 pt-16 pb-20', FULL_STATE_HEIGHT);
/** The explanation runs wider on tablets, as designed. */
const STATE_WIDTH = 'max-w-none lg:max-w-[400px]';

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
        className={STATE_WIDTH}
        title={title}
        description={
          reference
            ? `Nothing was changed. Try again. If it keeps happening, quote reference ${reference}.`
            : 'Nothing was changed. Try again. If it keeps happening, check the status page.'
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

/** Nothing in the list (yet); `neutral` is for searches and filters that match nothing. */
export function ListEmpty({
  icon,
  title,
  description,
  action,
  tone = 'brand',
}: {
  icon: LucideIcon;
  title: ReactNode;
  description: ReactNode;
  action?: ReactNode;
  tone?: 'brand' | 'neutral';
}) {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={icon}
        tone={tone}
        className={STATE_WIDTH}
        title={title}
        description={description}
        actions={action}
      />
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
  title: ReactNode;
  description: ReactNode;
  onClear: () => void;
  clearLabel?: string;
}) {
  return (
    <ListEmpty
      icon={SearchX}
      tone="neutral"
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
      <Flag code={code} />
      <span className="truncate">{name}</span>
    </span>
  );
}

/** Flag cropped to an 18px square, the leading icon in country lists. */
export function FlagIcon({ code }: { code: string }) {
  return <Flag code={code} className="size-[18px]" />;
}

/** Text with a shorter version for phones (below 768px), as designed. */
export function ByScreen({ phone, children }: { phone: ReactNode; children: ReactNode }) {
  return (
    <>
      <span className="max-md:hidden">{children}</span>
      <span className="md:hidden">{phone}</span>
    </>
  );
}
