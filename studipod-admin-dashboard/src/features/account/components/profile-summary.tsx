'use client';

import { ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { CSSProperties, ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { findNavPageByHref, hasPermission } from '@/config/navigation';
import { formatRoleLabel } from '@/features/authentication/lib/identity';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { cn } from '@/lib/utils';

import type { AccountProfile } from '../api/contract';
import { formatDay, formatMoment, formatTimeZone } from '../lib/format';

import { ProfilePhoto } from './profile-photo';
import { SettingsSection, SettingsSectionSkeleton } from './settings-section';

const PERMISSIONS_PAGE = '/roles-permissions';
const NO_PERMISSIONS: ReadonlyArray<string> = [];
/** Facts band: one column of label and value rows on phones, 2 columns from 640px, 4 from 1024px. */
const FACTS_GRID = 'grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-x-8 sm:gap-y-4 lg:grid-cols-4';

type MotionProps = { className?: string; style?: CSSProperties };

function RoleBadges({ roles }: { roles: AccountProfile['roles'] }) {
  return (
    <>
      {roles.map((role) => (
        <Badge key={role} tone="brand">
          {formatRoleLabel(role)}
        </Badge>
      ))}
    </>
  );
}

/**
 * Who you are, across the top of both account pages: photo, name, email, roles and
 * status, with the key facts in a band underneath.
 */
export function ProfileHeader({
  profile,
  className,
  style,
}: { profile: AccountProfile } & MotionProps) {
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const lastSignIn = profile.lastSignIn
    ? [formatMoment(profile.lastSignIn.at), profile.lastSignIn.location].filter(Boolean).join(' · ')
    : 'Not yet';

  return (
    <Card style={style} className={cn('gap-0 overflow-hidden p-0', className)}>
      <div className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:gap-6 sm:text-left">
        <ProfilePhoto profile={profile} />
        <div className="flex max-w-full min-w-0 flex-1 flex-col items-center gap-3 sm:items-start">
          <div className="flex max-w-full min-w-0 flex-col gap-1">
            <p className="text-h2 font-bold break-words text-fg">{fullName}</p>
            <p className="max-w-full truncate text-body-md text-fg-secondary">{profile.email}</p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
            <RoleBadges roles={profile.roles} />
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

      <dl className={cn(FACTS_GRID, 'border-t border-line bg-canvas px-6 py-4')}>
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

/** Phones: label left, value right. From 640px: the label sits over the value. */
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
    <div className="flex min-w-0 items-start justify-between gap-4 sm:flex-col sm:justify-start sm:gap-1">
      <dt className="shrink-0 text-caption text-fg-secondary">{label}</dt>
      <dd
        className={cn(
          'min-w-0 text-right break-words text-fg sm:text-left',
          isCode ? 'font-mono text-caption font-medium' : 'text-body-sm font-medium',
        )}
      >
        {children}
      </dd>
    </div>
  );
}

/** Your access: role, permission counts and where to see them. */
export function AccessSection({
  profile,
  className,
  style,
}: { profile: AccountProfile } & MotionProps) {
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const permissionsPage = findNavPageByHref(PERMISSIONS_PAGE);
  const canViewPermissions = permissionsPage
    ? hasPermission(permissions, permissionsPage.page.permission)
    : false;
  const isSuperAdmin = profile.roles.includes('super-admin');

  return (
    <SettingsSection
      icon={ShieldCheck}
      title="Access"
      description="Your role and what it lets you do in the console."
      className={className}
      style={style}
      action={
        canViewPermissions ? (
          <Link
            href={PERMISSIONS_PAGE as Route}
            className="w-fit rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            View permission list
          </Link>
        ) : null
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-line px-4 py-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <p className="text-caption text-fg-secondary">Role</p>
            <p className="text-body-sm text-fg-secondary">
              {isSuperAdmin ? 'Granted by another Super Admin' : 'Granted by a Super Admin'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <RoleBadges roles={profile.roles} />
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3">
          <StatTile value={profile.permissionCount} label="Permissions" />
          <StatTile value={profile.sensitivePermissionCount} label="Sensitive" />
        </dl>
        <p className="text-caption text-fg-tertiary">
          Role changes are made by another Super Admin and are always logged. You can’t change your
          own role.
        </p>
      </div>
    </SettingsSection>
  );
}

function StatTile({ value, label }: { value: number; label: string }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-0.5 rounded-lg bg-canvas px-4 py-3">
      <dt className="text-caption text-fg-secondary">{label}</dt>
      <dd className="text-h2 font-bold text-fg tabular-nums">{value}</dd>
    </div>
  );
}

/** Placeholder for the profile header while the profile loads. */
export function ProfileHeaderSkeleton() {
  return (
    <Card aria-hidden className="gap-0 overflow-hidden p-0">
      <div className="flex flex-col items-center gap-5 p-6 sm:flex-row sm:gap-6">
        <Skeleton className="size-24 shrink-0 rounded-full" />
        <div className="flex flex-col items-center gap-2.5 sm:items-start">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-3.5 w-52" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-5 w-20 rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full" />
          </div>
        </div>
      </div>
      <div className={cn(FACTS_GRID, 'border-t border-line bg-canvas px-6 py-4')}>
        {[0, 1, 2, 3].map((fact) => (
          <div key={fact} className="flex justify-between gap-4 sm:flex-col sm:gap-2">
            <Skeleton className="h-2.5 w-20" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Placeholder for the access section while the profile loads. */
export function AccessSectionSkeleton() {
  return (
    <SettingsSectionSkeleton>
      <div className="flex flex-col gap-4">
        <Skeleton className="h-16 w-full rounded-lg" />
        <div className="grid grid-cols-2 gap-3">
          <Skeleton className="h-[72px] rounded-lg" />
          <Skeleton className="h-[72px] rounded-lg" />
        </div>
      </div>
    </SettingsSectionSkeleton>
  );
}
