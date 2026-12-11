import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import { BrandingPage } from '@/features/email-settings/components/branding-page';
import { isAudience } from '@/features/email-settings/lib/format';

export const metadata: Metadata = { title: 'Email branding' };

export default async function EmailBrandingRoute({
  params,
}: PageProps<'/settings/email-templates/branding/[audience]'>) {
  const { audience } = await params;
  if (!isAudience(audience)) notFound();
  return <BrandingPage audience={audience} />;
}
