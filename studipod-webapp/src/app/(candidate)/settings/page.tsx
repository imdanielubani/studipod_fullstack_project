import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SettingsHome } from '@/features/settings/components/settings-page';
import { parseSettingsPreview } from '@/features/settings/lib/sample-settings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Settings');
  return { title: t('metaTitle') };
}

type SettingsPageProps = { searchParams: Promise<{ preview?: string | string[] }> };

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const preview = parseSettingsPreview((await searchParams).preview);
  return (
    <PageTransition>
      <SettingsHome key={preview} preview={preview} />
    </PageTransition>
  );
}
