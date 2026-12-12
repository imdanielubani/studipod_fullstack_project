'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { RadioCard } from '@/components/ui/radio-card';
import { SelectField } from '@/components/ui/select-field';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/ui/toast';
import { usePresenceSetting } from '@/features/messaging/hooks/use-presence-setting';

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
const MESSAGE_POLICIES: readonly MessagePolicy[] = ['partners-groups', 'partners', 'everyone'];

/**
 * Privacy & visibility (design "Settings — privacy & visibility"): who can find you, what your
 * card shows, and messages and data. Each change applies straight away. Hiding your online
 * status hides everyone else's from you too; Analytics cookies are shared with Cookie settings.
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
  // Online status is kept by Messages; the store holds it with the sample (and until it loads).
  const presence = usePresenceSetting();
  const showOnline = presence.showOnline ?? privacy.showOnline;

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
              void presence.save(next).then((isSaved) => {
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
          value={privacy.whoCanMessage}
          onChange={(policy) => change({ whoCanMessage: policy as MessagePolicy })}
        />
        <p className="-mt-2 text-caption text-fg-secondary">
          {t(`messagePolicyHint.${privacy.whoCanMessage}`)}
        </p>
        <div className="flex flex-col divide-y divide-line border-t border-line [&>*]:py-3 [&>*:last-child]:pb-0">
          <Switch
            label={t('readReceipts')}
            description={t('readReceiptsHint')}
            checked={privacy.readReceipts}
            onChange={(readReceipts) => change({ readReceipts })}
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
