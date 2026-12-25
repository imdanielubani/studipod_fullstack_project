import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { isLegalDocument } from '@/features/legal/api/contract';
import { PublicLegalPage } from '@/features/legal/components/public-legal-page';

type LegalPageProps = { params: Promise<{ document: string }> };

async function documentFrom(params: LegalPageProps['params']) {
  const { document } = await params;
  return isLegalDocument(document) ? document : null;
}

export async function generateMetadata({ params }: LegalPageProps): Promise<Metadata> {
  const document = await documentFrom(params);
  if (!document) return {};
  const t = await getTranslations('Settings.Terms.documents');
  return { title: t(document) };
}

/** `/legal/<document>`: Terms, Privacy and the other policies, readable without logging in. */
export default async function LegalPage({ params }: LegalPageProps) {
  const document = await documentFrom(params);
  if (!document) notFound();
  const t = await getTranslations('Settings.Terms.documents');
  return <PublicLegalPage documentKey={document} fallbackTitle={t(document)} />;
}
