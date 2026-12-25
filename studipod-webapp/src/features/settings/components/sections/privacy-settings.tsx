'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { RadioCard } from '@/components/ui/radio-card';
import { SelectField } from '@/components/ui/select-field';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/ui/toast';
import type { MessagePolicy as ApiMessagePolicy } from '@/features/messaging/api';
import { useMessagingSettings } from '@/features/messaging/hooks/use-messaging-settings';

import {
  CATEGORIES,
  EDUCATION_LEVELS,
  PROFESSIONS,
  SAMPLE_EXAM,
  examLabel,
  labelOf,
} from '../../lib/sample-settings';
import { useSaveCookieChoices } from '../../hooks/use-cookie-choices';
import {
  useProfileVisibility,
  type ProfileDetails,
  type ProfileVisibility,
} from '../../hooks/use-profile-visibility';
import { termsDocumentHref } from '../../lib/sections';
import {
  useSettingsStore,
  type MessagePolicy,
  type Privacy,
  type Visibility,
} from '../../lib/settings-store';
import { Pill, SettingsCard, useSettingsToast } from '../settings-ui';

const VISIBILITIES: readonly Visibility[] = ['same-exam', 'everyone', 'invite-only'];
const MESSAGE_POLICIES: readonly MessagePolicy[] = ['everyone', 'partners-groups', 'partners'];

/** The Messages API's names for "Who can message you". */
const POLICY_TO_API: Record<MessagePolicy, ApiMessagePolicy> = {
  everyone: 'everyone',
  'partners-groups': 'partnersGroups',
  partners: 'partners',
};
const POLICY_FROM_API: Record<ApiMessagePolicy, MessagePolicy> = {
  everyone: 'everyone',
  partnersGroups: 'partners-groups',
  partners: 'partners',
};

/** The sample's own details, for the switches' descriptions without an API. */
function sampleDetails(
  profile: ReturnType<typeof useSettingsStore.getState>['profile'],
  availability: string,
): ProfileDetails {
  return {
    profession:
      labelOf(PROFESSIONS, profile.professionId) || labelOf(CATEGORIES, profile.categoryId),
    education: EDUCATION_LEVELS.find((level) => level.id === profile.educationId)?.shortLabel ?? '',
    exam: examLabel(),
    examName: SAMPLE_EXAM.name,
    studyDays: availability,
  };
}

/**
 * Privacy & visibility (design "Settings — privacy & visibility"): who can find you, what your
 * card shows, and messages and data. Each change applies straight away and goes back, with a
 * note, if it can't be saved. Hiding your online status hides everyone else's from you too;
 * Analytics cookies are shared with Cookie settings and the cookie banner, and saved to the
 * account (`useSaveCookieChoices`).
 * With an API: who can find you, what your profile shows and "Use my activity" are kept with
 * the onboarding visibility answer (`useProfileVisibility`); online status, read receipts and
 * "Who can message you" by Messages (`useMessagingSettings`).
 */
