'use client';

import { useTranslations } from 'next-intl';

import type { PlanView } from '@/features/subscriptions/api';
import { usePlans } from '@/features/subscriptions/hooks/use-billing';
import { formatUsd } from '@/features/subscriptions/lib/billing';
import { cn } from '@/lib/utilities/cn';

/**
 * The plans from `GET /billing/plans` (public, no sign-in), as Plan & billing shows them:
 * the price per month (and per year when yearly billing is on), the bullets and any badge.
 * Everyone pays in US dollars. Nothing is shown when payments aren't set up.
 */
export function PricingPlans() {
  const t = useTranslations('Marketing.Pricing');
  const query = usePlans();

  if (query.isPending) {
    return (
      <p role="status" className="text-body-md text-fg-secondary">
        {t('loading')}
      </p>
    );
  }
  const plans = query.data?.plans.filter((plan) => plan.isVisible) ?? [];
  if (query.isError || plans.length === 0) {
    return <p className="text-body-md text-fg-secondary">{t('unavailable')}</p>;
  }
  const { showYearly, trialDays } = query.data.settings;

  return (
    <section aria-labelledby="pricing-plans" className="flex flex-col gap-3">
      <h2 id="pricing-plans" className="sr-only">
        {t('plansHeading')}
      </h2>
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => (
          <PlanCard key={plan.id} plan={plan} showYearly={showYearly} />
        ))}
      </ul>
      <p className="text-body-sm text-fg-secondary">
        {trialDays > 0 ? t('usdNoteTrial', { days: trialDays }) : t('usdNote')}
      </p>
    </section>
  );
}

function PlanCard({ plan, showYearly }: { plan: PlanView; showYearly: boolean }) {
  const t = useTranslations('Marketing.Pricing');
  const month = plan.prices.month;
  const year = showYearly ? plan.prices.year : null;
  const price = plan.comingSoonLabel
    ? plan.comingSoonLabel
    : month
      ? t('perMonth', { price: formatUsd(month.amountCents) })
      : plan.isDefault
        ? t('free')
        : year
          ? t('perYear', { price: formatUsd(year.amountCents) })
          : t('free');

  return (
    <li
      className={cn(
        'flex animate-rise flex-col gap-3 rounded-2xl border bg-surface p-5',
        plan.badge ? 'border-brand-accent' : 'border-line',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-h3 font-semibold text-fg">{plan.name}</h3>
        {plan.badge && (
          <span className="bg-brand-accent-soft rounded-full border border-brand-accent px-2 py-0.5 text-caption font-medium text-fg">
            {plan.badge}
          </span>
        )}
      </div>
      <p className="text-h2 font-bold text-fg">{price}</p>
      {month && year && !plan.comingSoonLabel && (
        <p className="text-body-sm text-fg-secondary">
          {plan.yearlySavingPercent
            ? t('orYearlySaving', {
                price: formatUsd(year.amountCents),
                percent: plan.yearlySavingPercent,
              })
            : t('orYearly', { price: formatUsd(year.amountCents) })}
        </p>
      )}
      {plan.description && <p className="text-body-md text-fg-secondary">{plan.description}</p>}
      {plan.features.length > 0 && (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-body-md text-fg">
          {plan.features.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      )}
    </li>
  );
}
