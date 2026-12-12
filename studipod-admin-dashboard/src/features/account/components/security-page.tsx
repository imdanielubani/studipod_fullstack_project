'use client';

import {
  CircleCheck,
  History,
  KeyRound,
  Lock,
  MapPin,
  Monitor,
  Smartphone,
  Tablet,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import { useState } from 'react';

import { EmptyState, FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardHeader, IconCircle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { findNavPageByHref, hasPermission } from '@/config/navigation';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { cn } from '@/lib/utils';

import type { AccountProfile, AccountSession, SignInEvent } from '../api/contract';
import {
  useAccountProfile,
  useAccountSessions,
  useReportSignInEvent,
  useSignInActivity,
  useSignOutOtherSessions,
  useSignOutSession,
} from '../api/queries';
import { describePasswordAge, formatLastActive, formatMoment, otherSessions } from '../lib/format';
import { AccountColumns, AccountPage, AccountTabs } from './account-layout';
import { AccountLoadError } from './account-load-error';
import { ChangePasswordDialog } from './change-password-dialog';
import { ProfileSummary, ProfileSummarySkeleton } from './profile-summary';

const AUDIT_LOG_PAGE = '/audit-logs';
const NO_PERMISSIONS: ReadonlyArray<string> = [];
const ROW = 'flex items-center gap-4 border-t border-line py-3';
/**
 * Session row. Phones: last active sits under the location and Sign out on the
 * right. From 640px: one line with last active and Sign out (52px) on the right.
 */
const SESSION_ROW =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_52px]';
/**
 * Activity row. Phones: the time sits under the details, except for failed
 * attempts, where "This wasn't me" goes under the details and the time stays on
 * the right. From 640px: one line with the action and the time on the right.
 */
const ACTIVITY_ROW =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line py-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]';

const stillSecure = (reference: string | undefined) =>
  reference
    ? `Your account is still secure. Try again. If it keeps happening, quote reference ${reference}.`
    : 'Your account is still secure. Try again. If it keeps happening, contact a Super Admin.';

/** Security: password, active sessions and recent sign-in activity. */
export function SecurityPage() {
  const profile = useAccountProfile();

  return (
    <AccountPage tab="security">
      {profile.isPending ? (
        <AccountColumns
          tabs={<AccountTabs active="security" />}
          summary={<ProfileSummarySkeleton showAccess={false} />}
          summaryPlacement="end"
        >
          <CardSkeleton rows={1} />
          <CardSkeleton rows={3} />
          <CardSkeleton rows={3} />
          <p role="status" className="text-caption text-fg-tertiary">
            Loading your security settings…
          </p>
        </AccountColumns>
      ) : profile.isError ? (
        <div className="flex flex-col gap-6">
          <AccountTabs active="security" />
          <Card className={cn('justify-center py-24', FULL_STATE_HEIGHT)}>
            <AccountLoadError
              title="We couldn’t load your security settings"
              describe={(reference) =>
                `Your account is still secure. Check your connection and try again.${reference ? ` If it keeps happening, quote reference ${reference}.` : ''}`
              }
              error={profile.error}
              onRetry={() => void profile.refetch()}
              isRetrying={profile.isFetching}
            />
          </Card>
        </div>
      ) : (
        <AccountColumns
          tabs={<AccountTabs active="security" />}
          summary={<ProfileSummary profile={profile.data} />}
          summaryPlacement="end"
        >
          <SecurityCards profile={profile.data} />
        </AccountColumns>
      )}
    </AccountPage>
  );
}

function SecurityCards({ profile }: { profile: AccountProfile }) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [passwordChange, setPasswordChange] = useState<{ otherSessionsSignedOut: number } | null>(
    null,
  );

  const handleChanged = (otherSessionsSignedOut: number) => {
    setIsDialogOpen(false);
    setPasswordChange({ otherSessionsSignedOut });
    notify.success({
      id: 'password-updated',
      title: 'Password updated',
      description:
        otherSessionsSignedOut > 0
          ? `${otherSessions(otherSessionsSignedOut)} ${otherSessionsSignedOut === 1 ? 'was' : 'were'} signed out for your security.`
          : 'You’re still signed in on this device.',
    });
  };

  return (
    <>
      <Card className="gap-5">
        <CardHeader icon={Lock} title="Signing in" subtitle="Password for your admin account" />
        <div className="flex flex-wrap items-center gap-4">
          <IconCircle icon={KeyRound} size={40} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="flex items-center gap-2 text-body-md font-medium text-fg">
              Password
              {passwordChange ? (
                <Badge tone="success" showDot>
                  Updated
                </Badge>
              ) : null}
            </p>
            <p className="text-caption text-fg-secondary">
              {passwordChange
                ? passwordChange.otherSessionsSignedOut > 0
                  ? 'Changed just now · your other sessions were signed out'
                  : 'Changed just now'
                : describePasswordAge(profile.password.lastChangedAt, profile.password.maxAgeDays)}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => setIsDialogOpen(true)}
            className="w-full sm:w-auto"
          >
            Change password
          </Button>
        </div>
      </Card>

      <SessionsCard />
      <ActivityCard />

      <ChangePasswordDialog
        open={isDialogOpen}
        email={profile.email}
        onClose={() => setIsDialogOpen(false)}
        onChanged={handleChanged}
      />
    </>
  );
}

