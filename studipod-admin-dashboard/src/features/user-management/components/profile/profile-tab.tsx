'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Flag } from '@/components/ui/flag';

import type { UserProfile } from '../../api/contract';
import { useHideContact } from '../../api/queries';
import { PLAN_LABELS, STATUS_LABELS, formatDay, formatTime } from '../../lib/format';
import {
  NOT_GIVEN,
  NO_VALUE,
  formatOpenSessions,
  formatSignIn,
  formatStudyTimes,
  formatTimeZone,
  restrictionBanner,
} from './present';
import { Columns, Facts, ProfileCard, enter } from './profile-ui';

/** The phone number isn't collected yet; this is what shows in its place. */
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

/** Profile view: About and Contact details, then Account and Subscription. */
export function ProfileTab({
  profile,
  canManage,
  onShowContact,
}: {
  profile: UserProfile;
  canManage: boolean;
  onShowContact: () => void;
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
                { label: 'Time zone', value: formatTimeZone(about.timezone) },
                {
                  label: 'Languages',
                  value: about.languages.length > 0 ? about.languages.join(', ') : NOT_GIVEN,
                },
                { label: 'Profession', value: about.profession ?? NOT_GIVEN },
                { label: 'Educational level', value: about.educationLevel ?? NOT_GIVEN },
                { label: 'Study times', value: formatStudyTimes(about.studyTimes) },
              ]}
            />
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
                {
                  label: 'Verification',
                  value: account.emailConfirmedAt ? 'Email confirmed' : 'Email not confirmed',
                },
                { label: 'Joined', value: formatDay(profile.joinedAt) },
                { label: 'Sign-in', value: formatSignIn(account.signIn) },
                { label: 'Open sessions', value: formatOpenSessions(account.openSessions) },
              ]}
            />
          </ProfileCard>
          <ProfileCard index={3} title="Subscription">
            <Facts
              rows={[
                { label: 'Plan', value: PLAN_LABELS[profile.plan] },
                { label: 'Renews', value: NO_VALUE },
              ]}
            />
            <Link
              href="/billing"
              className="w-fit rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              Open in Billing
            </Link>
          </ProfileCard>
        </>
      }
    />
  );
}
