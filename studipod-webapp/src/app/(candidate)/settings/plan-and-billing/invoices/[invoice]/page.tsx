import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { InvoicePage } from '@/features/subscriptions/components/invoice-page';

type InvoiceRouteProps = { params: Promise<{ invoice: string }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaInvoice') };
}

export default async function InvoiceRoute({ params }: InvoiceRouteProps) {
  const { invoice } = await params;
  return (
    <PageTransition>
      <InvoicePage number={decodeURIComponent(invoice)} />
    </PageTransition>
  );
}
