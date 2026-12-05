import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { TermsDocumentPage } from '@/features/settings/components/settings-page';
import { isTermsDocument, sectionForSlug } from '@/features/settings/lib/sections';

type DocumentPageProps = { params: Promise<{ section: string; document: string }> };

/** Only Terms & privacy has pages under it: `/settings/terms/<document>`. */
async function documentFrom(params: DocumentPageProps['params']) {
  const { section, document } = await params;
  return sectionForSlug(section) === 'terms' && isTermsDocument(document) ? document : null;
}

export async function generateMetadata({ params }: DocumentPageProps): Promise<Metadata> {
  const document = await documentFrom(params);
  if (!document) return {};
  const t = await getTranslations('Settings.Terms.documents');
  return { title: t(document) };
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  const document = await documentFrom(params);
  if (!document) notFound();
  return (
    <PageTransition>
      <TermsDocumentPage document={document} />
    </PageTransition>
  );
}