const DEVICE_ICONS: Record<AccountSession['device']['kind'], LucideIcon> = {
  DESKTOP: Monitor,
  MOBILE: Smartphone,
  TABLET: Tablet,
};

function SessionsCard() {
  const sessions = useAccountSessions();
  const signOutOthers = useSignOutOtherSessions();
  const list = sessions.data ?? [];
  const others = list.filter((session) => !session.isCurrent);

  const subtitle = sessions.isSuccess
    ? list.length <= 1
      ? 'Only this device is signed in'
      : `${list.length} devices signed in to your account`
    : 'Devices signed in to your account';

  const handleSignOutOthers = async () => {
    try {
      const { signedOutCount } = await signOutOthers.mutateAsync();
      notify.success({
        id: 'sessions-signed-out',
        title: 'Other sessions signed out',
        description: `${otherSessions(signedOutCount)} ${signedOutCount === 1 ? 'was' : 'were'} signed out. Only this device is signed in now.`,
      });
    } catch (error: unknown) {
      notifyRequestFailure(error);
    }
  };

  return (
    <Card>
      <CardHeader
        icon={Monitor}
        title="Active sessions"
        subtitle={subtitle}
        action={
          others.length > 0 ? (
            <Button
              variant="secondary"
              onClick={() => void handleSignOutOthers()}
              isLoading={signOutOthers.isPending}
              loadingLabel="Signing out…"
            >
              Sign out other sessions
            </Button>
          ) : null
        }
      />
      <div className="pt-4">
        {sessions.isPending ? (
          <RowSkeletons rows={3} />
        ) : sessions.isError ? (
          <div className="border-t border-line pt-6 pb-2">
            <AccountLoadError
              title="We couldn’t load your sessions"
              describe={stillSecure}
              error={sessions.error}
              onRetry={() => void sessions.refetch()}
              isRetrying={sessions.isFetching}
            />
          </div>
        ) : (
          <>
            <ul aria-label="Signed-in devices">
              {list.map((session) => (
                <SessionRow key={session.id} session={session} />
              ))}
            </ul>
            {others.length === 0 ? (
              <p className="mt-1 flex items-center gap-2 rounded-lg bg-canvas px-3 py-2 text-caption text-fg-secondary">
                <CircleCheck aria-hidden className="size-4 shrink-0 text-icon-success" />
                No other active sessions. You’re only signed in here.
              </p>
            ) : null}
          </>
        )}
      </div>
    </Card>
  );
}

function SessionRow({ session }: { session: AccountSession }) {
  const signOut = useSignOutSession();
  const where = [session.location, session.ipMasked].filter(Boolean).join(' · ');

  const handleSignOut = async () => {
    try {
      await signOut.mutateAsync(session.id);
      notify.success({
        id: `session-signed-out-${session.id}`,
        title: 'Session signed out',
        description: `${session.device.label} was signed out.`,
      });
    } catch (error: unknown) {
      notifyRequestFailure(error);
    }
  };

  return (
    <li className={SESSION_ROW}>
      <IconCircle icon={DEVICE_ICONS[session.device.kind]} className="row-span-2 sm:row-span-1" />
      <div
        className={cn(
          'col-start-2 row-start-1 flex min-w-0 flex-col',
          // This device has no Sign out link, so on phones its name can use that space.
          session.isCurrent && 'col-end-4 sm:col-end-auto',
        )}
      >
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body-sm font-medium text-fg">
          {session.device.label}
          {session.isCurrent ? (
            <Badge tone="success" showDot>
              This device
            </Badge>
          ) : null}
        </p>
        {where ? (
          <p className="flex items-center gap-1 text-caption text-fg-secondary">
            <MapPin aria-hidden className="size-3 shrink-0 text-icon" />
            <span className="truncate">{where}</span>
          </p>
        ) : null}
      </div>
      <p className="col-start-2 row-start-2 text-caption text-fg-secondary sm:col-start-3 sm:row-start-1">
        {formatLastActive(session.lastActiveAt, session.isCurrent)}
      </p>
      {session.isCurrent ? null : (
        <button
          type="button"
          onClick={() => void handleSignOut()}
          disabled={signOut.isPending}
          aria-label={`Sign out ${session.device.label}`}
          className="col-start-3 row-span-2 row-start-1 rounded-sm text-right text-caption font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none disabled:text-fg-disabled sm:col-start-4 sm:row-span-1"
        >
          {signOut.isPending ? 'Signing…' : 'Sign out'}
        </button>
      )}
    </li>
  );
}

const FAILURE_REASONS: Record<NonNullable<SignInEvent['failureReason']>, string> = {
  WRONG_PASSWORD: 'Wrong password',
  WRONG_CODE: 'Wrong code',
  ACCOUNT_LOCKED: 'Account locked',
};

