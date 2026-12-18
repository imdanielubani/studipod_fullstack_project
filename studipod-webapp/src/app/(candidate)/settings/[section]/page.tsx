import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { SettingsSectionRoute } from '@/features/settings/components/settings-routes';
import { sectionForSlug, settingsHref, SETTINGS_SECTIONS } from '@/features/settings/lib/sections';

type SectionPageProps = { params: Promise<{ section: string }> };

/** Every section is built ahead (Plan & billing has its own page); others still 404. */
export function generateStaticParams(): { section: string }[] {
  return SETTINGS_SECTIONS.filter((section) => section !== 'plan').map((section) => ({
    section: settingsHref(section).split('/').pop() ?? section,
  }));
}

export async function generateMetadata({ params }: SectionPageProps): Promise<Metadata> {
  const section = sectionForSlug((await params).section);
  if (!section) return {};
  const t = await getTranslations('Settings.Nav.items');
  return { title: t(section) };
}

export default async function SectionPage({ params }: SectionPageProps) {
  const section = sectionForSlug((await params).section);
  if (!section) notFound();
  return (
    <PageTransition>
      <Suspense>
        <SettingsSectionRoute section={section} />
      </Suspense>
    </PageTransition>
  );
}
