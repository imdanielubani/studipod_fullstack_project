'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { SettingsSkeleton } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import type { BillingInterval } from '../api/contract';
import { useBillingMe, useCheckout, usePlans } from '../hooks/use-billing';
import { formatUsd } from '../lib/billing';
import { intervalFor, isForSale, priceFor } from '../lib/plan-view';
import {
  BillingCard,
  FOCUS,
  PLAN_BILLING_HREF,
  SubpageHeader,
  UsdNote,
  checkoutHref,
} from './billing-ui';
import { NotConfiguredAlert } from './not-configured';

const PAGE = 'flex animate-enter flex-col gap-5 md:max-w-[640px] md:gap-6';

/**
 * Upgrade: a short summary of the plan and price, then "Continue to payment" opens Stripe
 * Checkout, where the card is entered (it never reaches StudiPod). Stripe sends the browser
 * back to the success or cancelled page.
 */
export function Checkout({ planKey, interval }: { planKey: string; interval: BillingInterval }) {
  const t = useTranslations('Billing.Checkout');
  const plans = usePlans();
  const me = useBillingMe();
  const checkout = useCheckout();
  const plan = plans.data?.plans.find((entry) => entry.key === planKey) ?? null;
  const header = (
    <SubpageHeader
      title={plan ? t('title', { plan: plan.name }) : t('titleAny')}
      subtitle={t('subtitle')}
      backHref={SHELL_ROUTES.plans}
    />
  );

  if (plans.isPending || me.isPending) {
    return (
      <div className={PAGE}>
        {header}
        <SettingsSkeleton />
      </div>
    );
  }
  if (plans.isError) {
    return (
      <div className={PAGE}>
        {header}
        <Alert
          tone="danger"
          title={t('errorTitle')}
          actions={
            <AlertAction icon="refresh" onClick={() => void plans.refetch()}>
              {t('retry')}
            </AlertAction>
          }
        >
          {t('errorBody')}
        </Alert>
      </div>
    );
  }
  if (me.data?.plan.key === planKey) {
    return (
      <div className={PAGE}>
        {header}
        <Alert
          tone="success"
          title={t('alreadyTitle', { plan: me.data.plan.name })}
          actions={<AlertAction href={PLAN_BILLING_HREF}>{t('alreadyAction')}</AlertAction>}
        >
          {t('alreadyBody')}
        </Alert>
      </div>
    );
  }
  const chosen = plan && isForSale(plan) ? intervalFor(plan, interval) : null;
  const price = plan && chosen ? priceFor(plan, chosen) : null;
  if (!plan || !chosen || !price) {
    return (
      <div className={PAGE}>
        {header}
        <Alert
          tone="info"
          title={t('notFoundTitle')}
          actions={<AlertAction href={SHELL_ROUTES.plans}>{t('seePlans')}</AlertAction>}
        >
          {t('notFoundBody')}
        </Alert>
      </div>
    );
  }

  const { settings } = plans.data;
  const isNotConfigured = !settings.paymentsEnabled || checkout.isNotConfigured;
  const other: BillingInterval = chosen === 'year' ? 'month' : 'year';
  const canSwitch = settings.showYearly && priceFor(plan, other) !== null;
  const amount = formatUsd(price.amountCents);
  const isStarting = checkout.startingPlanKey === plan.key;
  const trialDays = settings.trialDays;

  return (
    <div className={PAGE}>
      {header}
      {isNotConfigured ? <NotConfiguredAlert supportEmail={settings.supportEmail} /> : null}
      <BillingCard title={t('summary')} titleId="checkout-summary">
        <dl className="flex flex-col gap-3 text-body-md">
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-fg">{t('line', { plan: plan.name, interval: chosen })}</dt>
            <dd className="font-medium text-fg">
              {t('price', { price: amount, interval: chosen })}
            </dd>
          </div>
          {trialDays > 0 ? (
            <div className="flex items-baseline justify-between gap-3">
              <dt className="text-fg-secondary">{t('trial', { days: trialDays })}</dt>
              <dd className="text-fg-secondary">{t('trialThen', { price: amount })}</dd>
            </div>
          ) : null}
          <div className="flex items-baseline justify-between gap-3 border-t border-line pt-3">
            <dt className="font-semibold text-fg">{t('total')}</dt>
            <dd className="text-body-lg font-semibold text-fg">
              {trialDays > 0 ? formatUsd(0) : amount}
            </dd>
          </div>
        </dl>
        <p className="text-caption text-fg-secondary">{t('renews', { interval: chosen })}</p>
        {canSwitch ? (
          <Link
            href={checkoutHref(plan.key, other)}
            replace
            className={cn(
              'self-start rounded-sm text-body-md font-medium text-link hover:underline',
              FOCUS,
            )}
          >
            {other === 'year'
              ? plan.yearlySavingPercent
                ? t('changeToYearlySave', { percent: plan.yearlySavingPercent })
                : t('changeToYearly')
              : t('changeToMonthly')}
          </Link>
        ) : null}
      </BillingCard>

      <div className="flex flex-col gap-3">
        <Button
          fullWidth
          onClick={() =>
            checkout.start({ planKey: plan.key, interval: chosen }, settings.paymentsEnabled)
          }
          disabled={isNotConfigured}
          isLoading={isStarting}
          className="gap-2 max-md:h-12 md:w-auto md:self-start"
        >
          {isStarting ? null : <ShellIcon name="lock" size={18} />}
          {t('pay')}
        </Button>
        <p className="text-caption text-fg-secondary">{t('secure')}</p>
        <UsdNote />
        <Link
          href={SHELL_ROUTES.plans}
          className={cn(
            buttonVariants({ variant: 'secondary', size: 'md' }),
            'max-md:h-12 md:hidden',
          )}
        >
          {t('seePlans')}
        </Link>
      </div>
    </div>
  );
}
