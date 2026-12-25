'use client';

import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill, SettingsSkeleton } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import type { BillingInterval, BillingMe, PlanView } from '../api/contract';
import { useBillingMe, useCheckout, useJoinWaitlist, usePlans } from '../hooks/use-billing';
import { formatUsd } from '../lib/billing';
import {
  comparisonRows,
  intervalFor,
  isForSale,
  perMonthOfYear,
  type ComparisonCell,
  type ComparisonRowId,
} from '../lib/plan-view';
import { FeatureLine, SubpageHeader, UsdNote } from './billing-ui';
import { NotConfiguredAlert } from './not-configured';
import { WaitlistButton } from './plan-cards';

const BIG_PRICE = 'text-[34px] leading-10 font-bold tracking-[-0.6px] text-fg';

/**
 * Choose your plan: the plans from `GET /billing/plans` side by side on desktop (stacked
 * below that), Monthly or Yearly when yearly prices are shown, and a table of what each
 * includes, built from the plans' limits. Upgrade starts Stripe Checkout.
 */
export function ComparePlans() {
  const t = useTranslations('Billing.Plans');
  const plans = usePlans();
  const me = useBillingMe();
  const checkout = useCheckout();
  const waitlist = useJoinWaitlist();
  const [period, setPeriod] = useState<BillingInterval>('month');

  const header = <SubpageHeader title={t('title')} subtitle={t('subtitle')} />;
  if (plans.isPending) {
    return (
      <div className="flex animate-enter flex-col gap-5 md:gap-6">
        {header}
        <SettingsSkeleton />
      </div>
    );
  }
  if (plans.isError) {
    return (
      <div className="flex animate-enter flex-col gap-5 md:gap-6">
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

  const { settings } = plans.data;
  const list = plans.data.plans;
  const hasYearly = settings.showYearly && list.some((plan) => plan.prices.year !== null);
  const shownPeriod: BillingInterval = hasYearly ? period : 'month';
  const bestSaving = Math.max(0, ...list.map((plan) => plan.yearlySavingPercent ?? 0));
  const fairUseHours = list.find(
    (plan) => plan.limits.videoMinutesPerMonth === null && plan.limits.videoFairUseHours !== null,
  )?.limits.videoFairUseHours;

  return (
    <div className="flex animate-enter flex-col gap-5 md:gap-6">
      {header}
      {!settings.paymentsEnabled || checkout.isNotConfigured ? (
        <NotConfiguredAlert supportEmail={settings.supportEmail} />
      ) : null}

      {hasYearly ? (
        <PeriodPills
          label={t('periodLabel')}
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'month', label: t('monthly') },
            {
              value: 'year',
              label: bestSaving > 0 ? t('yearlySave', { percent: bestSaving }) : t('yearly'),
            },
          ]}
        />
      ) : null}

      <div
        className={cn(
          'grid gap-4 md:gap-5 xl:items-start',
          list.length >= 3 ? 'xl:grid-cols-3' : list.length === 2 && 'md:grid-cols-2',
        )}
      >
        {list.map((plan) => (
          <PlanCard
            key={plan.key}
            plan={plan}
            period={shownPeriod}
            me={me.data ?? null}
            action={
              <PlanAction
                plan={plan}
                me={me.data ?? null}
                isStarting={checkout.startingPlanKey === plan.key}
                isJoining={waitlist.isPending && waitlist.variables?.key === plan.key}
                onUpgrade={() => {
                  const interval = intervalFor(plan, shownPeriod);
                  if (interval)
                    checkout.start({ planKey: plan.key, interval }, settings.paymentsEnabled);
                }}
                onJoin={() => waitlist.mutate({ key: plan.key, name: plan.name })}
              />
            }
          />
        ))}
      </div>

      <ComparisonTable plans={list} />

      <div className="flex flex-col gap-1.5">
        {fairUseHours ? (
          <p className="text-caption text-fg-secondary">{t('fairUse', { hours: fairUseHours })}</p>
        ) : null}
        <UsdNote />
      </div>
    </div>
  );
}

/**
 * Monthly or Yearly (design): a grey rounded bar with each choice as a pill, the chosen one
 * white. Native radios underneath keep arrow keys and screen readers working.
 */