export function PrivacySettings() {
  const t = useTranslations('Settings.Privacy');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const findTitleId = useId();
  const showsTitleId = useId();
  const messagesTitleId = useId();
  const privacy = useSettingsStore((state) => state.privacy);
  const profile = useSettingsStore((state) => state.profile);
  const cookies = useSettingsStore((state) => state.cookies);
  const analytics = cookies.analytics;
  const saveCookies = useSaveCookieChoices();
  const tCookies = useTranslations('Settings.Terms.Cookies');
  const update = useSettingsStore((state) => state.update);
  // Kept by Messages; the store holds them with the sample (and until they load).
  const messaging = useMessagingSettings();
  const showOnline = messaging.showOnline ?? privacy.showOnline;
  const readReceipts = messaging.readReceipts ?? privacy.readReceipts;
  const whoCanMessage = messaging.whoCanMessage
    ? POLICY_FROM_API[messaging.whoCanMessage]
    : privacy.whoCanMessage;

  // Kept with the onboarding answer; the store holds them with the sample.
  const visibilityState = useProfileVisibility();
  const isLive = visibilityState.isLive;
  const choices: ProfileVisibility = isLive ? visibilityState.choices : privacy;
  const isProfileBusy = isLive && visibilityState.status !== 'ready';
  const details: ProfileDetails | null = isLive
    ? visibilityState.details
    : sampleDetails(profile, t('availabilityValue'));

  const change = (patch: Partial<Privacy>) => {
    update('privacy', patch);
    toast('settings-saved', tc('savedTitle'), tc('savedBody'));
  };

  /** Who can find you and what your profile shows: saved by the API when there is one. */
  const changeProfile = (patch: Partial<ProfileVisibility>) => {
    if (!visibilityState.isLive) {
      change(patch);
      return;
    }
    toast('settings-saved', tc('savedTitle'), tc('savedBody'));
    void visibilityState.save(patch).then((isSaved) => {
      if (isSaved) return;
      notify.error({
        id: 'settings-saved',
        title: t('visibilityFailedTitle'),
        description: t('visibilityFailedBody'),
        dismissLabel: tc('dismiss'),
      });
    });
  };

  const notAdded = t('notAdded');
  const examName = details?.examName || t('yourExam');
  const studyDays = isLive
    ? details?.studyDays
      ? t('availabilityDays', { days: details.studyDays })
      : t('availabilityNone')
    : (details?.studyDays ?? '');

  return (
    <div className="flex flex-col gap-4">
      {isLive && visibilityState.status === 'error' ? (
        <Alert
          tone="danger"
          title={t('loadFailedTitle')}
          actions={
            <AlertAction icon="refresh" onClick={visibilityState.retry}>
              {t('tryAgain')}
            </AlertAction>
          }
        >
          {t('loadFailedBody')}
        </Alert>
      ) : null}

      <SettingsCard title={t('findTitle')} subtitle={t('findSubtitle')} titleId={findTitleId}>
        <div
          role="radiogroup"
          aria-labelledby={findTitleId}
          aria-busy={isProfileBusy || undefined}
          className="flex flex-col gap-2"
        >
          {VISIBILITIES.map((option) => (
            <RadioCard
              key={option}
              name="settings-visibility"
              value={option}
              checked={choices.visibility === option}
              disabled={isProfileBusy}
              onChange={() => changeProfile({ visibility: option })}
              title={t(`visibility.${option}`)}
              badge={
                option === 'same-exam' ? <Pill tone="success">{t('recommended')}</Pill> : undefined
              }
              description={t(`visibilityHint.${option}`, { exam: examName })}
            />
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title={t('showsTitle')} titleId={showsTitleId}>
        <div
          aria-busy={isProfileBusy || undefined}
          className="flex flex-col divide-y divide-line [&>*]:py-3 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0"
        >
          <Switch
            label={t('profession')}
            description={details ? details.profession || notAdded : undefined}
            checked={choices.showProfession}
            disabled={isProfileBusy}
            onChange={(showProfession) => changeProfile({ showProfession })}
          />
          <Switch
            label={t('education')}
            description={details ? details.education || notAdded : undefined}
            checked={choices.showEducation}
            disabled={isProfileBusy}
            onChange={(showEducation) => changeProfile({ showEducation })}
          />
          <Switch
            label={t('exam')}
            description={details ? details.exam || notAdded : undefined}
            checked={choices.showExam}
            disabled={isProfileBusy}
            onChange={(showExam) => changeProfile({ showExam })}
          />
          <Switch
            label={t('availability')}
            description={details ? studyDays : undefined}
            checked={choices.showAvailability}
            disabled={isProfileBusy}
            onChange={(showAvailability) => changeProfile({ showAvailability })}
          />
          <Switch
            label={t('online')}
            description={showOnline ? t('onlineOn') : t('onlineOff')}
            checked={showOnline}
            onChange={(next) => {
              update('privacy', { showOnline: next });
              toast(
                'settings-online',
                next ? t('onlineShownTitle') : t('onlineHiddenTitle'),
                next ? t('onlineShownBody') : t('onlineHiddenBody'),
              );
              void messaging.save({ showOnline: next }).then((isSaved) => {
                if (isSaved) return;
                update('privacy', { showOnline: !next });
                notify.error({
                  id: 'settings-online',
                  title: t('onlineFailedTitle'),
                  description: t('onlineFailedBody'),
                  dismissLabel: tc('dismiss'),
                });
              });
            }}
          />
        </div>
      </SettingsCard>

      <SettingsCard title={t('messagesTitle')} titleId={messagesTitleId}>
        <SelectField
          appearance="outline"
          label={t('whoCanMessage')}
          placeholder={t('whoCanMessage')}
          sheetTitle={t('whoCanMessage')}
          closeLabel={tc('close')}
          options={MESSAGE_POLICIES.map((policy) => ({
            value: policy,
            label: t(`messagePolicies.${policy}`),
          }))}
          value={whoCanMessage}
          onChange={(value) => {
            const policy = value as MessagePolicy;
            const before = whoCanMessage;
            change({ whoCanMessage: policy });
            void messaging.save({ whoCanMessage: POLICY_TO_API[policy] }).then((isSaved) => {
              if (isSaved) return;
              update('privacy', { whoCanMessage: before });
              notify.error({
                id: 'settings-saved',
                title: t('messagePolicyFailedTitle'),
                description: t('messagePolicyFailedBody'),
                dismissLabel: tc('dismiss'),
              });
            });
          }}
        />
        <p key={whoCanMessage} className="-mt-2 animate-fade-in text-caption text-fg-secondary">
          {t(`messagePolicyHint.${whoCanMessage}`)}
        </p>
        <div className="flex flex-col divide-y divide-line border-t border-line [&>*]:py-3 [&>*:last-child]:pb-0">
          <Switch
            label={t('readReceipts')}
            description={readReceipts ? t('readReceiptsHint') : t('readReceiptsOffHint')}
            checked={readReceipts}
            onChange={(next) => {
              change({ readReceipts: next });
              void messaging.save({ readReceipts: next }).then((isSaved) => {
                if (isSaved) return;
                update('privacy', { readReceipts: !next });
                notify.error({
                  id: 'settings-saved',
                  title: t('readReceiptsFailedTitle'),
                  description: t('readReceiptsFailedBody'),
                  dismissLabel: tc('dismiss'),
                });
              });
            }}
          />
          <Switch
            label={t('activity')}
            description={t('activityHint')}
            checked={choices.useActivity}
            disabled={isProfileBusy}
            onChange={(useActivity) => changeProfile({ useActivity })}
          />
          <Switch
            label={t('analytics')}
            description={t('analyticsHint')}
            checked={analytics}
            onChange={(isOn) => {
              toast('settings-saved', tc('savedTitle'), tc('savedBody'));
              void saveCookies({ ...cookies, analytics: isOn }, 'settings').then((isSaved) => {
                if (isSaved) return;
                notify.error({
                  id: 'settings-saved',
                  title: tCookies('failedTitle'),
                  description: tCookies('failedBody'),
                  dismissLabel: tc('dismiss'),
                });
              });
            }}
          />
        </div>
        <Link
          href={termsDocumentHref('privacy')}
          className="self-start text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
        >
          {t('policyLink')}
        </Link>
      </SettingsCard>
    </div>
  );
}
