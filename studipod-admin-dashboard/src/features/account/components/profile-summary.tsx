'use client';

import { Camera, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { ReactNode } from 'react';

import { initialsFromName } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { findNavPageByHref, hasPermission } from '@/config/navigation';
import { formatRoleLabel } from '@/features/authentication/lib/identity';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';

import type { AccountProfile } from '../api/contract';
import { formatDay, formatMoment, formatTimeZone } from '../lib/format';

const PERMISSIONS_PAGE = '/roles-permissions';
const NO_PERMISSIONS: ReadonlyArray<string> = [];

/** Left column on the account pages: identity, status, key facts and access summary. */
export function ProfileSummary({ profile }: { profile: AccountProfile }) {
  return (
    <>
      <IdentityCard profile={profile} />
      <AccessCard profile={profile} />
    </>
  );
}

function IdentityCard({ profile }: { profile: AccountProfile }) {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const lastSignIn = profile.lastSignIn
    ? [formatMoment(profile.lastSignIn.at), profile.lastSignIn.location].filter(Boolean).join(' · ')
    : 'Not yet';

  return (
    <Card className="items-center gap-5">
      <div className="relative">
        <span
          aria-hidden
          className="grid size-24 place-items-center rounded-full border-2 border-info-subtle bg-brand-soft text-[30px] leading-[38px] font-bold tracking-[-0.015em] text-link"
        >
          {initialsFromName(profile.firstName, profile.lastName)}
        </span>
        <button
          type="button"
          aria-label="Change photo"
          title="Change photo"
          aria-disabled
          onClick={() =>
            notify.info({
              id: 'profile-photo',
              title: 'Profile photos are coming soon',
              description: 'For now other admins see your initials.',
            })
          }
          className="absolute top-16 left-16 grid size-8 place-items-center rounded-full border border-line bg-surface text-icon-strong shadow-elevation-sm focus-visible:shadow-focus focus-visible:outline-none"
        >
          <Camera aria-hidden className="size-4" />
        </button>
      </div>

      <div className="flex max-w-full flex-col items-center gap-1 text-center">
        <p className="text-h3 font-semibold break-words text-fg">{fullName}</p>
        <p className="max-w-full truncate text-body-sm text-fg-secondary">{profile.email}</p>
      </div>

      <div className="flex flex-wrap justify-center gap-2">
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

      <div aria-hidden className="h-px w-full bg-line" />

      <dl className="flex w-full flex-col gap-3">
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

function AccessCard({ profile }: { profile: AccountProfile }) {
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
      {profile.roles.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {profile.roles.map((role) => (
            <Badge key={role} tone="brand">
              {formatRoleLabel(role)}
            </Badge>
          ))}
        </div>
      ) : null}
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

/** Placeholder for the summary column while the profile loads. */
export function ProfileSummarySkeleton({ showAccess = true }: { showAccess?: boolean }) {
  return (
    <>
      <Card className="items-center gap-5">
        <Skeleton className="size-24 rounded-full" />
        <div className="flex flex-col items-center gap-2">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3 w-44" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
        <div className="flex w-full flex-col gap-4 pt-1">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex justify-between">
              <Skeleton className="h-2.5 w-20" />
              <Skeleton className="h-2.5 w-28" />
            </div>
          ))}
        </div>
      </Card>
      {showAccess ? (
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
      ) : null}
    </>
  );
}
