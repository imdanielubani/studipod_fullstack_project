import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AccountRestoredView } from '@/features/settings/components/account-status-views';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings.Account');
  return { title: t('restoredMeta') };
}

export default function Page() {
  return <AccountRestoredView />;
}
