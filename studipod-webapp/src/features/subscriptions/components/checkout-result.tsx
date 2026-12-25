'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { PhoneTitle } from '@/features/settings/components/settings-frame';
import { useRouteSearchParams } from '@/hooks/use-route-search-params';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import { BILLING_ERROR_CODES } from '../api/contract';
import { billingKeys, useBillingMe, useSyncCheckout } from '../hooks/use-billing';
import { checkoutResultOf } from '../lib/plan-view';
import { BillingCard, PLAN_BILLING_HREF } from './billing-ui';

/** How often, and how many times, "still confirming" asks again before offering Check again. */
export const CONFIRM_POLL_MS = 3_000;
export const CONFIRM_POLLS = 5;

const PAGE = 'flex animate-enter flex-col gap-5 md:max-w-[640px] md:gap-6';

const TONES = {
  success: 'bg-success-bg text-icon-success',
  info: 'bg-brand-soft text-icon-brand',
  warning: 'bg-warning-bg text-icon-warning',
  danger: 'bg-danger-bg text-icon-danger',
} as const;

/** A centred result: an icon in a tinted circle, a title, a line and the next steps. */
function ResultCard({
  icon,
  tone,
  title,
  body,
  actions,
  isBusy = false,
}: {
  icon: ShellIconName;
  tone: keyof typeof TONES;
  title: string;
  body: string;
  actions?: ReactNode;
  isBusy?: boolean;
}) {
  const tb = useTranslations('Billing');
  return (
    <div className={PAGE}>
      <PhoneTitle title={tb('back')} backHref={PLAN_BILLING_HREF} />
      <BillingCard className="items-center gap-3 py-8 text-center md:py-10">
        <span
          aria-hidden
          className={cn('grid size-12 animate-pop place-items-center rounded-full', TONES[tone])}
        >
          {isBusy ? (
            <span className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
          ) : (
            <ShellIcon name={icon} size={22} />
          )}
        </span>
        <div role={isBusy ? 'status' : undefined} className="flex flex-col gap-1">
          <h1 className="text-h3 font-semibold text-fg">{title}</h1>
          <p className="text-body-md text-fg-secondary">{body}</p>
        </div>
        {actions ? (
          <div className="mt-2 flex w-full flex-col gap-3 md:w-auto md:flex-row md:justify-center">
            {actions}
          </div>
        ) : null}
      </BillingCard>
    </div>
  );
}

function LinkButton({
  href,
  variant = 'primary',
  children,
}: {
  href: typeof PLAN_BILLING_HREF;
  variant?: 'primary' | 'secondary';
  children: ReactNode;
}) {
  return (
    <Link href={href} className={cn(buttonVariants({ variant, size: 'md' }), 'max-md:h-12')}>
      {children}
    </Link>
  );
}

/** Asks `GET /billing/me` again every few seconds while the payment is still confirming. */
function useConfirmPolling(isWaiting: boolean) {
  const me = useBillingMe({ enabled: false });
  const [polls, setPolls] = useState(0);
  const isPolling = isWaiting && polls < CONFIRM_POLLS;
  const { refetch } = me;
  useEffect(() => {
    if (!isPolling) return;
    const timer = window.setTimeout(() => {
      void refetch().finally(() => setPolls((count) => count + 1));
    }, CONFIRM_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [isPolling, polls, refetch]);
  return { me, isPolling, checkAgain: () => setPolls(0) };
}

/**
 * `/settings/plan-and-billing/checkout/success?session_id=…`, where Stripe sends the browser
 * after paying: confirms the payment with the server, then welcomes them to the plan. When
 * Stripe is still confirming, it checks again on its own a few times.
 */
export function CheckoutSuccess() {
  const t = useTranslations('Billing.Success');
  const raw = useRouteSearchParams().session_id;
  const sessionId = (Array.isArray(raw) ? raw[0] : raw)?.trim() || null;
  const client = useQueryClient();
  const sync = useSyncCheckout(sessionId);
  const view = sync.data;
  const syncResult = view ? checkoutResultOf(view) : null;
  const polling = useConfirmPolling(syncResult === 'pending');
  const result =
    polling.me.data && syncResult === 'pending' ? checkoutResultOf(polling.me.data) : syncResult;
  const planName = (polling.me.data ?? view)?.plan.name ?? '';

  useEffect(() => {
    if (result === 'success') void client.invalidateQueries({ queryKey: billingKeys.invoices() });
  }, [result, client]);

  if (sessionId === null || sync.isError) {
    const isNotConfigured =
      isApiError(sync.error) && sync.error.code === BILLING_ERROR_CODES.notConfigured;
    return (
      <ResultCard
        icon="alert"
        tone="danger"
        title={isNotConfigured ? t('notConfiguredTitle') : t('errorTitle')}
        body={isNotConfigured ? t('notConfiguredBody') : t('errorBody')}
        actions={
          <>
            <LinkButton href={PLAN_BILLING_HREF}>{t('toBilling')}</LinkButton>
            <LinkButton href={SHELL_ROUTES.plans} variant="secondary">
              {t('toPlans')}
            </LinkButton>
          </>
        }
      />
    );
  }
  if (sync.isPending) {
    return (
      <ResultCard
        icon="clock"
        tone="info"
        title={t('loadingTitle')}
        body={t('loadingBody')}
        isBusy
      />
    );
  }
  if (result === 'success') {
    return (
      <ResultCard
        icon="check"
        tone="success"
        title={t('title', { plan: planName })}
        body={t('body', { plan: planName })}
        actions={
          <>
            <LinkButton href={PLAN_BILLING_HREF}>{t('toBilling')}</LinkButton>
            <LinkButton href={SHELL_ROUTES.home} variant="secondary">
              {t('toHome')}
            </LinkButton>
          </>
        }
      />
    );
  }
  if (result === 'expired') {
    return (
      <ResultCard
        icon="clock"
        tone="warning"
        title={t('expiredTitle')}
        body={t('expiredBody')}
        actions={<LinkButton href={SHELL_ROUTES.plans}>{t('toPlans')}</LinkButton>}
      />
    );
  }
  return (
    <ResultCard
      icon="clock"
      tone="info"
      title={t('pendingTitle')}
      body={polling.isPolling ? t('pendingBody') : t('pendingStillBody')}
      isBusy={polling.isPolling}
      actions={
        <>
          {polling.isPolling ? null : (
            <Button size="md" onClick={polling.checkAgain} className="gap-2 max-md:h-12">
              <ShellIcon name="refresh" size={18} />
              {t('checkAgain')}
            </Button>
          )}
          <LinkButton href={PLAN_BILLING_HREF} variant="secondary">
            {t('toBilling')}
          </LinkButton>
        </>
      }
    />
  );
}

/** `/settings/plan-and-billing/checkout/cancelled`: left Stripe Checkout without paying. */
export function CheckoutCancelled() {
  const t = useTranslations('Billing.Cancelled');
  return (
    <ResultCard
      icon="info"
      tone="info"
      title={t('title')}
      body={t('body')}
      actions={
        <>
          <LinkButton href={SHELL_ROUTES.plans}>{t('toPlans')}</LinkButton>
          <LinkButton href={PLAN_BILLING_HREF} variant="secondary">
            {t('toBilling')}
          </LinkButton>
        </>
      }
    />
  );
}
