'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { RadioCard } from '@/components/ui/radio-card';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import {
  ANNUAL_PER_MONTH,
  ANNUAL_SAVING,
  ANNUAL_SAVING_PERCENT,
  DECLINED_TEST_CARD,
  PAYMENT_DELAY_MS,
  PLUS_PRICE,
  VAT_PERCENT,
  addMonths,
  formatDay,
  formatMoney,
  splitVat,
  toDay,
  type BillingPeriod,
} from '../lib/billing';
import { useBillingStore } from '../lib/billing-store';
import { useBillingToast } from './billing-dialogs';
import { BillingCard, PLAN_BILLING_HREF, SubpageHeader, useBillingAccount } from './billing-ui';
import { CardFields, useCardForm } from './card-fields';
import { DetailsFields, useDetailsForm } from './details-fields';
import { SAMPLE_SESSION } from './plan-cards';

/**
 * Upgrade to Plus (design "checkout"): the billing period, the card, billing details and the
 * order summary with Pay. Nothing is charged: the sample "payment" confirms for a moment, then
 * Plus starts and Plan & billing opens with "Welcome to Plus". The payment providers' declined
 * test card shows "Your card was declined".
 */
export function Checkout({ startingPeriod }: { startingPeriod: BillingPeriod }) {
  const t = useTranslations('Billing.Checkout');
  const subscription = useBillingStore((state) => state.subscription);
  const { startingDetails } = useBillingAccount();

  if (subscription) {
    return (
      <div className="flex animate-enter flex-col gap-5 md:gap-6">
        <SubpageHeader title={t('title')} subtitle={t('subtitle')} />
        <Alert
          tone="info"
          title={t('alreadyTitle')}
          actions={
            <Link
              href={PLAN_BILLING_HREF}
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
            >
              {t('alreadyAction')}
            </Link>
          }
        >
          {t('alreadyBody')}
        </Alert>
      </div>
    );
  }
  return <CheckoutForm startingPeriod={startingPeriod} startingDetails={startingDetails} />;
}

function CheckoutForm({
  startingPeriod,
  startingDetails,
}: {
  startingPeriod: BillingPeriod;
  startingDetails: ReturnType<typeof useBillingAccount>['startingDetails'];
}) {
  const t = useTranslations('Billing.Checkout');
  const router = useRouter();
  const toast = useBillingToast();
  const upgrade = useBillingStore((state) => state.upgrade);
  const [period, setPeriod] = useState<BillingPeriod>(startingPeriod);
  const card = useCardForm(startingDetails.name);
  const details = useDetailsForm(startingDetails);
  const [isPaying, setIsPaying] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const price = PLUS_PRICE[period];
  const payLabel = card.isDeclined
    ? t('tryAgain', { price: formatMoney(price) })
    : t('pay', { price: formatMoney(price) });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (isPaying) return;
    const checkedCard = card.check();
    const checkedDetails = details.check();
    if (!checkedCard || !checkedDetails) {
      // Show the first field that needs fixing.
      requestAnimationFrame(() =>
        formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      );
      return;
    }
    card.setIsDeclined(false);
    setIsPaying(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setIsPaying(false);
      if (card.digits === DECLINED_TEST_CARD) {
        card.setIsDeclined(true);
        window.scrollTo({ top: 0 });
        document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      upgrade({ period, card: checkedCard, details: checkedDetails });
      toast(
        'billing-welcome',
        t('welcomeTitle'),
        t('welcomeBody', { time: formatClock(SAMPLE_SESSION.time), name: SAMPLE_SESSION.partner }),
      );
      router.replace(PLAN_BILLING_HREF);
    }, PAYMENT_DELAY_MS);
  };

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={onSubmit}
      className="flex animate-enter flex-col gap-5 md:gap-6"
    >
      <SubpageHeader title={t('title')} subtitle={t('subtitle')} />

      {card.isDeclined ? (
        <Alert tone="danger" title={t('declinedTitle')} className="animate-enter">
          {t('declinedBody')}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-4 md:gap-5 xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="flex flex-col gap-4 md:gap-5">
          <PhoneSummary period={period} onChangePeriod={setPeriod} />

          <BillingCard title={t('stepPeriod')} titleId="checkout-period" className="max-md:hidden">
            <PeriodChoice period={period} onChange={setPeriod} disabled={isPaying} />
          </BillingCard>

          <BillingCard
            titleId="checkout-payment"
            title={
              <>
                <span className="max-md:hidden">{t('stepPayment')}</span>
                <span className="md:hidden">{t('payment')}</span>
              </>
            }
          >
            <CardFields form={card} disabled={isPaying} />
            <p className="flex items-center gap-2 text-caption text-fg-secondary max-md:hidden">
              <ShellIcon name="check-circle" size={14} className="text-icon-success" />
              {t('encrypted')}
            </p>
          </BillingCard>

          <BillingCard
            titleId="checkout-details"
            title={
              <>
                <span className="max-md:hidden">{t('stepDetails')}</span>
                <span className="md:hidden">{t('details')}</span>
              </>
            }
            subtitle={<span className="max-md:hidden">{t('detailsHint')}</span>}
          >
            <DetailsFields form={details} variant="checkout" disabled={isPaying} />
          </BillingCard>

          <div className="flex flex-col gap-3 md:hidden">
            <PayButton label={payLabel} isPaying={isPaying} />
            <p className="text-center text-caption text-fg-secondary">{t('phoneTerms')}</p>
          </div>
        </div>

        <OrderSummary period={period} className="max-md:hidden xl:sticky xl:top-0">
          <PayButton label={payLabel} isPaying={isPaying} />
        </OrderSummary>
      </div>

      <ProcessingDialog open={isPaying} />
    </form>
  );
}

