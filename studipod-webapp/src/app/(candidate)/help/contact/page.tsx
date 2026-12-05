import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { ContactSupport } from '@/features/settings/components/help/contact-support';
import { parseSettingsPreview } from '@/features/settings/lib/sample-settings';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Help.Contact');
  return { title: t('title') };
}

type ContactPageProps = { searchParams: Promise<{ preview?: string | string[] }> };

export default async function ContactPage({ searchParams }: ContactPageProps) {
  const preview = parseSettingsPreview((await searchParams).preview);
  return (
    <PageTransition>
      <ContactSupport key={preview} preview={preview} />
    </PageTransition>
  );
}
