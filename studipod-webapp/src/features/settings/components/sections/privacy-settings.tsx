'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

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

/**
 * Privacy & visibility (design "Settings — privacy & visibility"): who can find you, what your
 * card shows, and messages and data. Each change applies straight away. Hiding your online
 * status hides everyone else's from you too; Analytics cookies are shared with Cookie settings.
 * Online status and "Who can message you" are kept by Messages.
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
  const analytics = useSettingsStore((state) => state.cookies.analytics);
  const update = useSettingsStore((state) => state.update);
  // Kept by Messages; the store holds them with the sample (and until they load).
  const messaging = useMessagingSettings();
  const showOnline = messaging.showOnline ?? privacy.showOnline;
  const readReceipts = messaging.readReceipts ?? privacy.readReceipts;
  const whoCanMessage = messaging.whoCanMessage
    ? POLICY_FROM_API[messaging.whoCanMessage]
    : privacy.whoCanMessage;

  const change = (patch: Partial<Privacy>) => {
    update('privacy', patch);
    toast('settings-saved', tc('savedTitle'), tc('savedBody'));
  };

  const profession =
    labelOf(PROFESSIONS, profile.professionId) || labelOf(CATEGORIES, profile.categoryId);
  const education =
    EDUCATION_LEVELS.find((level) => level.id === profile.educationId)?.shortLabel ?? '';

  return (
    <div className="flex flex-col gap-4">
      <SettingsCard title={t('findTitle')} subtitle={t('findSubtitle')} titleId={findTitleId}>
        <div role="radiogroup" aria-labelledby={findTitleId} className="flex flex-col gap-2">
          {VISIBILITIES.map((option) => (
            <RadioCard
              key={option}
              name="settings-visibility"
              value={option}
              checked={privacy.visibility === option}
              onChange={() => change({ visibility: option })}
              title={t(`visibility.${option}`)}
              badge={
                option === 'same-exam' ? <Pill tone="success">{t('recommended')}</Pill> : undefined
              }
              description={t(`visibilityHint.${option}`, { exam: SAMPLE_EXAM.name })}
            />
          ))}
        </div>
      </SettingsCard>

      <SettingsCard title={t('showsTitle')} titleId={showsTitleId}>
        <div className="flex flex-col divide-y divide-line [&>*]:py-3 [&>*:first-child]:pt-0 [&>*:last-child]:pb-0">
          <Switch
            label={t('profession')}
            description={profession}
            checked={privacy.showProfession}
            onChange={(showProfession) => change({ showProfession })}
          />
          <Switch
            label={t('education')}
            description={education}
            checked={privacy.showEducation}
            onChange={(showEducation) => change({ showEducation })}
          />
          <Switch
            label={t('exam')}
            description={examLabel()}
            checked={privacy.showExam}
            onChange={(showExam) => change({ showExam })}
          />
          <Switch
            label={t('availability')}
            description={t('availabilityValue')}
            checked={privacy.showAvailability}
            onChange={(showAvailability) => change({ showAvailability })}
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
            checked={privacy.useActivity}
            onChange={(useActivity) => change({ useActivity })}
          />
          <Switch
            label={t('analytics')}
            description={t('analyticsHint')}
            checked={analytics}
            onChange={(isOn) => {
              update('cookies', { analytics: isOn });
              toast('settings-saved', tc('savedTitle'), tc('savedBody'));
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
