'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill, TextButton } from '@/features/settings/components/settings-ui';
import { findCountry } from '@/features/settings/lib/sample-settings';
import { cn } from '@/lib/utilities/cn';

import { formatDay, formatMoney } from '../lib/billing';
import {
  lastDayOfPlus,
  nextCharge,
  retryDay,
  type BillingDetails,
  type Invoice,
  type SavedCard,
  type Subscription,
} from '../lib/billing-store';
import { BillingCard, CardLine, FOCUS, PLAN_BILLING_HREF, useCardName } from './billing-ui';

export function invoiceHref(invoice: Pick<Invoice, 'number'>): Route {
  return `${PLAN_BILLING_HREF}/invoices/${invoice.number}` as Route;
}

/** Free: nothing paid yet (design "Billing history"). */
export function BillingHistoryEmpty() {
  const t = useTranslations('Billing.History');
  return (
    <BillingCard title={t('title')} titleId="billing-history">
      <div className="flex flex-col items-center gap-1 py-6 text-center max-md:hidden">
        <ShellIcon name="card" size={22} className="mb-2 text-icon" />
        <p className="text-body-md font-medium text-fg">{t('emptyTitle')}</p>
        <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
      </div>
      <p className="text-body-sm text-fg-secondary md:hidden">{t('emptyShort')}</p>
    </BillingCard>
  );
}

/** Free: no card saved yet. */
export function NoPaymentMethod() {
  const t = useTranslations('Billing.Methods');
  return (
    <BillingCard title={t('phoneTitle')} titleId="billing-no-card">
      <p className="text-body-sm text-fg-secondary">{t('none')}</p>
    </BillingCard>
  );
}

/**
 * Invoices: a table on tablet and desktop (View opens it, a failed one has Pay now); phones
 * list them and each opens its own page.
 */
