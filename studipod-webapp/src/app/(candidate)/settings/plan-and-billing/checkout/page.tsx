import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CheckoutRoute } from '@/features/subscriptions/components/checkout-route';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaCheckout') };
}

export default function CheckoutPage() {
  return (
    <PageTransition>
      {/* The query is read in the browser, so the page is static. */}
      <Suspense>
        <CheckoutRoute />
      </Suspense>
    </PageTransition>
  );
}
