'use client';

import { useTranslations } from 'next-intl';

import { useSampleRequest } from '@/features/settings/components/settings-ui';
import { findCountry } from '@/features/settings/lib/sample-settings';
import { notify } from '@/components/ui/toast';

import { VAT_PERCENT, addDays, addMonths, formatDay, formatMoney, splitVat } from '../lib/billing';
import type { BillingDetails, Invoice, SavedCard } from '../lib/billing-store';
import { downloadPdf, type PdfLine } from '../lib/invoice-pdf';
import { useCardName } from './billing-ui';

const OVERLINE = 'text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase';

/** The days an invoice covers: a month (or a year) from the day it was charged. */
export function invoicePeriod(invoice: Invoice) {
  const end = addDays(addMonths(invoice.issuedOn, invoice.period === 'annual' ? 12 : 1), -1);
  return { start: invoice.issuedOn, end };
}

function placeOf(details: BillingDetails) {
  const country = findCountry(details.countryCode).name;
  return details.postcode ? `${country} · ${details.postcode}` : country;
}

/**
 * An invoice's body: From and Bill to, then the line, VAT and total in a grey box. Phones (its
 * own page) put the amounts first and Bill to under them, with the card it was paid with.
 */
export function InvoiceSummary({
  invoice,
  card,
  details,
  layout = 'popup',
}: {
  invoice: Invoice;
  card: SavedCard | null;
  details: BillingDetails | null;
  layout?: 'popup' | 'page';
}) {
  const t = useTranslations('Billing.Invoice');
  const cardName = useCardName();
  const { net, vat } = splitVat(invoice.amount);
  const { start, end } = invoicePeriod(invoice);
  const isPaid = invoice.status === 'paid';
  const amounts = (
    <dl className="flex flex-col gap-2.5 rounded-xl bg-canvas p-4 text-body-sm">
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-fg-secondary">
          {t(layout === 'page' ? 'phoneLine' : 'line', {
            period: invoice.period,
            start: formatDay(start, 'short'),
            end: formatDay(end, layout === 'page' ? 'short' : 'long'),
          })}
        </dt>
        <dd className="text-fg">{formatMoney(net)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-fg-secondary">{t('vat', { percent: VAT_PERCENT })}</dt>
        <dd className="text-fg">{formatMoney(vat)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-body-md font-medium text-fg">
          {isPaid ? t('totalPaid') : t('totalDue')}
        </dt>
        <dd className="text-h4 font-bold text-fg md:text-body-lg">{formatMoney(invoice.amount)}</dd>
      </div>
    </dl>
  );
  const billTo = details ? (
    <div className="flex flex-col gap-1 text-body-sm text-fg">
      <p className={OVERLINE}>{t('billTo')}</p>
      <p>{details.name}</p>
      <p>{placeOf(details)}</p>
      {layout === 'popup' ? <p className="break-words">{details.email}</p> : null}
      {layout === 'page' && card ? (
        <p>
          {isPaid
            ? t('paidWith', { card: cardName(card) })
            : t('chargedTo', { card: cardName(card) })}
        </p>
      ) : null}
    </div>
  ) : null;

  if (layout === 'page') {
    return (
      <div className="flex flex-col gap-4">
        <div className="rounded-2xl border border-line bg-surface p-1">{amounts}</div>
        {billTo ? (
          <div className="rounded-2xl border border-line bg-surface p-4">{billTo}</div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-4 max-sm:grid-cols-1">
        <div className="flex flex-col gap-1 text-body-sm text-fg">
          <p className={OVERLINE}>{t('from')}</p>
          <p>{t('company')}</p>
          <p>{t('companyPlace')}</p>
          <p>{t('vatPending')}</p>
        </div>
        {billTo}
      </div>
      {amounts}
    </div>
  );
}

/** Email me a copy (a sample request) and Download PDF (a real file, made in the browser). */
export function useInvoiceActions(
  invoice: Invoice | null,
  card: SavedCard | null,
  details: BillingDetails | null,
) {
  const t = useTranslations('Billing.Invoice');
  const tb = useTranslations('Billing');
  const cardName = useCardName();
  const { isBusy, run } = useSampleRequest();
  const toast = (id: string, title: string, description: string) =>
    notify.success({ id, title, description, dismissLabel: tb('dismiss') });

  const email = () => {
    if (!invoice) return;
    run(() =>
      toast(
        'invoice-emailed',
        t('emailedTitle'),
        t('emailedBody', { number: invoice.number, email: details?.email ?? '' }),
      ),
    );
  };

  const download = () => {
    if (!invoice) return;
    const { net, vat } = splitVat(invoice.amount);
    const { start, end } = invoicePeriod(invoice);
    const isPaid = invoice.status === 'paid';
    const lines: PdfLine[] = [
      { text: t('title', { number: invoice.number }), size: 20, isBold: true },
      {
        text: card
          ? t(isPaid ? 'paidOn' : 'failedOn', {
              date: formatDay(invoice.issuedOn, 'long'),
              card: cardName(card),
            })
          : formatDay(invoice.issuedOn, 'long'),
        gapBefore: 4,
      },
      { text: t('from').toUpperCase(), size: 9, isBold: true, gapBefore: 18 },
      { text: t('company') },
      { text: t('companyPlace') },
      { text: t('vatPending') },
      ...(details
        ? [
            { text: t('billTo').toUpperCase(), size: 9, isBold: true, gapBefore: 14 },
            { text: details.name },
            ...(details.address ? [{ text: details.address }] : []),
            { text: placeOf(details) },
            ...(details.vatNumber ? [{ text: details.vatNumber }] : []),
            { text: details.email },
          ]
        : []),
      {
        text: `${t('line', {
          period: invoice.period,
          start: formatDay(start, 'short'),
          end: formatDay(end, 'long'),
        })}    ${formatMoney(net)}`,
        gapBefore: 18,
      },
      { text: `${t('vat', { percent: VAT_PERCENT })}    ${formatMoney(vat)}` },
      {
        text: `${isPaid ? t('totalPaid') : t('totalDue')}    ${formatMoney(invoice.amount)}`,
        isBold: true,
        size: 13,
        gapBefore: 6,
      },
    ];
    const file = `${invoice.number}.pdf`;
    downloadPdf(file, lines);
    toast('invoice-downloaded', t('downloadedTitle'), t('downloadedBody', { file }));
  };

  return { email, download, isEmailing: isBusy };
}
