'use client';

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { notify } from '@/components/ui/toast';
import { ApiError } from '@/lib/api/api-error';

import { BILLING_ERROR_CODES, loadBillingApi, type BillingMe, type CheckoutInput } from '../api';
import {
  beginCheckout,
  goToStripe,
  openPortalOutcome,
  type CheckoutOutcome,
  type PortalOutcome,
} from '../lib/checkout-flow';

export const billingKeys = {
  all: ['billing'] as const,
  plans: () => [...billingKeys.all, 'plans'] as const,
  me: () => [...billingKeys.all, 'me'] as const,
  invoices: () => [...billingKeys.all, 'invoices'] as const,
  invoice: (id: string) => [...billingKeys.all, 'invoice', id] as const,
  sync: (sessionId: string) => [...billingKeys.all, 'sync', sessionId] as const,
};

/** Plans change rarely (the StudiPod team edits them). */
const PLANS_STALE_MS = 5 * 60_000;

/** Payments that aren't set up, or things that aren't yours, won't change on a retry. */
export const retryBilling = (failures: number, error: unknown) =>
  failures < 1 &&
  !(
    error instanceof ApiError &&
    (error.code === BILLING_ERROR_CODES.notConfigured ||
      (error.status >= 400 && error.status < 500))
  );

/** Every plan on sale or coming soon, with the public billing settings. No sign-in needed. */
export function usePlans() {
  return useQuery({
    queryKey: billingKeys.plans(),
    queryFn: async () => (await loadBillingApi()).plans(),
    staleTime: PLANS_STALE_MS,
    retry: retryBilling,
  });
}

/** The signed-in candidate's plan, subscription and usage. */
export function useBillingMe({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: billingKeys.me(),
    queryFn: async () => (await loadBillingApi()).me(),
    enabled,
    retry: retryBilling,
  });
}

/** Invoices, newest first, a page at a time ("Show older invoices" loads the next). */
export function useInvoicePages() {
  return useInfiniteQuery({
    queryKey: billingKeys.invoices(),
    queryFn: async ({ pageParam }) => (await loadBillingApi()).invoices(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.page < last.totalPages ? last.page + 1 : undefined),
    retry: retryBilling,
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: billingKeys.invoice(id),
    queryFn: async () => (await loadBillingApi()).invoice(id),
    retry: retryBilling,
  });
}

/**
 * The success page's first step: asks the server to pull the new subscription from Stripe,
 * so the page doesn't wait for the webhook. Asked once per session id.
 */
export function useSyncCheckout(sessionId: string | null) {
  const client = useQueryClient();
  return useQuery({
    queryKey: billingKeys.sync(sessionId ?? ''),
    queryFn: async () => {
      const synced = await (await loadBillingApi()).syncCheckout(sessionId ?? '');
      const { checkoutStatus: _status, ...me } = synced;
      client.setQueryData<BillingMe>(billingKeys.me(), me);
      return synced;
    },
    enabled: sessionId !== null,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: retryBilling,
  });
}

/** Join the waitlist for a plan that's coming soon; the button stays "On the waitlist". */
export function useJoinWaitlist() {
  const client = useQueryClient();
  const t = useTranslations('Billing.Waitlist');
  const tb = useTranslations('Billing');
  return useMutation({
    mutationFn: async (plan: { key: string; name: string }) =>
      (await loadBillingApi()).joinWaitlist(plan.key),
    onSuccess: (result, plan) => {
      client.setQueryData<BillingMe>(billingKeys.me(), (me) =>
        me && !me.waitlistPlanKeys.includes(result.planKey)
          ? { ...me, waitlistPlanKeys: [...me.waitlistPlanKeys, result.planKey] }
          : me,
      );
      notify.success({
        id: 'billing-waitlist',
        title: t('joinedTitle', { plan: plan.name }),
        description: t('joinedBody', { plan: plan.name }),
        dismissLabel: tb('dismiss'),
      });
    },
    onError: () =>
      notify.error({
        id: 'billing-waitlist-failed',
        title: t('failedTitle'),
        description: t('failedBody'),
        dismissLabel: tb('dismiss'),
      }),
  });
}

/** Toasts for the outcomes that don't leave the page. */
function useOutcomeToasts() {
  const t = useTranslations('Billing.Errors');
  const tb = useTranslations('Billing');
  const show = (id: string, title: string, description: string) =>
    notify.error({ id, title, description, dismissLabel: tb('dismiss') });
  return {
    notConfigured: () =>
      show('billing-not-configured', t('notConfiguredTitle'), t('notConfiguredBody')),
    noCustomer: () => show('billing-no-customer', t('noCustomerTitle'), t('noCustomerBody')),
    notForSale: () => show('billing-not-for-sale', t('notForSaleTitle'), t('notForSaleBody')),
    failed: () => show('billing-failed', t('failedTitle'), t('failedBody')),
  };
}

/**
 * Opens Stripe's Customer Portal: cards, invoices, cancelling, resuming and switching
 * between monthly and yearly all happen there. It sends the browser back to Plan & billing.
 */
export function usePortal() {
  const toasts = useOutcomeToasts();
  const [isLeaving, setIsLeaving] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => openPortalOutcome(await loadBillingApi()),
    onSuccess: (outcome: PortalOutcome) => {
      if (outcome.kind === 'portal') {
        if (goToStripe(outcome.url)) setIsLeaving(true);
        else toasts.failed();
        return;
      }
      toasts[outcome.kind]();
    },
    onError: () => toasts.failed(),
  });
  return { open: () => mutation.mutate(), isOpening: mutation.isPending || isLeaving };
}

/**
 * Starts Stripe Checkout for a plan and leaves for it. When payments aren't set up the
 * page says so instead (`isNotConfigured`); someone already paying goes to the portal.
 */
export function useCheckout() {
  const toasts = useOutcomeToasts();
  const [isLeaving, setIsLeaving] = useState(false);
  const [isNotConfigured, setIsNotConfigured] = useState(false);
  const mutation = useMutation({
    mutationFn: async ({
      input,
      paymentsEnabled,
    }: {
      input: CheckoutInput;
      paymentsEnabled: boolean | undefined;
    }) => beginCheckout(await loadBillingApi(), input, paymentsEnabled),
    onSuccess: (outcome: CheckoutOutcome) => {
      switch (outcome.kind) {
        case 'redirect':
        case 'portal':
          if (goToStripe(outcome.url)) setIsLeaving(true);
          else toasts.failed();
          return;
        case 'notConfigured':
          setIsNotConfigured(true);
          return;
        case 'notForSale':
          toasts.notForSale();
          return;
        case 'failed':
          toasts.failed();
      }
    },
    onError: () => toasts.failed(),
  });
  return {
    start: (input: CheckoutInput, paymentsEnabled: boolean | undefined) =>
      mutation.mutate({ input, paymentsEnabled }),
    /** The plan being started, while it starts (for the spinner on its button). */
    startingPlanKey: mutation.isPending || isLeaving ? mutation.variables?.input.planKey : null,
    isNotConfigured,
  };
}
