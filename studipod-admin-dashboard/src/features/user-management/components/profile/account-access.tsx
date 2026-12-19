'use client';

import { Badge, type BadgeTone } from '@/components/ui/badge';
import { Button, TextButton } from '@/components/ui/button';

import type { UserProfile } from '../../api/contract';
import { formatDay, formatStamp } from '../../lib/format';
import { plural } from '../../lib/format';
import { Facts, ProfileCard, enter } from './profile-ui';

type Account = UserProfile['account'];
type ExportStatus = Account['dataExports'][number]['status'];

const PROVIDER_LABELS: Record<Account['linkedAccounts'][number]['provider'], string> = {
  google: 'Google',
  apple: 'Apple',
};

const EXPORT_STATUSES: Record<ExportStatus, { label: string; tone: BadgeTone }> = {
  preparing: { label: 'Preparing', tone: 'info' },
  ready: { label: 'Ready', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  expired: { label: 'Expired', tone: 'neutral' },
};

/** True when "Sign out of all devices" makes sense for this account. */
export function canSignOutEverywhere(profile: Pick<UserProfile, 'status' | 'account'>): boolean {
  return (
    profile.account.openSessions > 0 &&
    profile.status !== 'blocked' &&
    profile.status !== 'deactivated'
  );
}

/** True when support can turn off two-step for them (it is on, and the account isn't closed). */
export function canResetTwoStep(profile: Pick<UserProfile, 'status' | 'account'>): boolean {
  return (
    profile.account.twoStep.enabled &&
    (profile.status === 'active' || profile.status === 'suspended' || profile.status === 'blocked')
  );
}

/** "On since 3 Dec 2026 · 9 recovery codes left", or "Off". */
export function formatTwoStep(twoStep: Account['twoStep']): string {
  if (!twoStep.enabled) return 'Off';
  const since = twoStep.enabledAt ? ` since ${formatDay(twoStep.enabledAt)}` : '';
  return `On${since} · ${plural(twoStep.recoveryCodesLeft, 'recovery code')} left`;
}

/** "3 devices signed in." (the Account card shows the bare count). */
export function devicesLine(count: number): string {
  return count === 0 ? 'No devices signed in.' : `${plural(count, 'device')} signed in.`;
}

/** "Waiting for c•••@y•••.com · link expires 16 Dec 2026", or "None". */
export function formatPendingEmail(pending: Account['pendingEmailChange']): string {
  if (!pending) return 'None';
  return `Waiting for ${pending.maskedEmail} · link expires ${formatDay(pending.expiresAt)}`;
}

/**
 * Sign-in and devices: how they log in, two-step verification, the Google and Apple accounts
 * connected (emails masked), an email change waiting for its link, and the devices signed in,
 * with "Sign out of all devices" and "Turn off two-step" for someone who lost their phone and
 * recovery codes (users.manage, a reason and the emailed code each).
 */
export function SignInCard({
  profile,
  canManage,
  onSignOutEverywhere,
  onResetTwoStep,
  index = 0,
}: {
  profile: UserProfile;
  canManage: boolean;
  onSignOutEverywhere: () => void;
  onResetTwoStep: () => void;
  index?: number;
}) {
  const { account } = profile;
  const showAction = canManage && canSignOutEverywhere(profile);
  return (
    <ProfileCard
      index={index}
      title="Sign-in and devices"
      subtitle={`${devicesLine(account.openSessions)} Emails are masked; changes happen in their Settings.`}
      action={
        showAction ? (
          <Button variant="secondary" onClick={onSignOutEverywhere} aria-haspopup="dialog">
            Sign out of all devices
          </Button>
        ) : null
      }
    >
      <Facts
        rows={[
          {
            label: 'Two-step verification',
            value: (
              <span className="flex flex-col items-end gap-1">
                <span>{formatTwoStep(account.twoStep)}</span>
                {canManage && canResetTwoStep(profile) ? (
                  <TextButton onClick={onResetTwoStep} aria-haspopup="dialog">
                    Turn off two-step
                  </TextButton>
                ) : null}
              </span>
            ),
          },
          {
            label: 'Connected accounts',
            value:
              account.linkedAccounts.length > 0 ? (
                <ul className="flex flex-col items-end gap-1">
                  {account.linkedAccounts.map((linked) => (
                    <li key={linked.provider}>
                      {PROVIDER_LABELS[linked.provider]} · {linked.maskedEmail} · since{' '}
                      {formatDay(linked.linkedAt)}
                    </li>
                  ))}
                </ul>
              ) : (
                'None'
              ),
          },
          { label: 'Email change', value: formatPendingEmail(account.pendingEmailChange) },
        ]}
      />
    </ProfileCard>
  );
}

/** Download your data: every request, newest first. The file itself is never shown here. */
export function DataExportsCard({
  exports,
  index = 0,
}: {
  exports: Account['dataExports'];
  index?: number;
}) {
  return (
    <ProfileCard
      index={index}
      title="Data requests"
      subtitle="Copies of their data they asked for in Settings. Files last 7 days."
    >
      {exports.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">They haven’t asked for their data.</p>
      ) : (
        <ul className="flex flex-col">
          {exports.map((request, position) => {
            const status = EXPORT_STATUSES[request.status];
            const motion = enter(position);
            return (
              <li
                key={request.id}
                style={motion.style}
                className={`flex items-center justify-between gap-3 border-line py-2.5 not-first:border-t ${motion.className}`}
              >
                <div className="flex min-w-0 flex-col">
                  <span className="text-body-sm font-medium text-fg">
                    Asked {formatStamp(request.requestedAt)}
                  </span>
                  {request.expiresAt && request.status === 'ready' ? (
                    <span className="text-caption text-fg-secondary">
                      Link works until {formatDay(request.expiresAt)}
                    </span>
                  ) : null}
                </div>
                <Badge tone={status.tone}>{status.label}</Badge>
              </li>
            );
          })}
        </ul>
      )}
    </ProfileCard>
  );
}
