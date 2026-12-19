'use client';

import { useEffect, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Flag } from '@/components/ui/flag';

import type { UserProfile } from '../../api/contract';
import { useHideContact } from '../../api/queries';
import { PLAN_LABELS, PLAN_TONES, STATUS_LABELS, formatDay, formatTime } from '../../lib/format';
import { PLAN_SUMMARIES } from './change-plan-dialog';
import {
  NOT_GIVEN,
  formatOpenSessions,
  formatSignIn,
  formatStudyTimes,
  formatTimeZone,
  PARTNER_LEVEL_LABELS,
  formatSessionLength,
  restrictionBanner,
} from './present';
import { DataExportsCard, SignInCard } from './account-access';
import { Columns, Facts, ProfileCard, enter } from './profile-ui';

/** Shown when they haven't added a mobile number in Settings › Personal information. */
const NO_PHONE = 'Not added';

/** Red banner for a suspended or blocked account; the action is in the header. */
export function RestrictionBanner({ restriction }: { restriction: UserProfile['restriction'] }) {
  if (!restriction) return null;
  const { title, description } = restrictionBanner(restriction);
  const motion = enter();
  return (
    <div style={motion.style} className={motion.className}>
      <Alert tone="error" title={title}>
        {description}
      </Alert>
    </div>
  );
}

/** True while the contact details may be shown; flips back when `until` passes. */
function useIsShown(shown: UserProfile['contact']['shown']): boolean {
  const until = shown ? new Date(shown.until).getTime() : 0;
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const isShown = until > 0 && expiredAt !== until;
  useEffect(() => {
    if (!isShown) return undefined;
    // An `until` already in the past masks the details straight away.
    const timer = setTimeout(() => setExpiredAt(until), Math.max(0, until - Date.now()));
    return () => clearTimeout(timer);
  }, [isShown, until]);
  return isShown;
}

function ContactCard({
  profile,
  canManage,
  onShow,
}: {
  profile: UserProfile;
  canManage: boolean;
  onShow: () => void;
}) {
  const hide = useHideContact();
  const { contact } = profile;
  const isShown = useIsShown(contact.shown) && contact.shown !== null;
  const canShow = canManage && profile.status !== 'deactivated';

  const action = isShown ? (
    <Button
      variant="secondary"
      onClick={() => hide.mutate(profile.id)}
      isLoading={hide.isPending}
      loadingLabel="Hiding…"
    >
      Hide details
    </Button>
  ) : canShow ? (
    <Button variant="secondary" onClick={onShow} aria-haspopup="dialog">
      Show details
    </Button>
  ) : null;

  return (
    <ProfileCard
      index={1}
      title="Contact details"
      subtitle={
        isShown && contact.shown
          ? `Shown to you until ${formatTime(contact.shown.until)}.`
          : 'Masked to protect privacy.'
      }
      action={action}
    >
      <Facts
        rows={[
          {
            label: 'Email',
            value: isShown && contact.shown ? contact.shown.email : contact.maskedEmail,
          },
          {
            label: 'Phone',
            value:
              (isShown && contact.shown ? contact.shown.phone : contact.maskedPhone) ?? NO_PHONE,
          },
        ]}
      />
    </ProfileCard>
  );
}

/** "About you" in the candidate's own words: plain text, line breaks kept, never HTML. */
function AboutYou({ text }: { text: string | null }) {
  return (
    <div className="flex flex-col gap-1 border-t border-line pt-3">
      <h3 className="text-body-sm text-fg-secondary">About them, in their words</h3>
      <p
        className={
          text
            ? 'text-body-sm break-words whitespace-pre-line text-fg'
            : 'text-body-sm text-fg-secondary'
        }
      >
        {text ?? 'Not written yet'}
      </p>
    </div>
  );
}

/** Profile view: About and Contact details, then Account and Plan. */
export function ProfileTab({
  profile,
  canManage,
  onShowContact,
  onChangePlan,
  onSignOutEverywhere,
  onResetTwoStep,
}: {
  profile: UserProfile;
  canManage: boolean;
  onShowContact: () => void;
  onChangePlan: () => void;
  /** "Sign out of all devices" (a reason and the emailed code). */
  onSignOutEverywhere: () => void;
  /** "Turn off two-step" for a lost phone (a reason and the emailed code). */
  onResetTwoStep: () => void;
}) {
  const { about, account } = profile;
  return (
    <Columns
      main={
        <>
          <ProfileCard title="About">
            <Facts
              rows={[
                {
                  label: 'Country',
                  value: about.country ? (
                    <>
                      <Flag code={about.country.code} />
                      {about.country.name}
                    </>
                  ) : (
                    NOT_GIVEN
                  ),
                },
                { label: 'State or region', value: about.region ?? NOT_GIVEN },
                { label: 'Time zone', value: formatTimeZone(about.timezone) },
                {
                  label: 'Languages',
                  value: about.languages.length > 0 ? about.languages.join(', ') : NOT_GIVEN,
                },
                { label: 'Profession', value: about.profession ?? NOT_GIVEN },
                { label: 'Educational level', value: about.educationLevel ?? NOT_GIVEN },
                { label: 'Study times', value: formatStudyTimes(about.studyTimes) },
                { label: 'Session length', value: formatSessionLength(about.sessionMinutes) },
                {
                  label: 'Partner level',
                  value: about.partnerLevel ? PARTNER_LEVEL_LABELS[about.partnerLevel] : NOT_GIVEN,
                },
              ]}
            />
            <AboutYou text={about.aboutYou} />
          </ProfileCard>
          <ContactCard profile={profile} canManage={canManage} onShow={onShowContact} />
        </>
      }
      side={
        <>
          <ProfileCard index={2} title="Account">
            <Facts
              rows={[
                { label: 'Status', value: STATUS_LABELS[profile.status] },
                { label: 'Joined', value: formatDay(profile.joinedAt) },
                { label: 'Sign-in', value: formatSignIn(account.signIn) },
                { label: 'Open sessions', value: formatOpenSessions(account.openSessions) },
              ]}
            />
          </ProfileCard>
          <ProfileCard
            index={3}
            title="Plan"
            subtitle="Set by administrators until billing exists."
            action={
              canManage && profile.status !== 'deactivated' ? (
                <Button variant="secondary" onClick={onChangePlan} aria-haspopup="dialog">
                  Change plan
                </Button>
              ) : null
            }
          >
            <Facts
              rows={[
                {
                  label: 'Plan',
                  value: <Badge tone={PLAN_TONES[profile.plan]}>{PLAN_LABELS[profile.plan]}</Badge>,
                },
                {
                  label: 'Study groups',
                  value: profile.plan === 'plus' ? 'Can create and join' : 'Can join only',
                },
              ]}
            />
            <p className="text-caption text-fg-secondary">{PLAN_SUMMARIES[profile.plan]}</p>
          </ProfileCard>
          <SignInCard
            index={4}
            profile={profile}
            canManage={canManage}
            onSignOutEverywhere={onSignOutEverywhere}
            onResetTwoStep={onResetTwoStep}
          />
          <DataExportsCard index={5} exports={account.dataExports} />
        </>
      }
    />
  );
}
