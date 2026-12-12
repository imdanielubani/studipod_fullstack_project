'use client';

import { CircleCheck, History, KeyRound, TriangleAlert, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { Route } from 'next';
import type { CSSProperties } from 'react';

import { EmptyState } from '@/components/shared/empty-state';
import { buttonVariants } from '@/components/ui/button';
import { IconCircle } from '@/components/ui/card';
import { notify } from '@/components/ui/toast';
import { findNavPageByHref, hasPermission } from '@/config/navigation';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { cn } from '@/lib/utils';

import type { SignInEvent } from '../api/contract';
import { useReportSignInEvent, useSignInActivity } from '../api/queries';
import { formatMoment, mostRecent, otherSessions } from '../lib/format';
import { AccountLoadError } from './account-load-error';
import { SECTION_STATE_BOX, stillSecure } from './active-sessions';
import { ListSkeleton, SettingsSection } from './settings-section';

/** The section lists only the most recent sign-ins; the audit log has the rest. */
export const RECENT_ACTIVITY_LIMIT = 5;

const AUDIT_LOG_PAGE = '/audit-logs';
const NO_PERMISSIONS: ReadonlyArray<string> = [];
/**
 * Activity row. Phones: the time sits under the details, except for failed
 * attempts, where "This wasn't me" goes under the details and the time stays on
 * the right. From 640px: one line with the action and the time on the right.
 */
const ACTIVITY_ROW =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto]';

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

/** The 5 most recent sign-ins and attempts, newest first, with a link to the full audit log. */
export function ActivitySection({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  const activity = useSignInActivity();
  const permissions = useDisplayedSession().administrator?.permissions ?? NO_PERMISSIONS;
  const auditPage = findNavPageByHref(AUDIT_LOG_PAGE);
  const canViewAuditLog = auditPage ? hasPermission(permissions, auditPage.page.permission) : false;
  const events = activity.data ?? [];
  const recent = mostRecent(events, RECENT_ACTIVITY_LIMIT);
  const hasMore = events.length > RECENT_ACTIVITY_LIMIT;

  return (
    <SettingsSection
      icon={History}
      title="Recent sign-in activity"
      description="Last 30 days · from the audit log"
      className={className}
      style={style}
      action={
        canViewAuditLog && events.length > 0 && !hasMore ? (
          <Link
            href={AUDIT_LOG_PAGE as Route}
            className={cn(buttonVariants({ variant: 'secondary' }), 'w-full sm:w-auto')}
          >
            View audit log
          </Link>
        ) : null
      }
    >
      {activity.isPending ? (
        <ListSkeleton rows={3} />
      ) : activity.isError ? (
        <div className={SECTION_STATE_BOX}>
          <AccountLoadError
            title="We couldn’t load your sign-in activity"
            describe={stillSecure}
            error={activity.error}
            onRetry={() => void activity.refetch()}
            isRetrying={activity.isFetching}
          />
        </div>
      ) : events.length === 0 ? (
        <div className={SECTION_STATE_BOX}>
          <EmptyState
            icon={History}
            title="No sign-in activity yet"
            description="Sign-ins and failed attempts from the last 30 days will appear here."
          />
        </div>
      ) : (
        <>
          <ul aria-label="Sign-in activity">
            {recent.map((event) => (
              <ActivityRow key={event.id} event={event} />
            ))}
          </ul>
          {hasMore ? (
            <div className="mt-3 flex flex-col gap-2 rounded-lg bg-canvas px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-caption text-fg-secondary">
                {`Showing the ${RECENT_ACTIVITY_LIMIT} most recent sign-ins.`}
              </p>
              {canViewAuditLog ? (
                <Link
                  href={AUDIT_LOG_PAGE as Route}
                  className="w-fit rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                >
                  View audit log
                </Link>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </SettingsSection>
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
