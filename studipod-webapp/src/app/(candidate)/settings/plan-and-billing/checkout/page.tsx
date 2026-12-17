import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { Checkout } from '@/features/subscriptions/components/checkout';

type CheckoutPageProps = { searchParams: Promise<{ period?: string | string[] }> };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaCheckout') };
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const raw = (await searchParams).period;
  const period = (Array.isArray(raw) ? raw[0] : raw) === 'annual' ? 'annual' : 'monthly';
  return (
    <PageTransition>
      <Checkout key={period} startingPeriod={period} />
    </PageTransition>
  );
}