function PeriodPills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: BillingInterval;
  onChange: (period: BillingInterval) => void;
  options: readonly { value: BillingInterval; label: string }[];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-1 self-start rounded-full bg-subtle p-1 max-md:self-stretch max-md:[&>label]:flex-1"
    >
      {options.map((option) => {
        const isChosen = option.value === value;
        return (
          <label
            key={option.value}
            className={cn(
              'flex h-9 cursor-pointer items-center justify-center rounded-full px-4 text-body-md font-medium whitespace-nowrap md:h-10',
              'transition-[background-color,color,box-shadow] duration-200 ease-out has-focus-visible:shadow-focus',
              isChosen
                ? 'bg-surface text-fg shadow-elevation-xs'
                : 'text-fg-secondary hover:text-fg',
            )}
          >
            <input
              type="radio"
              name="plan-period"
              value={option.value}
              checked={isChosen}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

/** The big price and the line under it. */
function usePlanPrice(plan: PlanView, period: BillingInterval) {
  const t = useTranslations('Billing.Plans');
  if (plan.comingSoonLabel) {
    return {
      price: <span className={BIG_PRICE}>{plan.comingSoonLabel}</span>,
      note: t('hearFirst'),
    };
  }
  if (plan.isDefault) {
    return { price: <span className={BIG_PRICE}>{formatUsd(0)}</span>, note: t('freeNote') };
  }
  const interval = intervalFor(plan, period);
  const amount =
    interval === 'year' ? plan.prices.year?.amountCents : plan.prices.month?.amountCents;
  if (!interval || amount === undefined) return { price: null, note: null };
  const perMonth = interval === 'year' ? perMonthOfYear(amount) : amount;
  let note: string;
  if (interval === 'month') note = t('billedMonthly');
  else if (plan.yearlySavingCents)
    note = t('billedYearlySave', {
      price: formatUsd(amount),
      saving: formatUsd(plan.yearlySavingCents),
    });
  else note = t('billedYearly', { price: formatUsd(amount) });
  return {
    price: (
      <span className="flex items-baseline gap-1.5">
        <span className={BIG_PRICE}>{formatUsd(perMonth)}</span>
        <span className="text-body-sm text-fg-secondary">{t('perMonth')}</span>
      </span>
    ),
    note,
  };
}

function PlanCard({
  plan,
  period,
  me,
  action,
}: {
  plan: PlanView;
  period: BillingInterval;
  me: BillingMe | null;
  action: ReactNode;
}) {
  const t = useTranslations('Billing.Plans');
  const { price, note } = usePlanPrice(plan, period);
  const isCurrent = me?.plan.key === plan.key;
  const isHighlighted = plan.badge !== null && !plan.comingSoonLabel;
  return (
    <section
      aria-label={plan.name}
      className={cn(
        'flex flex-col gap-4 rounded-2xl bg-surface p-4 md:p-6',
        isHighlighted ? 'border-2 border-focus' : 'border border-line',
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-h3 font-semibold text-fg">{plan.name}</h2>
          {isCurrent ? <Pill tone="neutral">{t('current')}</Pill> : null}
          {plan.badge ? (
            <span className="rounded-full bg-action-primary px-2 py-0.5 text-caption font-medium text-on-brand">
              {plan.badge}
            </span>
          ) : null}
        </div>
        {plan.description ? (
          <p className="text-body-sm text-fg-secondary">{plan.description}</p>
        ) : null}
        {price}
        {note ? <p className="text-body-sm text-fg-secondary">{note}</p> : null}
      </div>
      {action ? <div>{action}</div> : null}
      {plan.features.length > 0 ? (
        <ul className="flex flex-col gap-3">
          {plan.features.map((feature) => (
            <FeatureLine key={feature} icon={plan.comingSoonLabel ? 'sparkle' : 'check'}>
              {feature}
            </FeatureLine>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function PlanAction({
  plan,
  me,
  isStarting,
  isJoining,
  onUpgrade,
  onJoin,
}: {
  plan: PlanView;
  me: BillingMe | null;
  isStarting: boolean;
  isJoining: boolean;
  onUpgrade: () => void;
  onJoin: () => void;
}) {
  const t = useTranslations('Billing.Plans');
  if (me?.plan.key === plan.key) {
    return (
      <Button variant="secondary" size="md" fullWidth disabled className="max-md:h-12">
        {t('yourPlan')}
      </Button>
    );
  }
  if (plan.comingSoonLabel) {
    return (
      <WaitlistButton
        isWaitlisted={me?.waitlistPlanKeys.includes(plan.key) ?? false}
        isJoining={isJoining}
        onJoin={onJoin}
      />
    );
  }
  if (!isForSale(plan)) return null;
  return (
    <Button
      size="md"
      fullWidth
      onClick={onUpgrade}
      isLoading={isStarting}
      className="gap-2 max-md:h-12"
    >
      {isStarting ? null : <ShellIcon name="sparkle" size={18} />}
      {t('upgrade', { plan: plan.name })}
    </Button>
  );
}

/** What you get on each plan (tablet and desktop), from each plan's limits. */
function ComparisonTable({ plans }: { plans: readonly PlanView[] }) {
  const t = useTranslations('Billing.Plans');
  const cellText = (row: ComparisonRowId, cell: ComparisonCell): ReactNode => {
    switch (cell.kind) {
      case 'yes':
        return (
          <>
            <ShellIcon name="check" size={16} className="inline-block text-icon-strong" />
            <span className="sr-only">{t('included')}</span>
          </>
        );
      case 'no':
        return <span className="text-fg-secondary">{t('notIncluded')}</span>;
      case 'unlimited':
        return t('unlimited');
      case 'unlimitedFair':
        return cell.hours === null ? t('unlimited') : t('unlimitedFair');
      case 'count':
        if (row === 'partnerRequests') return t('aWeek', { count: cell.count });
        if (row === 'videoMinutes') return t('aMonth', { count: cell.count });
        if (row === 'groupMocks') return t('upToPeople', { count: cell.count });
        return t('upTo', { count: cell.count });
    }
  };
  if (plans.length === 0) return null;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface max-md:hidden">
      <table className="w-full table-fixed border-collapse text-body-md">
        <thead className="bg-canvas">
          <tr className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
            <th scope="col" className="w-[34%] px-5 py-3 text-left font-semibold">
              {t('whatYouGet')}
            </th>
            {plans.map((plan) => (
              <th key={plan.key} scope="col" className="px-3 py-3 text-center font-semibold">
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {comparisonRows(plans).map((row) => (
            <tr key={row.id} className="border-t border-line">
              <th scope="row" className="px-5 py-3 text-left font-medium text-fg">
                {t(`rows.${row.id}`)}
              </th>
              {row.cells.map((cell, index) => (
                <td key={plans[index]!.key} className="px-3 py-3 text-center text-fg">
                  {cellText(row.id, cell)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
