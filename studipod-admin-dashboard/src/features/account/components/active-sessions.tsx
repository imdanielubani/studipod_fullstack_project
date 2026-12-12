'use client';

import { CircleCheck, MapPin, Monitor, Smartphone, Tablet, type LucideIcon } from 'lucide-react';
import type { CSSProperties } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IconCircle } from '@/components/ui/card';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { cn } from '@/lib/utils';

import type { AccountSession } from '../api/contract';
import { useAccountSessions, useSignOutOtherSessions, useSignOutSession } from '../api/queries';
import { formatLastActive, otherSessions } from '../lib/format';
import { AccountLoadError } from './account-load-error';
import { ListSkeleton, SettingsSection } from './settings-section';

/**
 * Session row. Phones: last active sits under the location and Sign out on the
 * right. From 640px: one line with last active and Sign out (52px) on the right.
 */
const SESSION_ROW =
  'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-4 border-t border-line py-3 first:border-t-0 first:pt-0 sm:grid-cols-[auto_minmax(0,1fr)_auto_52px]';

const DEVICE_ICONS: Record<AccountSession['device']['kind'], LucideIcon> = {
  DESKTOP: Monitor,
  MOBILE: Smartphone,
  TABLET: Tablet,
};

/** Frame for an empty or error state inside a section's controls column. */
export const SECTION_STATE_BOX = 'rounded-lg border border-dashed border-line px-4 py-8';

/** Explanation for a failed security list, with the reference to quote when there is one. */
export const stillSecure = (reference: string | undefined) =>
  reference
    ? `Your account is still secure. Try again. If it keeps happening, quote reference ${reference}.`
    : 'Your account is still secure. Try again. If it keeps happening, contact a Super Admin.';

/** Devices signed in to your account, with sign out for one or all of the others. */
export function SessionsSection({
  className,
  style,
}: {
  className?: string;
  style?: CSSProperties;
}) {
  const sessions = useAccountSessions();
  const signOutOthers = useSignOutOtherSessions();
  const list = sessions.data ?? [];
  const others = list.filter((session) => !session.isCurrent);

  const description = sessions.isSuccess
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
    <SettingsSection
      icon={Monitor}
      title="Active sessions"
      description={description}
      className={className}
      style={style}
      action={
        others.length > 0 ? (
          <Button
            variant="secondary"
            onClick={() => void handleSignOutOthers()}
            isLoading={signOutOthers.isPending}
            loadingLabel="Signing out…"
            className="w-full sm:w-auto"
          >
            Sign out other sessions
          </Button>
        ) : null
      }
    >
      {sessions.isPending ? (
        <ListSkeleton rows={2} />
      ) : sessions.isError ? (
        <div className={SECTION_STATE_BOX}>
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
            <p className="mt-3 flex items-center gap-2 rounded-lg bg-canvas px-3 py-2 text-caption text-fg-secondary">
              <CircleCheck aria-hidden className="size-4 shrink-0 text-icon-success" />
              No other active sessions. You’re only signed in here.
            </p>
          ) : null}
        </>
      )}
    </SettingsSection>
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
