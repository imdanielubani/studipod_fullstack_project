'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SettingsSkeleton } from '@/features/settings/components/settings-ui';
import { isApiError } from '@/lib/api/api-error';
import { cn } from '@/lib/utilities/cn';

import type { BillingInvoice } from '../api/contract';
import { useInvoice } from '../hooks/use-billing';
import { formatInstant, formatUsd } from '../lib/billing';
import { isSafeRedirect } from '../lib/checkout-flow';
import { InvoiceStatusPill, useInvoiceWords } from './billing-cards';
import { BillingCard, PLAN_BILLING_HREF, SubpageHeader, UsdNote } from './billing-ui';

const PAGE = 'flex animate-enter flex-col gap-4 md:max-w-[640px] md:gap-6';
const NOT_FOUND = 404;

/**
 * One invoice from `GET /billing/invoices/:id`: its number, status, dates and amounts, with
 * Stripe's invoice page and PDF (Stripe makes and keeps both).
 */
export function InvoicePage({ id }: { id: string }) {
  const t = useTranslations('Billing.Invoice');
  const tb = useTranslations('Billing');
  const query = useInvoice(id);
  const words = useInvoiceWords();
  const invoice = query.data;
  const header = (
    <SubpageHeader
      title={invoice ? t('title', { number: words.name(invoice) }) : tb('metaInvoice')}
      phoneTitle={tb('metaInvoice')}
    />
  );

  if (query.isPending) {
    return (
      <div className={PAGE}>
        {header}
        <SettingsSkeleton />
      </div>
    );
  }
  if (query.isError) {
    const isNotFound = isApiError(query.error) && query.error.status === NOT_FOUND;
    return (
      <div className={PAGE}>
        {header}
        <Alert
          tone={isNotFound ? 'info' : 'danger'}
          title={isNotFound ? t('notFoundTitle') : t('errorTitle')}
          actions={
            isNotFound ? (
              <AlertAction href={PLAN_BILLING_HREF}>{tb('back')}</AlertAction>
            ) : (
              <AlertAction icon="refresh" onClick={() => void query.refetch()}>
                {t('retry')}
              </AlertAction>
            )
          }
        >
          {isNotFound ? t('notFoundBody') : t('errorBody')}
        </Alert>
      </div>
    );
  }

  return (
    <div className={PAGE}>
      {header}
      <InvoiceDetails invoice={query.data} />
      <InvoiceLinks invoice={query.data} />
      <UsdNote />
    </div>
  );
}

function Row({
  label,
  value,
  isStrong = false,
}: {
  label: string;
  value: string;
  isStrong?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className={isStrong ? 'font-semibold text-fg' : 'text-fg-secondary'}>{label}</dt>
      <dd className={cn('text-right text-fg', isStrong && 'text-body-lg font-semibold')}>
        {value}
      </dd>
    </div>
  );
}

function InvoiceDetails({ invoice }: { invoice: BillingInvoice }) {
  const t = useTranslations('Billing.Invoice');
  const words = useInvoiceWords();
  const isPaid = invoice.status === 'paid';
  return (
    <BillingCard
      title={words.name(invoice)}
      titleId="invoice-number"
      aside={<InvoiceStatusPill invoice={invoice} />}
    >
      <dl className="flex flex-col gap-3 text-body-md">
        <Row label={t('plan')} value={words.description(invoice)} />
        <Row label={t('issued')} value={formatInstant(invoice.issuedAt, 'long')} />
        {invoice.periodStart && invoice.periodEnd ? (
          <Row
            label={t('period')}
            value={t('periodValue', {
              start: formatInstant(invoice.periodStart, 'long'),
              end: formatInstant(invoice.periodEnd, 'long'),
            })}
          />
        ) : null}
        {invoice.paidAt ? (
          <Row label={t('paidOn')} value={formatInstant(invoice.paidAt, 'long')} />
        ) : null}
        {invoice.amountRefundedCents > 0 ? (
          <Row label={t('refunded')} value={formatUsd(invoice.amountRefundedCents)} />
        ) : null}
        <div className="border-t border-line pt-3">
          <Row
            label={isPaid ? t('amountPaid') : t('amountDue')}
            value={formatUsd(isPaid ? invoice.amountPaidCents : invoice.amountDueCents)}
            isStrong
          />
        </div>
      </dl>
    </BillingCard>
  );
}

function InvoiceLinks({ invoice }: { invoice: BillingInvoice }) {
  const t = useTranslations('Billing.Invoice');
  const hosted = invoice.hostedInvoiceUrl && isSafeRedirect(invoice.hostedInvoiceUrl);
  const pdf = invoice.invoicePdfUrl && isSafeRedirect(invoice.invoicePdfUrl);
  if (!hosted && !pdf) {
    return <p className="text-body-sm text-fg-secondary">{t('noLinks')}</p>;
  }
  return (
    <div className="flex flex-col gap-3 md:flex-row">
      {pdf ? (
        <a
          href={invoice.invoicePdfUrl!}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ size: 'md' }), 'gap-2 max-md:h-12')}
        >
          <ShellIcon name="download" size={18} />
          {t('download')}
        </a>
      ) : null}
      {hosted ? (
        <a
          href={invoice.hostedInvoiceUrl!}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'gap-2 max-md:h-12')}
        >
          <ShellIcon name="link" size={18} />
          {t('view')}
        </a>
      ) : null}
    </div>
  );
}
