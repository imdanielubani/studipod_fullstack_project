'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { Pill, useSampleRequest } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import {
  ANNUAL_PER_MONTH,
  ANNUAL_SAVING,
  ANNUAL_SAVING_PERCENT,
  FAIR_USE_HOURS,
  FREE_LIMITS,
  PLUS_PRICE,
  PREMIUM_GROUP_SIZE,
  PREMIUM_YEAR,
  formatMoney,
  type BillingPeriod,
} from '../lib/billing';
import { useBillingStore } from '../lib/billing-store';
import { useBillingToast } from './billing-dialogs';
import { FeatureLine, SubpageHeader, useBillingAccount } from './billing-ui';
import { WaitlistButton } from './plan-cards';

const BIG_PRICE = 'text-[34px] leading-10 font-bold tracking-[-0.6px] text-fg';

export function checkoutHref(period: BillingPeriod): Route {
  return (
    period === 'annual' ? `${SHELL_ROUTES.checkout}?period=annual` : SHELL_ROUTES.checkout
  ) as Route;
}

/**
 * Choose your plan (design "compare plans"): Monthly or Annual, the three plans side by side
 * on desktop (stacked below that, Plus first on phones), and what each includes.
 */
export function ComparePlans() {
  const t = useTranslations('Billing.Plans');
  const tb = useTranslations('Billing');
  const toast = useBillingToast();
  const { startingDetails } = useBillingAccount();
  const subscription = useBillingStore((state) => state.subscription);
  const isWaitlisted = useBillingStore((state) => state.isWaitlisted);
  const joinWaitlist = useBillingStore((state) => state.joinWaitlist);
  const waitlist = useSampleRequest();
  const [period, setPeriod] = useState<BillingPeriod>('monthly');
  const hasPlus = subscription !== null;

  const onJoin = () =>
    waitlist.run(() => {
      joinWaitlist();
      toast(
        'billing-waitlist',
        tb('Premium.joinedTitle'),
        tb('Premium.joinedBody', { email: startingDetails.email }),
      );
    });

  return (
    <div className="flex animate-enter flex-col gap-5 md:gap-6">
      <SubpageHeader title={t('title')} subtitle={t('subtitle')} />

      <PeriodPills
        label={t('periodLabel')}
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'monthly', label: t('monthly') },
          { value: 'annual', label: t('annual', { percent: ANNUAL_SAVING_PERCENT }) },
        ]}
      />

      <div className="grid gap-4 md:gap-5 xl:grid-cols-3 xl:items-start">
        <PlanCard
          className="max-md:order-2"
          name={tb('Free.name')}
          badge={hasPlus ? null : <Pill tone="neutral">{tb('Free.current')}</Pill>}
          price={<span className={BIG_PRICE}>{formatMoney(0)}</span>}
          note={<span className="max-md:hidden">{t('freeFor')}</span>}
          action={
            hasPlus ? null : (
              <Button variant="secondary" size="md" fullWidth disabled className="max-md:hidden">
                {t('yourPlan')}
              </Button>
            )
          }
          features={[
            tb('Free.minutes', { count: FREE_LIMITS.videoMinutes }),
            tb('Free.requests', { count: FREE_LIMITS.partnerRequests }),
            { text: tb('Free.unlimited'), isWideOnly: true },
          ]}
        />
        <PlanCard
          className="max-md:order-1"
          isHighlighted
          name={tb('Plus.name')}
          badge={
            <span className="rounded-full bg-action-primary px-2 py-0.5 text-caption font-medium text-on-brand">
              {t('popular')}
            </span>
          }
          price={
            <span className="flex items-baseline gap-1.5">
              <span key={period} className={cn(BIG_PRICE, 'animate-fade-in')}>
                {formatMoney(period === 'annual' ? ANNUAL_PER_MONTH : PLUS_PRICE.monthly)}
              </span>
              <span className="text-body-sm text-fg-secondary">{t('perMonth')}</span>
            </span>
          }
          note={
            <span className="max-md:hidden">
              {period === 'annual'
                ? t('billedYearly', {
                    price: formatMoney(PLUS_PRICE.annual),
                    saving: formatMoney(ANNUAL_SAVING),
                  })
                : t('billedMonthly')}
            </span>
          }
          action={
            hasPlus ? (
              <Button variant="secondary" size="md" fullWidth disabled>
                {t('yourPlan')}
              </Button>
            ) : (
              <Link
                href={checkoutHref(period)}
                className={cn(buttonVariants({ size: 'md', fullWidth: true }), 'gap-2 max-md:h-12')}
              >
                <ShellIcon name="sparkle" size={18} />
                {tb('Free.upgrade')}
              </Link>
            )
          }
          isActionLastOnPhone
          features={[
            t('unlimitedMinutes'),
            t('unlimitedRequests'),
            { text: t('everythingFree'), isWideOnly: true },
            { text: t('priority'), phoneText: t('priorityShort') },
          ]}
        />
        <PlanCard
          className="max-md:order-3"
          name={tb('Premium.title')}
          badge={<Pill tone="brand">{t('future')}</Pill>}
          price={
            <span className="flex items-baseline gap-1.5">
              <span className={BIG_PRICE}>{t('coming')}</span>
              <span className="text-body-sm text-fg-secondary">
                {t('inYear', { year: PREMIUM_YEAR })}
              </span>
            </span>
          }
          note={<span className="max-md:hidden">{t('hearFirst')}</span>}
          action={
            <WaitlistButton
              isWaitlisted={isWaitlisted}
              onJoin={onJoin}
              isJoining={waitlist.isBusy}
            />
          }
          isActionLastOnPhone
          features={[
            {
              text: tb('Premium.groupMocks', { count: PREMIUM_GROUP_SIZE }),
              phoneText: t('groupMocksShort', { count: PREMIUM_GROUP_SIZE }),
            },
            { text: tb('Premium.examiner'), phoneText: t('examinerShort') },
            { text: t('everythingPlus'), isWideOnly: true },
          ]}
        />
      </div>

      <ComparisonTable />

      <p className="text-caption text-fg-secondary">
        <span className="max-md:hidden">{t('footnote', { hours: FAIR_USE_HOURS })}</span>
        <span className="md:hidden">{t('phoneFootnote')}</span>
      </p>
    </div>
  );
}

