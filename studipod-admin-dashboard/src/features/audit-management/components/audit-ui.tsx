'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import { STATE_BOX } from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { AuditOutcome, AuditRow, AuditTarget } from '../api/contract';
import { OUTCOME_BADGES } from '../lib/format';

export const AUDIT_CRUMB = { label: 'Admin & Security' };

export function OutcomeBadge({ outcome }: { outcome: AuditOutcome }) {
  const badge = OUTCOME_BADGES[outcome];
  return (
    <Badge tone={badge.tone} showDot>
      {badge.label}
    </Badge>
  );
}

/** A quiet pill naming the area of the console ("Users"). */
export function AreaChip({ label, className }: { label: string; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-5 max-w-full shrink-0 items-center truncate rounded-full bg-subtle px-2 text-caption font-medium text-fg-secondary',
        className,
      )}
    >
      {label}
    </span>
  );
}

/** Photo or initials with the full name; events without an administrator show the typed email. */
export function AdministratorCell({ row }: { row: Pick<AuditRow, 'administrator' | 'email'> }) {
  const admin = row.administrator;
  if (!admin) {
    return (
      <span className="flex min-w-0 items-center gap-2.5">
        <Avatar initials="?" />
        <span className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-body-sm font-medium text-fg">No administrator</span>
          {row.email ? (
            <span className="truncate text-caption text-fg-secondary">{row.email}</span>
          ) : null}
        </span>
      </span>
    );
  }
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <Avatar initials={admin.initials} photoUrl={admin.photoUrl} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="truncate text-body-sm font-medium text-fg">{admin.fullName}</span>
        <span className="truncate text-caption text-fg-secondary">{admin.email}</span>
      </span>
    </span>
  );
}

/** The thing the event was about, linking to its page when there is one. */
export function TargetLink({ target }: { target: AuditTarget | null }) {
  if (!target) return <span className="text-fg-tertiary">None</span>;
  if (!target.href) return <span className="truncate">{target.label}</span>;
  return (
    <Link
      href={target.href as Route}
      className="truncate font-medium text-link underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
    >
      {target.label}
    </Link>
  );
}

/** The administrator can't read the log (presentation only; the API checks too). */
export function NoAuditAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the audit.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}