function PayButton({ label, isPaying }: { label: string; isPaying: boolean }) {
  return (
    <Button type="submit" fullWidth disabled={isPaying} className="gap-2">
      <ShellIcon name="card" size={18} />
      {label}
    </Button>
  );
}

/** 1. Billing period: Monthly or Annual, as two radio cards. */
function PeriodChoice({
  period,
  onChange,
  disabled,
}: {
  period: BillingPeriod;
  onChange: (period: BillingPeriod) => void;
  disabled: boolean;
}) {
  const t = useTranslations('Billing.Checkout');
  const options: { value: BillingPeriod; title: string; lines: [string, string] }[] = [
    {
      value: 'monthly',
      title: t('monthlyTitle'),
      lines: [t('monthlyPrice', { price: formatMoney(PLUS_PRICE.monthly) }), t('monthlyNote')],
    },
    {
      value: 'annual',
      title: t('annualTitle'),
      lines: [
        t('annualPrice', { price: formatMoney(PLUS_PRICE.annual) }),
        t('annualNote', {
          perMonth: formatMoney(ANNUAL_PER_MONTH),
          percent: ANNUAL_SAVING_PERCENT,
        }),
      ],
    },
  ];
  return (
    <div role="radiogroup" aria-labelledby="checkout-period" className="grid grid-cols-2 gap-3">
      {options.map((option) => (
        <RadioCard
          key={option.value}
          name="checkout-period"
          value={option.value}
          checked={period === option.value}
          onChange={(value) => onChange(value as BillingPeriod)}
          disabled={disabled}
          radioSide="start"
          title={option.title}
          description={
            <span className="flex flex-col">
              <span className="text-body-sm text-fg">{option.lines[0]}</span>
              <span className="text-caption text-fg-secondary">{option.lines[1]}</span>
            </span>
          }
        />
      ))}
    </div>
  );
}

function useOrder(period: BillingPeriod) {
  const price = PLUS_PRICE[period];
  const renewsOn = addMonths(toDay(new Date()), period === 'annual' ? 12 : 1);
  return { price, vat: splitVat(price).vat, renewsOn };
}

