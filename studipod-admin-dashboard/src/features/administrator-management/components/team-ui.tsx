'use client';

import { ShieldAlert } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { buttonVariants } from '@/components/ui/button';
import {
  enter,
  LoadErrorState,
  SettingsCard,
  STATE_BOX,
} from '@/features/email-settings/components/email-ui';
import { cn } from '@/lib/utils';

import type { AdministratorStatus, RoleRef } from '../api/contract';
import { STATUS_LABELS, STATUS_TONES } from '../lib/format';

export { enter, LoadErrorState, SettingsCard, STATE_BOX };

export const ADMINS_CRUMB = { label: 'Admin users', href: '/administrators' };
export const ROLES_CRUMB = { label: 'Roles & permissions', href: '/roles-permissions' };

export const administratorHref = (id: string) =>
  `/administrators/${encodeURIComponent(id)}` as Route;
export const roleHref = (id: string) => `/roles-permissions/${encodeURIComponent(id)}` as Route;
export const auditHref = (administratorId: string) =>
  `/audit-logs?administratorId=${encodeURIComponent(administratorId)}` as Route;

const LINK =
  'rounded-sm underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

export function AdministratorStatusBadge({
  status,
  className,
}: {
  status: AdministratorStatus;
  className?: string;
}) {
  return (
    <Badge tone={STATUS_TONES[status]} showDot className={className}>
      {STATUS_LABELS[status]}
    </Badge>
  );
}

/** "Super Admin" in the brand colour for built-in roles, a quiet badge for the rest. */
export function RoleBadge({ role }: { role: Pick<RoleRef, 'name' | 'isSystem'> }) {
  return <Badge tone={role.isSystem ? 'brand' : 'neutral'}>{role.name}</Badge>;
}

export function RoleBadges({ roles }: { roles: ReadonlyArray<RoleRef> }) {
  if (roles.length === 0) return <span className="text-fg-tertiary">No role</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {roles.map((role) => (
        <RoleBadge key={role.id} role={role} />
      ))}
    </span>
  );
}

/** Photo or initials, full name (a link to their page) and email. */
export function PersonCell({
  id,
  fullName,
  initials,
  photoUrl,
  email,
  isYou = false,
}: {
  id: string;
  fullName: string;
  initials: string;
  photoUrl: string | null;
  email: string;
  isYou?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <Avatar initials={initials} photoUrl={photoUrl} />
      <div className="flex min-w-0 flex-col">
        <span className="flex min-w-0 items-center gap-1.5">
          <Link href={administratorHref(id)} className={cn('truncate font-medium text-fg', LINK)}>
            {fullName}
          </Link>
          {isYou ? <span className="shrink-0 text-caption text-fg-tertiary">(you)</span> : null}
        </span>
        <span className="truncate text-caption text-fg-secondary">{email}</span>
      </div>
    </div>
  );
}

/** The administrator can't see the team (presentation only; the API checks too). */
export function NoTeamAccess() {
  return (
    <div className={STATE_BOX}>
      <EmptyState
        icon={ShieldAlert}
        title="You don’t have access to this page"
        description="It needs the admins.view permission. Ask a Super Admin if you need it."
        actions={
          <Link href="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Go to Dashboard
          </Link>
        }
      />
    </div>
  );
}

/** A label and value pair in a details list. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-caption text-fg-secondary">{label}</dt>
      <dd className="min-w-0 text-body-md [overflow-wrap:anywhere] text-fg">{children}</dd>
    </div>
  );
}
