'use client';

import { useTranslations } from 'next-intl';

import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { AccountStanding } from '@/features/moderation/components/account-standing';
import { NotificationPreferences } from '@/features/notifications/components/notification-preferences';
import { PlanBilling } from '@/features/subscriptions/components/plan-billing';

import type { SettingsPreview } from '../lib/sample-settings';
import { settingsHref, type SettingsSection, type TermsDocument } from '../lib/sections';
import { SettingsHomeView } from './home/settings-home';
import { PhoneTitle } from './settings-frame';
import { SettingsSkeleton } from './settings-ui';
import { ConnectedAccounts } from './sections/connected-accounts';
import { DeleteAccount } from './sections/delete-account';
import { DownloadData } from './sections/download-data';
import { LanguageSettings } from './sections/language-settings';
import { LocationSettings } from './sections/location-settings';
import { MutedAndBlocked } from './sections/muted-and-blocked';
import { PersonalInformation } from './sections/personal-information';
import { PrivacySettings } from './sections/privacy-settings';
import { ProfileSettings } from './sections/profile-settings';
import { SecuritySettings } from './sections/security-settings';
import { TermsDocumentView, TermsSettings } from './sections/terms-settings';

type SectionProps = { preview: SettingsPreview };

const SECTIONS: Record<SettingsSection, (props: SectionProps) => React.ReactNode> = {
  personal: PersonalInformation,
  profile: ProfileSettings,
  location: LocationSettings,
  security: SecuritySettings,
  connected: ConnectedAccounts,
  standing: AccountStanding,
  notifications: NotificationPreferences,
  language: LanguageSettings,
  privacy: PrivacySettings,
  blocked: MutedAndBlocked,
  plan: PlanBilling,
  data: DownloadData,
  delete: DeleteAccount,
  terms: TermsSettings,
};

function SectionBody({ section, preview }: { section: SettingsSection; preview: SettingsPreview }) {
  if (preview === 'loading') return <SettingsSkeleton />;
  const Section = SECTIONS[section];
  return <Section preview={preview} />;
}

/** `/settings`: the Settings home on every screen (phones add the top bar and tab bar). */
export function SettingsHome({ preview }: SectionProps) {
  const t = useTranslations('Settings');
  return (
    <>
      <PhoneTitle title={t('title')} backHref={SHELL_ROUTES.home} hasTabBar />
      {preview === 'loading' ? <SettingsSkeleton /> : <SettingsHomeView />}
    </>
  );
}

/** `/settings/<section>`: on phones a pushed page with Back to the menu. */
export function SettingsSectionPage({
  section,
  preview,
}: {
  section: SettingsSection;
  preview: SettingsPreview;
}) {
  const t = useTranslations('Settings.Nav');
  const title = section === 'blocked' ? t('pageTitles.blocked') : t(`items.${section}`);
  return (
    <>
      <PhoneTitle title={title} backHref={SHELL_ROUTES.settings} />
      <SectionBody section={section} preview={preview} />
    </>
  );
}

/** `/settings/terms/<document>`: Back goes to Terms & privacy. */
export function TermsDocumentPage({ document }: { document: TermsDocument }) {
  const t = useTranslations('Settings.Terms.documents');
  return (
    <>
      <PhoneTitle title={t(document)} backHref={settingsHref('terms')} />
      <TermsDocumentView document={document} />
    </>
  );
}
