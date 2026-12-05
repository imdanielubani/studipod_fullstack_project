import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { SettingsSectionPage } from '@/features/settings/components/settings-page';
import { parseSettingsPreview } from '@/features/settings/lib/sample-settings';
import { sectionForSlug } from '@/features/settings/lib/sections';

type SectionPageProps = {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ preview?: string | string[] }>;
};

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const section = sectionForSlug((await params).section);
  if (!section) return {};
  const t = await getTranslations('Settings.Nav.items');
  return { title: t(section) };
}

export default async function SectionPage({ params, searchParams }: SectionPageProps) {
  const section = sectionForSlug((await params).section);
  if (!section) notFound();
  const preview = parseSettingsPreview((await searchParams).preview);
  return (
    <PageTransition>
      <SettingsSectionPage key={`${section}-${preview}`} section={section} preview={preview} />
    </PageTransition>
  );
}
