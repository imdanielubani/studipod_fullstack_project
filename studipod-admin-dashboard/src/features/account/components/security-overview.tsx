'use client';

import { KeyRound, Monitor, ShieldAlert, type LucideIcon } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { IconCircle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

import { useAccountSessions, useSignInActivity } from '../api/queries';
import { describeDaysSinceChange, passwordHealth, type PasswordHealth } from '../lib/format';

const NOT_AVAILABLE = 'Not available';

const PASSWORD_STATUS: Record<
  PasswordHealth['status'],
  { label: string; tone: BadgeTone; icon: 'neutral' | 'success' | 'warning' }
> = {
  healthy: { label: 'Healthy', tone: 'success', icon: 'success' },
  expiring: { label: 'Expires soon', tone: 'warning', icon: 'warning' },
  expired: { label: 'Expired', tone: 'danger', icon: 'warning' },
};

function passwordDetail({ status, daysSinceChange, daysLeft }: PasswordHealth): string {
  const changed = describeDaysSinceChange(daysSinceChange);
  if (status === 'expired') return `${changed} · change it now`;
  if (status === 'expiring')
    return `${changed} · ${daysLeft === 1 ? '1 day' : `${daysLeft} days`} left`;
  return changed;
}

type SecurityOverviewProps = {
  /** When the password was last changed, including a change made on this page just now. */
  passwordChangedAt: string;
  maxAgeDays: number;
  className?: string;
  style?: CSSProperties;
};

/** Three tiles that sum up the account's security: password, devices and failed sign-ins. */
export function SecurityOverview({
  passwordChangedAt,
  maxAgeDays,
  className,
  style,
}: SecurityOverviewProps) {
  const sessions = useAccountSessions();
  const activity = useSignInActivity();
  const health = passwordHealth(passwordChangedAt, maxAgeDays);
  const status = PASSWORD_STATUS[health.status];
  const failedCount = activity.data?.filter((event) => event.type === 'SIGN_IN_FAILED').length;

  return (
    <section aria-label="Security overview" style={style} className={className}>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile
          label="Password"
          icon={KeyRound}
          tone={status.icon}
          value={
            <Badge tone={status.tone} showDot>
              {status.label}
            </Badge>
          }
          detail={passwordDetail(health)}
        />
        <Tile
          label="Signed-in devices"
          icon={Monitor}
          value={
            sessions.isPending ? (
              <ValueSkeleton />
            ) : sessions.isError ? (
              <Unavailable />
            ) : (
              <Count value={sessions.data.length} />
            )
          }
          detail="Including this one"
        />
        <Tile
          label="Failed sign-ins"
          icon={ShieldAlert}
          tone={failedCount ? 'warning' : 'neutral'}
          value={
            activity.isPending ? (
              <ValueSkeleton />
            ) : activity.isError || failedCount === undefined ? (
              <Unavailable />
            ) : (
              <Count value={failedCount} isWarning={failedCount > 0} />
            )
          }
          detail="Last 30 days"
        />
      </dl>
    </section>
  );
}

function Tile({
  label,
  icon,
  tone = 'neutral',
  value,
  detail,
}: {
  label: string;
  icon: LucideIcon;
  tone?: 'neutral' | 'success' | 'warning';
  value: ReactNode;
  detail: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm">
      <div className="flex items-center justify-between gap-3">
        <dt className="text-body-sm font-medium text-fg-secondary">{label}</dt>
        <IconCircle icon={icon} size={32} tone={tone} />
      </div>
      <dd className="flex min-w-0 flex-col gap-1">
        {/* Same height for a number, a badge or a placeholder, so the tiles line up. */}
        <div className="flex h-9 items-center">{value}</div>
        <p className="text-caption text-fg-tertiary">{detail}</p>
      </dd>
    </div>
  );
}

function Count({ value, isWarning = false }: { value: number; isWarning?: boolean }) {
  return (
    <span
      className={cn('text-h2 font-bold tabular-nums', isWarning ? 'text-warning-fg' : 'text-fg')}
    >
      {value}
    </span>
  );
}

function Unavailable() {
  return <span className="text-body-md font-medium text-fg-secondary">{NOT_AVAILABLE}</span>;
}

function ValueSkeleton() {
  return <Skeleton aria-hidden className="h-7 w-10" />;
}

/** Placeholder for the overview while the profile loads. */
export function SecurityOverviewSkeleton() {
  return (
    <div aria-hidden className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {[0, 1, 2].map((tile) => (
        <div
          key={tile}
          className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-5 shadow-elevation-sm"
        >
          <div className="flex items-center justify-between">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="size-8 rounded-full" />
          </div>
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-2.5 w-28" />
        </div>
      ))}
    </div>
  );
}
