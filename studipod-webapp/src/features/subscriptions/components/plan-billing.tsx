'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { SettingsSkeleton } from '@/features/settings/components/settings-ui';

import { useBillingMe, useJoinWaitlist, usePlans, usePortal } from '../hooks/use-billing';
import { planStatusOf } from '../lib/plan-view';
import { InvoicesCard, PaymentMethodCard } from './billing-cards';
import { UsdNote } from './billing-ui';
import { ComingSoonCard, CurrentPlanCard, UsageCard } from './plan-cards';

/**
 * Settings › Plan & billing: the plan in force, this week's usage, the payment method and
 * invoices, all from the billing API. Changing the card, cancelling, resuming and switching
 * to yearly open Stripe's Customer Portal, which sends the browser back here afterwards.
 */
export function PlanBilling() {
  const t = useTranslations('Billing.Load');
  const me = useBillingMe();
  const plans = usePlans();
  const portal = usePortal();
  const waitlist = useJoinWaitlist();

  if (me.isPending) return <SettingsSkeleton />;
  if (me.isError) {
    return (
      <div className="animate-enter">
        <Alert
          tone="danger"
          title={t('errorTitle')}
          actions={
            <AlertAction icon="refresh" disabled={me.isFetching} onClick={() => void me.refetch()}>
              {t('retry')}
            </AlertAction>
          }
        >
          {t('errorBody')}
        </Alert>
      </div>
    );
  }

  const data = me.data;
  const status = planStatusOf(data);
  const comingSoon = (plans.data?.plans ?? []).filter((plan) => plan.comingSoonLabel !== null);
  const isPaying = data.source === 'subscription' && status.kind !== 'free';
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <CurrentPlanCard
        me={data}
        plans={plans.data?.plans ?? []}
        onPortal={portal.open}
        isOpeningPortal={portal.isOpening}
      />
      <UsageCard usage={data.usage} />
      {isPaying || data.hasCustomer ? (
        <PaymentMethodCard
          hasCustomer={data.hasCustomer}
          onPortal={portal.open}
          isOpeningPortal={portal.isOpening}
        />
      ) : null}
      <InvoicesCard />
      {comingSoon.map((plan) => (
        <ComingSoonCard
          key={plan.key}
          plan={plan}
          isWaitlisted={data.waitlistPlanKeys.includes(plan.key)}
          isJoining={waitlist.isPending && waitlist.variables?.key === plan.key}
          onJoin={() => waitlist.mutate({ key: plan.key, name: plan.name })}
        />
      ))}
      <UsdNote />
    </div>
  );
}
