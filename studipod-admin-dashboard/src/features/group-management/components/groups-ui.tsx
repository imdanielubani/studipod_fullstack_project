'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';

import { EmptyState } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { GroupRole, GroupStatus } from '../api/contract';
import { ROLE_LABELS, ROLE_TONES, STATUS_LABELS, STATUS_TONES } from '../lib/format';

export { enter, LoadErrorState, SettingsCard, STATE_BOX };

export const GROUPS_CRUMB = { label: 'Study groups', href: '/groups' };

export const groupHref = (id: string) => `/groups/${encodeURIComponent(id)}` as Route;
export const userHref = (id: string) => `/users/${encodeURIComponent(id)}` as Route;

export function GroupStatusBadge({
  status,
  className,
}: {
  status: GroupStatus;
  className?: string;
}) {
  return (
    <Badge tone={STATUS_TONES[status]} showDot className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

export function RoleBadge({ role }: { role: GroupRole }) {
  return <Badge tone={ROLE_TONES[role]}>{ROLE_LABELS[role]}</Badge>;
}

/** The group's initials in a rounded square (groups are not people, so not a circle). */
export function GroupAvatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-body-sm font-semibold text-link select-none',
        className,
      )}
    >
      {initials}
    </span>
  );
}

/** A candidate's full name, linking to their admin profile. */
export function PersonLink({
  id,
  fullName,
  className,
}: {
  id: string;
  fullName: string;
  className?: string;
}) {
  return (
    <Link
      href={userHref(id)}
      className={cn(
        'truncate font-medium text-fg underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none',
        className,
      )}
    >
      {fullName}
    </Link>
  );
}

/** The administrator can't see study groups (presentation only; the API checks too). */
export function NoGroupsAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the groups.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}
