'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { findNavPageByHref, hasPermission } from '@/config/navigation';
import { formatRoleLabel } from '@/features/authentication/lib/identity';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

import type { AccountProfile } from '../api/contract';
import { formatDay, formatMoment, formatTimeZone } from '../lib/format';

import { ProfilePhoto } from './profile-photo';

const PERMISSIONS_PAGE = '/roles-permissions';
const NO_PERMISSIONS: ReadonlyArray<string> = [];

/**
 * Who you are: photo, name, email, roles, status and key facts. Stacked and centred
 * on phones and in the desktop side column; photo beside the details on tablets.
 */
export function IdentityCard({ profile }: { profile: AccountProfile }) {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const lastSignIn = profile.lastSignIn
    ? [formatMoment(profile.lastSignIn.at), profile.lastSignIn.location].filter(Boolean).join(' · ')
    : 'Not yet';

  return (
    <Card className="gap-5">
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center sm:gap-6 xl:flex-col xl:gap-5">
        <ProfilePhoto profile={profile} />
        <div className="flex max-w-full min-w-0 flex-col items-center gap-3 sm:items-start xl:items-center">
          <div className="flex max-w-full min-w-0 flex-col items-center gap-1 text-center sm:items-start sm:text-left xl:items-center xl:text-center">
            <p className="text-h3 font-semibold break-words text-fg">{fullName}</p>
            <p className="max-w-full truncate text-body-sm text-fg-secondary">{profile.email}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start xl:justify-center">
            {profile.roles.map((role) => (
              <Badge key={role} tone="brand">
                {formatRoleLabel(role)}
              </Badge>
            ))}
            {profile.status === 'ACTIVE' ? (
              <Badge tone="success" showDot>
                Active
              </Badge>
            ) : (
              <Badge tone="neutral" showDot>
                Disabled
              </Badge>
            )}
          </div>
        </div>
      </div>

      <div aria-hidden className="h-px w-full bg-line" />

      <dl className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-8 xl:grid-cols-1">
        <Fact label="Member since">{formatDay(profile.memberSince)}</Fact>
        <Fact label="Last sign-in">{lastSignIn}</Fact>
        <Fact label="Time zone">{formatTimeZone(profile.timeZone)}</Fact>
        <Fact label="Admin ID" isCode>
          {profile.id}
        </Fact>
      </dl>
    </Card>
  );
}

function Fact({
  label,
  isCode = false,
  children,
}: {
  label: string;
  isCode?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-caption text-fg-secondary">{label}</dt>
      <dd
        className={
          isCode
            ? 'font-mono text-caption font-medium text-fg'
            : 'text-right text-body-sm font-medium text-fg'
        }
      >
        {children}
      </dd>
    </div>
  );
}

/** Your access: permission counts and where to see them. Roles are on the identity card. */
export function AccessCard({ profile }: { profile: AccountProfile }) {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const permissionsPage = findNavPageByHref(PERMISSIONS_PAGE);
  const canViewPermissions = permissionsPage
    ? hasPermission(permissions, permissionsPage.page.permission)
    : false;
  const isSuperAdmin = profile.roles.includes('super-admin');

  return (
    <Card className="gap-4">
      <CardHeader
        icon={ShieldCheck}
        title="Your access"
        subtitle={isSuperAdmin ? 'Granted by another Super Admin' : 'Granted by a Super Admin'}
      />
      <dl className="flex gap-4">
        <Count value={profile.permissionCount} label="permissions" />
        <Count value={profile.sensitivePermissionCount} label="sensitive" />
      </dl>
      {canViewPermissions ? (
        <Link
          href={PERMISSIONS_PAGE as Route}
          className="w-fit rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          View permission list
        </Link>
      ) : null}
      <p className="text-caption text-fg-tertiary">
        Role changes are made by another Super Admin and are always logged. You can’t change your
        own role.
      </p>
    </Card>
  );
}

function Count({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col-reverse rounded-lg bg-canvas p-3">
      <dt className="text-caption text-fg-secondary">{label}</dt>
      <dd className="text-h2 font-bold text-fg">{value}</dd>
    </div>
  );
}

/** Placeholder for the identity card while the profile loads. */
export function IdentityCardSkeleton() {
  return (
    <Card className="gap-5">
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-6 xl:flex-col xl:gap-5">
        <Skeleton className="size-24 shrink-0 rounded-full" />
        <div className="flex flex-col items-center gap-2 sm:items-start xl:items-center">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-44" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        </div>
      </div>
      <div className="grid w-full grid-cols-1 gap-4 pt-1 sm:grid-cols-2 sm:gap-x-8 xl:grid-cols-1">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex justify-between">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-2.5 w-28" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Placeholder for the access card while the profile loads. */
export function AccessCardSkeleton() {
  return (
    <Card className="gap-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-28" />
          <Skeleton className="h-2.5 w-36" />
        </div>
      </div>
      <div className="flex gap-4">
        <Skeleton className="h-16 flex-1 rounded-lg" />
        <Skeleton className="h-16 flex-1 rounded-lg" />
      </div>
    </Card>
  );
}
