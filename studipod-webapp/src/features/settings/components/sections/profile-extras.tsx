'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { TextField } from '@/components/ui/text-field';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';

import { findCountry, findRegion } from '../../lib/sample-settings';
import { settingsHref } from '../../lib/sections';
import { useSettingsStore } from '../../lib/settings-store';
import { Hint } from '../settings-ui';

const LINK =
  'rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';

/** "View my profile" beside the Profile card title: opens your profile as others see it. */
export function ViewProfileLink() {
  const t = useTranslations('Settings.Profile');
  return (
    <Link
      href={SHELL_ROUTES.profile}
      className={`flex shrink-0 items-center gap-1 text-body-sm ${LINK}`}
    >
      {t('viewProfile')}
      <ShellIcon name="chev-right" size={14} />
    </Link>
  );
}

/**
 * Name and Place as partners see them (design 20B · 10, "Edit profile"). Both are read only
 * here: your name comes from Personal information, your place from Location & timezone.
 */
export function IdentityFields() {
  const t = useTranslations('Settings.Profile');
  const personal = useSettingsStore((state) => state.personal);
  const location = useSettingsStore((state) => state.location);
  const country = findCountry(location.countryCode);
  const region = findRegion(country, location.regionId);
  return (
    <div className="flex flex-col gap-4 @md:flex-row">
      <div className="flex flex-col gap-1.5 @md:flex-1">
        <TextField
          appearance="outline"
          label={t('name')}
          value={`${personal.firstName} ${personal.lastName}`}
          readOnly
          disabled
        />
        <Hint>
          {t('nameHintLead')}{' '}
          <Link href={settingsHref('personal')} className={LINK}>
            {t('nameHintLink')}
          </Link>
        </Hint>
      </div>
      <div className="flex flex-col gap-1.5 @md:flex-1">
        <TextField
          appearance="outline"
          label={t('place')}
          value={`${region.name}, ${country.name}`}
          readOnly
          disabled
        />
        <Hint>
          {t('placeHintLead')}{' '}
          <Link href={settingsHref('location')} className={LINK}>
            {t('placeHintLink')}
          </Link>
        </Hint>
      </div>
    </div>
  );
}

/** Splits the form: who you are above, what you match on below. */
export function StudyDetailsHeading() {
  const t = useTranslations('Settings.Profile');
  return (
    <div className="flex flex-col gap-0.5 border-t border-line pt-4 md:pt-5">
      <h3 className="text-body-lg font-semibold text-fg">{t('studyDetails')}</h3>
      <p className="text-body-sm text-fg-secondary">{t('studyDetailsBody')}</p>
    </div>
  );
}

/** What your profile shows, and where to choose it (Privacy & visibility). */
export function ProfileShowsCard() {
  const t = useTranslations('Settings.Profile');
  return (
    <aside className="flex animate-enter gap-3 rounded-2xl border border-line bg-info-subtle p-4 md:p-5">
      <ShellIcon name="eye-off" size={20} className="mt-0.5 shrink-0 text-icon-brand" />
      <div className="flex flex-col gap-1">
        <h3 className="text-body-md font-semibold text-fg">{t('showsTitle')}</h3>
        <p className="text-body-sm text-fg-secondary">{t('showsBody')}</p>
        <Link href={settingsHref('privacy')} className={`mt-1 w-fit text-body-sm ${LINK}`}>
          {t('showsLink')}
        </Link>
      </div>
    </aside>
  );
}