/**
 * Monthly or Annual (design): a grey rounded bar with each choice as a pill, the chosen one
 * white. Native radios underneath keep arrow keys and screen readers working.
 */
function PeriodPills({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: BillingPeriod;
  onChange: (period: BillingPeriod) => void;
  options: readonly { value: BillingPeriod; label: string }[];
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex gap-1 rounded-full bg-subtle p-1 max-md:[&>label]:flex-1"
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

type Feature = string | { text: string; phoneText?: string; isWideOnly?: boolean };

function PlanCard({
  name,
  badge,
  price,
  note,
  action,
  features,
  isHighlighted = false,
  isActionLastOnPhone = false,
  className,
}: {
  name: string;
  badge: ReactNode;
  price: ReactNode;
  note: ReactNode;
  action: ReactNode;
  features: readonly Feature[];
  isHighlighted?: boolean;
  isActionLastOnPhone?: boolean;
  className?: string;
}) {
  return (
    <section
      aria-label={name}
      className={cn(
        'flex flex-col gap-4 rounded-2xl bg-surface p-4 md:p-6',
        isHighlighted ? 'border-2 border-focus' : 'border border-line',
        className,
      )}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-h3 font-semibold text-fg">{name}</h2>
          {badge}
        </div>
        {price}
        {note ? <p className="text-body-sm text-fg-secondary">{note}</p> : null}
      </div>
      {action ? (
        <div className={cn(isActionLastOnPhone && 'max-md:order-last')}>{action}</div>
      ) : null}
      <ul className="flex flex-col gap-3">
        {features.map((feature) => {
          const item = typeof feature === 'string' ? { text: feature } : feature;
          return (
            <FeatureLine key={item.text} className={cn(item.isWideOnly && 'max-md:hidden')}>
              {item.phoneText ? (
                <>
                  <span className="max-md:hidden">{item.text}</span>
                  <span className="md:hidden">{item.phoneText}</span>
                </>
              ) : (
                item.text
              )}
            </FeatureLine>
          );
        })}
      </ul>
    </section>
  );
}

type Cell = string | boolean;

/** What you get on each plan (tablet and desktop). */
function ComparisonTable() {
  const t = useTranslations('Billing.Plans');
  const tb = useTranslations('Billing');
  const unlimitedFair = t('unlimitedFair');
  const rows: { label: string; cells: [Cell, Cell, Cell] }[] = [
    {
      label: t('rows.videoMinutes'),
      cells: [t('aMonth', { count: FREE_LIMITS.videoMinutes }), unlimitedFair, unlimitedFair],
    },
    {
      label: t('rows.partnerRequests'),
      cells: [t('aWeek', { count: FREE_LIMITS.partnerRequests }), t('unlimited'), t('unlimited')],
    },
    { label: t('rows.sessions'), cells: [true, true, true] },
    { label: t('rows.groups'), cells: [true, true, true] },
    { label: t('rows.groupMocks', { count: PREMIUM_GROUP_SIZE }), cells: [false, false, true] },
    { label: t('rows.examiner'), cells: [false, false, true] },
    { label: t('rows.priority'), cells: [false, true, true] },
  ];
  const plans = [tb('Free.name'), tb('Plus.name'), tb('Premium.title')];
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface max-md:hidden">
      <table className="w-full table-fixed border-collapse text-body-md">
        <thead className="bg-canvas">
          <tr className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
            <th scope="col" className="w-[40%] px-5 py-3 text-left font-semibold">
              {t('whatYouGet')}
            </th>
            {plans.map((plan) => (
              <th key={plan} scope="col" className="px-3 py-3 text-center font-semibold">
                {plan}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-t border-line">
              <th scope="row" className="px-5 py-3 text-left font-medium text-fg">
                {row.label}
              </th>
              {row.cells.map((cell, index) => (
                <td key={plans[index]} className="px-3 py-3 text-center">
                  {typeof cell === 'string' ? (
                    <span className="text-fg">{cell}</span>
                  ) : cell ? (
                    <>
                      <ShellIcon name="check" size={16} className="inline-block text-icon-strong" />
                      <span className="sr-only">{t('included')}</span>
                    </>
                  ) : (
                    <span className="text-fg-secondary">{t('notIncluded')}</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
