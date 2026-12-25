import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PageTransition } from '@/components/motion/page-transition';
import { CheckoutSuccess } from '@/features/subscriptions/components/checkout-result';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Billing');
  return { title: t('metaSuccess') };
}

/** Where Stripe Checkout sends the browser after paying (`?session_id=`). */
export default function CheckoutSuccessPage() {
  return (
    <PageTransition>
      {/* The session id is read in the browser, so the page is static. */}
      <Suspense>
        <CheckoutSuccess />
      </Suspense>
    </PageTransition>
  );
}