/** Order summary (tablet and desktop): the line, VAT, Total today, renewal and Pay. */
function OrderSummary({
  period,
  className,
  children,
}: {
  period: BillingPeriod;
  className?: string;
  children: ReactNode;
}) {
  const t = useTranslations('Billing.Checkout');
  const { price, vat, renewsOn } = useOrder(period);
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5', className)}
    >
      <h2 id={titleId} className="text-body-lg font-semibold text-fg">
        {t('summary')}
      </h2>
      <dl className="flex flex-col gap-3">
        <div className="flex justify-between gap-4 text-body-sm text-fg">
          <dt>{t('line', { period })}</dt>
          <dd>{formatMoney(price)}</dd>
        </div>
        <div className="flex justify-between gap-4 text-caption text-fg-secondary">
          <dt>{t('vat', { percent: VAT_PERCENT })}</dt>
          <dd>{formatMoney(vat)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 pt-1">
          <dt className="text-body-md font-medium text-fg">{t('total')}</dt>
          <dd key={period} className="animate-fade-in text-h2 font-bold text-fg">
            {formatMoney(price)}
          </dd>
        </div>
      </dl>
      <div className="flex flex-col gap-0.5 rounded-lg bg-canvas px-3 py-2.5">
        <p className="text-body-sm font-medium text-fg">
          {t('renews', { date: formatDay(renewsOn, 'long'), price: formatMoney(price) })}
        </p>
        <p className="text-caption text-fg-secondary">
          {t('startsNow', { time: formatClock(SAMPLE_SESSION.time) })}
        </p>
      </div>
      {children}
      <p className="text-caption text-fg-secondary">{t('terms')}</p>
    </section>
  );
}

/** Phones: the plan, renewal and price on top, with a link to change the period. */
function PhoneSummary({
  period,
  onChangePeriod,
}: {
  period: BillingPeriod;
  onChangePeriod: (period: BillingPeriod) => void;
}) {
  const t = useTranslations('Billing.Checkout');
  const { price, vat, renewsOn } = useOrder(period);
  return (
    <section className="flex flex-col gap-2 rounded-2xl border border-line bg-surface p-4 md:hidden">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-body-md font-medium text-fg">{t('phoneLine', { period })}</p>
          <p className="text-caption text-fg-secondary">
            {t('phoneRenews', { date: formatDay(renewsOn, 'long'), vat: formatMoney(vat) })}
          </p>
        </div>
        <p key={period} className="animate-fade-in text-h3 font-bold text-fg">
          {formatMoney(price)}
        </p>
      </div>
      <button
        type="button"
        onClick={() => onChangePeriod(period === 'annual' ? 'monthly' : 'annual')}
        className="self-start rounded-sm text-body-md font-medium text-link focus-visible:shadow-focus focus-visible:outline-none"
      >
        {period === 'annual'
          ? t('changeToMonthly')
          : t('changeToAnnual', { saving: formatMoney(ANNUAL_SAVING) })}
      </button>
    </section>
  );
}

/** "Confirming your payment…": can't be closed while the payment runs. */
function ProcessingDialog({ open }: { open: boolean }) {
  const t = useTranslations('Billing.Checkout');
  const titleId = useId();
  const bodyId = useId();
  return (
    <Dialog open={open} labelledBy={titleId} describedBy={bodyId} isAlert className="md:w-[320px]">
      <div role="status" className="flex flex-col items-center gap-3 py-2 text-center">
        <span
          aria-hidden
          className="size-9 rounded-full border-[3px] border-brand-soft border-t-action-primary motion-safe:animate-spin"
        />
        <h2 id={titleId} className="text-body-lg font-semibold text-fg">
          {t('processingTitle')}
        </h2>
        <p id={bodyId} className="text-body-sm text-fg-secondary">
          {t('processingBody')}
        </p>
      </div>
    </Dialog>
  );
}
