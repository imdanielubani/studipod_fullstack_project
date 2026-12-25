import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PageTransition } from '@/components/motion/page-transition';
import { CheckoutCancelled } from '@/features/subscriptions/components/checkout-result';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaCancelled') };
}

/** Where Stripe Checkout sends the browser when they leave without paying. */
export default function CheckoutCancelledPage() {
  return (
    <PageTransition>
      <CheckoutCancelled />
    </PageTransition>
  );
}