export function InvoicesCard({
  invoices,
  onView,
  onPayNow,
}: {
  invoices: readonly Invoice[];
  onView: (invoice: Invoice) => void;
  onPayNow: () => void;
}) {
  const t = useTranslations('Billing.Invoices');
  const status = (invoice: Invoice) =>
    invoice.status === 'paid' ? (
      <Pill tone="success">{t('paid')}</Pill>
    ) : (
      <Pill tone="danger">{t('failed')}</Pill>
    );
  return (
    <BillingCard title={t('title')} titleId="billing-invoices">
      <table className="w-full table-fixed border-collapse text-left max-md:hidden">
        <thead>
          <tr className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
            <th scope="col" className="w-[20%] pb-2 font-semibold">
              {t('date')}
            </th>
            <th scope="col" className="w-[23%] pb-2 font-semibold">
              {t('number')}
            </th>
            <th scope="col" className="w-[22%] pb-2 font-semibold">
              {t('description')}
            </th>
            <th scope="col" className="w-[13%] pb-2 font-semibold">
              {t('amount')}
            </th>
            <th scope="col" className="w-[12%] pb-2 font-semibold">
              {t('status')}
            </th>
            <th scope="col" className="pb-2">
              <span className="sr-only">{t('view')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {invoices.map((invoice) => (
            <tr key={invoice.number} className="text-body-md text-fg">
              <td className="py-2.5">{formatDay(invoice.issuedOn, 'long')}</td>
              <td className="py-2.5 font-medium">{invoice.number}</td>
              <td className="py-2.5">{t('descriptionValue', { period: invoice.period })}</td>
              <td className="py-2.5 font-medium">{formatMoney(invoice.amount)}</td>
              <td className="py-2.5">{status(invoice)}</td>
              <td className="py-2.5 text-right">
                {invoice.status === 'failed' ? (
                  <TextButton onClick={onPayNow} className="text-body-md">
                    {t('payNow')}
                  </TextButton>
                ) : (
                  <TextButton
                    onClick={() => onView(invoice)}
                    aria-label={t('viewLabel', { number: invoice.number })}
                    className="text-body-md"
                  >
                    {t('view')}
                  </TextButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="-mx-1 flex flex-col md:hidden">
        {invoices.map((invoice) => (
          <li key={invoice.number}>
            <Link
              href={invoiceHref(invoice)}
              className={cn(
                'flex items-center gap-3 rounded-lg px-1 py-2 transition-colors duration-150 ease-out active:bg-subtle',
                FOCUS,
              )}
            >
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="text-body-md font-medium text-fg">
                  {t('phoneSummary', {
                    date: formatDay(invoice.issuedOn, 'long'),
                    amount: formatMoney(invoice.amount),
                  })}
                </p>
                <p className="truncate text-caption text-fg-secondary">
                  {t('phoneDetail', { number: invoice.number, period: invoice.period })}
                </p>
              </div>
              {status(invoice)}
              <ShellIcon name="chev-right" size={18} className="shrink-0 text-icon" />
            </Link>
          </li>
        ))}
      </ul>
    </BillingCard>
  );
}

/** "Next payment": what's charged next and to which card (tablet and desktop). */
export function NextPaymentCard({
  subscription,
  card,
}: {
  subscription: Subscription;
  card: SavedCard | null;
}) {
  const t = useTranslations('Billing.Next');
  const cardName = useCardName();
  let headline: string;
  let detail: string | null = card ? cardName(card) : null;
  if (subscription.status === 'cancelled') {
    headline = t('none', { date: formatDay(lastDayOfPlus(subscription), 'short') });
    detail = t('noneBody');
  } else if (subscription.status === 'pastDue') {
    headline = t('retry', {
      amount: formatMoney(nextCharge(subscription)),
      date: formatDay(retryDay(subscription), 'short'),
    });
  } else {
    headline = t('amountOn', {
      amount: formatMoney(nextCharge(subscription)),
      date: formatDay(subscription.renewsOn, 'long'),
    });
  }
  return (
    <section
      aria-label={t('label')}
      className="flex flex-col gap-1 rounded-2xl bg-brand-soft px-4 py-4 max-md:hidden md:px-4 md:py-5"
    >
      <p className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-link uppercase">
        {t('label')}
      </p>
      <p className="text-body-lg font-semibold text-fg">{headline}</p>
      {detail ? <p className="text-caption text-fg-secondary">{detail}</p> : null}
    </section>
  );
}

/** Saved cards: the default one marked, the others can become it; Add opens a popup. */
export function PaymentMethodsCard({
  cards,
  defaultCardId,
  onAdd,
  onMakeDefault,
}: {
  cards: readonly SavedCard[];
  defaultCardId: string | null;
  onAdd: () => void;
  onMakeDefault: (card: SavedCard) => void;
}) {
  const t = useTranslations('Billing.Methods');
  const cardName = useCardName();
  return (
    <BillingCard
      titleId="billing-methods"
      title={
        <>
          <span className="max-md:hidden">{t('title')}</span>
          <span className="md:hidden">{t('phoneTitle')}</span>
        </>
      }
      aside={
        <TextButton onClick={onAdd} aria-label={t('addLabel')} className="text-body-md">
          {t('add')}
        </TextButton>
      }
    >
      <ul className="flex flex-col gap-3">
        {cards.map((card) => (
          <li key={card.id} className="animate-enter">
            <CardLine
              card={card}
              aside={
                card.id === defaultCardId ? (
                  <Pill tone="success">{t('default')}</Pill>
                ) : (
                  <TextButton
                    onClick={() => onMakeDefault(card)}
                    aria-label={t('makeDefaultLabel', { card: cardName(card) })}
                  >
                    {t('makeDefault')}
                  </TextButton>
                )
              }
            />
          </li>
        ))}
      </ul>
    </BillingCard>
  );
}

/** Who invoices are made out to; Edit opens a popup. */
export function BillingDetailsCard({
  details,
  onEdit,
}: {
  details: BillingDetails;
  onEdit: () => void;
}) {
  const t = useTranslations('Billing.Details');
  const place = details.postcode
    ? t('place', { country: findCountry(details.countryCode).name, postcode: details.postcode })
    : findCountry(details.countryCode).name;
  return (
    <BillingCard
      title={t('title')}
      titleId="billing-details"
      aside={
        <TextButton onClick={onEdit} aria-label={t('editLabel')} className="text-body-md">
          {t('edit')}
        </TextButton>
      }
    >
      <div className="flex flex-col gap-3 text-body-md text-fg">
        <p>{details.name}</p>
        {details.address ? <p>{details.address}</p> : null}
        <p>{place}</p>
        {details.vatNumber ? <p>{details.vatNumber}</p> : null}
        <p className="break-words">{t('receipts', { email: details.email })}</p>
      </div>
    </BillingCard>
  );
}