function describeEvent(event: SignInEvent): {
  title: string;
  detail: string;
  icon: LucideIcon;
  tone: 'success' | 'warning' | 'brand';
} {
  const join = (...parts: Array<string | null | undefined>) => parts.filter(Boolean).join(' · ');
  switch (event.type) {
    case 'SIGN_IN_FAILED':
      return {
        title: 'Failed sign-in attempt',
        detail: join(
          event.failureReason ? FAILURE_REASONS[event.failureReason] : null,
          event.location,
          event.ipMasked,
        ),
        icon: TriangleAlert,
        tone: 'warning',
      };
    case 'PASSWORD_CHANGED': {
      const signedOut = event.otherSessionsSignedOut ?? 0;
      return {
        title: 'Password changed',
        detail: join(
          event.deviceLabel,
          event.location,
          signedOut > 0 ? `${otherSessions(signedOut)} signed out` : null,
        ),
        icon: KeyRound,
        tone: 'brand',
      };
    }
    default:
      return {
        title: 'Successful sign-in',
        detail: join(event.deviceLabel, event.location),
        icon: CircleCheck,
        tone: 'success',
      };
  }
}

function ActivityCard() {
  const activity = useSignInActivity();
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const auditPage = findNavPageByHref(AUDIT_LOG_PAGE);
  const canViewAuditLog = auditPage ? hasPermission(permissions, auditPage.page.permission) : false;
  const events = activity.data ?? [];

  return (
    <Card>
      <CardHeader
        icon={History}
        title="Recent sign-in activity"
        subtitle="Last 30 days · from the audit log"
        action={
          canViewAuditLog && events.length > 0 ? (
            <Link
              href={AUDIT_LOG_PAGE as Route}
              className={buttonVariants({ variant: 'secondary' })}
            >
              View audit log
            </Link>
          ) : null
        }
      />
      <div className="pt-4">
        {activity.isPending ? (
          <RowSkeletons rows={3} />
        ) : activity.isError ? (
          <div className="border-t border-line pt-6 pb-2">
            <AccountLoadError
              title="We couldn’t load your sign-in activity"
              describe={stillSecure}
              error={activity.error}
              onRetry={() => void activity.refetch()}
              isRetrying={activity.isFetching}
            />
          </div>
        ) : events.length === 0 ? (
          <div className="border-t border-line pt-6 pb-2">
            <EmptyState
              icon={History}
              title="No sign-in activity yet"
              description="Sign-ins and failed attempts from the last 30 days will appear here."
            />
          </div>
        ) : (
          <ul aria-label="Sign-in activity">
            {events.map((event) => (
              <ActivityRow key={event.id} event={event} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function ActivityRow({ event }: { event: SignInEvent }) {
  const report = useReportSignInEvent();
  const { title, detail, icon, tone } = describeEvent(event);

  const handleReport = async () => {
    try {
      await report.mutateAsync(event.id);
      notify.success({
        id: `sign-in-reported-${event.id}`,
        title: 'Reported to the security team',
        description: 'If you think someone knows your password, change it now.',
      });
    } catch (error: unknown) {
      notifyRequestFailure(error);
    }
  };

  const isFailed = event.type === 'SIGN_IN_FAILED';
  const actionPlacement =
    'col-start-2 row-start-2 justify-self-start sm:col-start-3 sm:row-start-1';

  return (
    <li className={ACTIVITY_ROW}>
      <IconCircle icon={icon} size={32} tone={tone} className="row-span-2 sm:row-span-1" />
      <div className="col-start-2 row-start-1 flex min-w-0 flex-col">
        <p className="text-body-sm font-medium text-fg">{title}</p>
        {detail ? <p className="text-caption text-fg-secondary sm:truncate">{detail}</p> : null}
      </div>
      {isFailed ? (
        event.reportedAt ? (
          <p className={cn(actionPlacement, 'text-caption text-fg-tertiary')}>Reported</p>
        ) : (
          <button
            type="button"
            onClick={() => void handleReport()}
            disabled={report.isPending}
            className={cn(
              actionPlacement,
              'rounded-sm text-caption font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none disabled:text-fg-disabled',
            )}
          >
            This wasn’t me
          </button>
        )
      ) : null}
      <p
        className={cn(
          'text-caption text-fg-tertiary sm:col-start-4 sm:row-start-1 sm:self-center',
          isFailed ? 'col-start-3 row-start-1 self-start' : 'col-start-2 row-start-2',
        )}
      >
        {formatMoment(event.at)}
      </p>
    </li>
  );
}

function RowSkeletons({ rows }: { rows: number }) {
  return (
    <ul aria-hidden>
      {Array.from({ length: rows }, (_, row) => (
        <li key={row} className={cn(ROW)}>
          <Skeleton className="size-9 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-2.5 w-48" />
          </div>
          <Skeleton className="h-2.5 w-14" />
        </li>
      ))}
    </ul>
  );
}

function CardSkeleton({ rows }: { rows: number }) {
  return (
    <Card className="gap-4">
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-full" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3 w-32" />
          <Skeleton className="h-2.5 w-48" />
        </div>
      </div>
      <RowSkeletons rows={rows} />
    </Card>
  );
}
