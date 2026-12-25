'use client';

import { useRouteSearchParams, type SearchParamValue } from '@/hooks/use-route-search-params';

import type { BillingInterval } from '../api/contract';
import { Checkout } from './checkout';

export const DEFAULT_CHECKOUT_PLAN = 'plus';

const first = (value: SearchParamValue) => (Array.isArray(value) ? value[0] : value);

/** `?plan=plus&interval=year` as the plan and interval to buy (Plus, monthly by default). */
export function parseCheckoutQuery(params: {
  plan?: SearchParamValue;
  interval?: SearchParamValue;
}): { planKey: string; interval: BillingInterval } {
  const plan = first(params.plan)?.trim().toLowerCase();
  return {
    planKey: plan && /^[a-z][a-z0-9-]{1,39}$/.test(plan) ? plan : DEFAULT_CHECKOUT_PLAN,
    interval: first(params.interval) === 'year' ? 'year' : 'month',
  };
}

/** `/settings/plan-and-billing/checkout?plan=…&interval=…`, read in the browser. */
export function CheckoutRoute() {
  const { planKey, interval } = parseCheckoutQuery(useRouteSearchParams());
  return <Checkout key={`${planKey}-${interval}`} planKey={planKey} interval={interval} />;
}
