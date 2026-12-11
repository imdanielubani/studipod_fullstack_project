import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SessionGate } from '@/features/authentication/components/session-gate';
import { AccountRestoredView } from '@/features/settings/components/account-status-views';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings.Account');
  return { title: t('restoredMeta'), robots: { index: false, follow: false } };
}

export default function Page() {
  return (
    <SessionGate>
      <AccountRestoredView />
    </SessionGate>
  );
}
