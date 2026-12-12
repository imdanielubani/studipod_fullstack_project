'use client';

import { KeyRound, Lock } from 'lucide-react';
import { useState } from 'react';

import { FULL_STATE_HEIGHT } from '@/components/shared/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, IconCircle } from '@/components/ui/card';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

import type { AccountProfile } from '../api/contract';
import { useAccountProfile } from '../api/queries';
import { describePasswordAge, otherSessions } from '../lib/format';
import { AccountBody, AccountPage, enter } from './account-layout';
import { AccountLoadError } from './account-load-error';
import { SessionsSection } from './active-sessions';
import { ChangePasswordDialog } from './change-password-dialog';
import { ProfileHeader, ProfileHeaderSkeleton } from './profile-summary';
import { SecurityOverview, SecurityOverviewSkeleton } from './security-overview';
import { ListSkeleton, SettingsSection, SettingsSectionSkeleton } from './settings-section';
import { ActivitySection } from './sign-in-activity';

/** Security: an overview, then password, active sessions and recent sign-in activity. */
export function SecurityPage() {
  const profile = useAccountProfile();

  return (
    <AccountPage tab="security">
      {profile.isPending ? (
        <AccountBody tab="security" header={<ProfileHeaderSkeleton />}>
          <SecurityOverviewSkeleton />
          <SettingsSectionSkeleton>
            <ListSkeleton rows={1} />
          </SettingsSectionSkeleton>
          <SettingsSectionSkeleton>
            <ListSkeleton rows={2} />
          </SettingsSectionSkeleton>
          <SettingsSectionSkeleton>
            <ListSkeleton rows={3} />
          </SettingsSectionSkeleton>
          <p role="status" className="text-caption text-fg-tertiary">
            Loading your security settings…
          </p>
        </AccountBody>
      ) : profile.isError ? (
        <AccountBody tab="security">
          <Card className={cn('justify-center py-24', FULL_STATE_HEIGHT, enter().className)}>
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
        </AccountBody>
      ) : (
        <AccountBody tab="security" header={<ProfileHeader profile={profile.data} {...enter(0)} />}>
          <SecuritySections profile={profile.data} />
        </AccountBody>
      )}
    </AccountPage>
  );
}

type PasswordChange = { at: string; otherSessionsSignedOut: number };

function SecuritySections({ profile }: { profile: AccountProfile }) {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [passwordChange, setPasswordChange] = useState<PasswordChange | null>(null);

  const handleChanged = (otherSessionsSignedOut: number) => {
    setIsDialogOpen(false);
    setPasswordChange({ at: new Date().toISOString(), otherSessionsSignedOut });
    notify.success({
      id: 'password-updated',
      title: 'Password updated',
      description:
        otherSessionsSignedOut > 0
          ? `${otherSessions(otherSessionsSignedOut)} ${otherSessionsSignedOut === 1 ? 'was' : 'were'} signed out for your security.`
          : 'You’re still signed in on this device.',
    });
  };

  const passwordMotion = enter(2);
  const passwordAge = passwordChange
    ? passwordChange.otherSessionsSignedOut > 0
      ? 'Changed just now · your other sessions were signed out'
      : 'Changed just now'
    : describePasswordAge(profile.password.lastChangedAt, profile.password.maxAgeDays);

  return (
    <>
      <SecurityOverview
        passwordChangedAt={passwordChange?.at ?? profile.password.lastChangedAt}
        maxAgeDays={profile.password.maxAgeDays}
        {...enter(1)}
      />

      <SettingsSection
        icon={Lock}
        title="Password"
        description="Used with your work email to sign in to the admin console."
        badge={
          passwordChange ? (
            <Badge tone="success" showDot>
              Updated
            </Badge>
          ) : null
        }
        className={passwordMotion.className}
        style={passwordMotion.style}
      >
        <div className="flex flex-col gap-4 rounded-lg border border-line p-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 items-center gap-4">
            <IconCircle icon={KeyRound} size={40} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <p className="text-body-sm font-medium text-fg">Your password</p>
              <p className="text-caption text-fg-secondary">{passwordAge}</p>
            </div>
          </div>
          <Button
            variant="secondary"
            onClick={() => setIsDialogOpen(true)}
            className="w-full sm:w-auto"
          >
            Change password
          </Button>
        </div>
      </SettingsSection>

      <SessionsSection {...enter(3)} />
      <ActivitySection {...enter(4)} />

      <ChangePasswordDialog
        open={isDialogOpen}
        email={profile.email}
        onClose={() => setIsDialogOpen(false)}
        onChanged={handleChanged}
      />
    </>
  );
}
