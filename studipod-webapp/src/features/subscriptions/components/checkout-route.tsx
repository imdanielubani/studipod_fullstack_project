'use client';

import { useRouteSearchParams } from '@/hooks/use-route-search-params';

import { Checkout } from './checkout';

/** `/settings/plan-and-billing/checkout?period=annual`, read in the browser. */
export function CheckoutRoute() {
  const raw = useRouteSearchParams().period;
  const period = (Array.isArray(raw) ? raw[0] : raw) === 'annual' ? 'annual' : 'monthly';
  return <Checkout key={period} startingPeriod={period} />;
}
