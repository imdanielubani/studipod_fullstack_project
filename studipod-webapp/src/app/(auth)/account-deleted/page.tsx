import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { AccountDeletedView } from '@/features/authentication/components/account-deleted-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Auth.Deleted');
  return { title: t('metaTitle') };
}

export default function Page() {
  return <AccountDeletedView />;
}
