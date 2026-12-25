'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import type { BillingInvoice, InvoiceStatus } from '../api/contract';
import { useInvoicePages } from '../hooks/use-billing';
import { formatInstant, formatUsd } from '../lib/billing';
import { isSafeRedirect } from '../lib/checkout-flow';
import { BillingCard, FOCUS, invoiceHref } from './billing-ui';

const STATUS_TONES: Record<InvoiceStatus, 'success' | 'danger' | 'warning' | 'neutral'> = {
  paid: 'success',
  open: 'warning',
  uncollectible: 'danger',
  void: 'neutral',
  draft: 'neutral',
};

/** "Paid", "Due", "Refunded"…: a refund shows over the payment it undid. */
export function InvoiceStatusPill({ invoice }: { invoice: BillingInvoice }) {
  const t = useTranslations('Billing.Invoices.statuses');
  if (invoice.amountRefundedCents > 0) return <Pill tone="neutral">{t('refunded')}</Pill>;
  return <Pill tone={STATUS_TONES[invoice.status]}>{t(invoice.status)}</Pill>;
}

/** What the invoice was for: its plan, or "StudiPod plan". */
export function useInvoiceWords() {
  const t = useTranslations('Billing.Invoices');
  return {
    name: (invoice: BillingInvoice) => invoice.number ?? t('noNumber'),
    description: (invoice: BillingInvoice) => invoice.planName ?? t('anyPlan'),
    amount: (invoice: BillingInvoice) =>
      formatUsd(invoice.status === 'paid' ? invoice.amountPaidCents : invoice.amountDueCents),
  };
}

/** A link to one of Stripe's invoice pages, opened in a new tab. Hidden without a safe URL. */
export function StripeLink({
  url,
  label,
  children,
  className,
}: {
  url: string | null;
  label?: string;
  children: React.ReactNode;
  className?: string;
}) {
  if (!url || !isSafeRedirect(url)) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={label}
      className={cn(
        'shrink-0 rounded-sm text-body-md font-medium text-link hover:underline',
        FOCUS,
        className,
      )}
    >
      {children}
    </a>
  );
}

/**
 * Invoices from `GET /billing/invoices`, newest first: a table on tablet and desktop with
 * Stripe's invoice page and PDF, a list on phones where each opens its own page.
 */
export function InvoicesCard() {
  const t = useTranslations('Billing.Invoices');
  return (
    <BillingCard title={t('title')} titleId="billing-invoices">
      <InvoicePages />
    </BillingCard>
  );
}

function InvoicePages() {
  const t = useTranslations('Billing.Invoices');
  const query = useInvoicePages();

  if (query.isPending) {
    return (
      <div role="status" aria-busy="true" className="flex flex-col gap-2">
        <span className="sr-only">{t('loading')}</span>
        {[0, 1].map((row) => (
          <span
            key={row}
            aria-hidden
            className="block h-10 rounded-lg bg-subtle motion-safe:animate-pulse"
          />
        ))}
      </div>
    );
  }
  if (query.isError) {
    return (
      <Alert
        tone="danger"
        title={t('errorTitle')}
        actions={
          <AlertAction icon="refresh" onClick={() => void query.refetch()}>
            {t('retry')}
          </AlertAction>
        }
      >
        {t('errorBody')}
      </Alert>
    );
  }
  const items = query.data.pages.flatMap((page) => page.items);
  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 py-6 text-center">
        <ShellIcon name="card" size={22} className="mb-2 text-icon" />
        <p className="text-body-md font-medium text-fg">{t('emptyTitle')}</p>
        <p className="text-body-sm text-fg-secondary">{t('emptyBody')}</p>
      </div>
    );
  }
  return (
    <>
      <InvoiceTable invoices={items} />
      <InvoiceList invoices={items} />
      {query.hasNextPage ? (
        <Button
          variant="secondary"
          size="md"
          onClick={() => void query.fetchNextPage()}
          isLoading={query.isFetchingNextPage}
          className="self-start max-md:h-12 max-md:w-full"
        >
          {t('more')}
        </Button>
      ) : null}
    </>
  );
}

function InvoiceTable({ invoices }: { invoices: readonly BillingInvoice[] }) {
  const t = useTranslations('Billing.Invoices');
  const words = useInvoiceWords();
  return (
    <table className="w-full table-fixed border-collapse text-left max-md:hidden">
      <thead>
        <tr className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
          <th scope="col" className="w-[18%] pb-2 font-semibold">
            {t('date')}
          </th>
          <th scope="col" className="w-[22%] pb-2 font-semibold">
            {t('number')}
          </th>
          <th scope="col" className="w-[18%] pb-2 font-semibold">
            {t('description')}
          </th>
          <th scope="col" className="w-[12%] pb-2 font-semibold">
            {t('amount')}
          </th>
          <th scope="col" className="w-[12%] pb-2 font-semibold">
            {t('status')}
          </th>
          <th scope="col" className="pb-2">
            <span className="sr-only">{t('links')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {invoices.map((invoice) => {
          const name = words.name(invoice);
          return (
            <tr key={invoice.id} className="text-body-md text-fg">
              <td className="py-2.5">{formatInstant(invoice.issuedAt, 'long')}</td>
              <td className="truncate py-2.5 font-medium">
                <Link
                  href={invoiceHref(invoice.id)}
                  className={cn('rounded-sm hover:underline', FOCUS)}
                >
                  {name}
                </Link>
              </td>
              <td className="truncate py-2.5">{words.description(invoice)}</td>
              <td className="py-2.5 font-medium">{words.amount(invoice)}</td>
              <td className="py-2.5">
                <InvoiceStatusPill invoice={invoice} />
              </td>
              <td className="py-2.5">
                <span className="flex justify-end gap-4">
                  <StripeLink
                    url={invoice.hostedInvoiceUrl}
                    label={t('viewLabel', { number: name })}
                  >
                    {t('view')}
                  </StripeLink>
                  <StripeLink url={invoice.invoicePdfUrl} label={t('pdfLabel', { number: name })}>
                    {t('pdf')}
                  </StripeLink>
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function InvoiceList({ invoices }: { invoices: readonly BillingInvoice[] }) {
  const t = useTranslations('Billing.Invoices');
  const words = useInvoiceWords();
  return (
    <ul className="-mx-1 flex flex-col md:hidden">
      {invoices.map((invoice) => (
        <li key={invoice.id}>
          <Link
            href={invoiceHref(invoice.id)}
            className={cn(
              'flex items-center gap-3 rounded-lg px-1 py-2 transition-colors duration-150 ease-out active:bg-subtle',
              FOCUS,
            )}
          >
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-body-md font-medium text-fg">
                {t('phoneSummary', {
                  date: formatInstant(invoice.issuedAt, 'long'),
                  amount: words.amount(invoice),
                })}
              </p>
              <p className="truncate text-caption text-fg-secondary">
                {t('phoneDetail', {
                  number: words.name(invoice),
                  plan: words.description(invoice),
                })}
              </p>
            </div>
            <InvoiceStatusPill invoice={invoice} />
            <ShellIcon name="chev-right" size={18} className="shrink-0 text-icon" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * Payment method: cards are kept by Stripe, never by StudiPod, so this opens the Customer
 * Portal to change one (and to see receipts or cancel).
 */
export function PaymentMethodCard({
  hasCustomer,
  onPortal,
  isOpeningPortal,
}: {
  hasCustomer: boolean;
  onPortal: () => void;
  isOpeningPortal: boolean;
}) {
  const t = useTranslations('Billing.Payment');
  return (
    <BillingCard title={t('title')} titleId="billing-payment">
      <p className="text-body-sm text-fg-secondary">{hasCustomer ? t('body') : t('none')}</p>
      {hasCustomer ? (
        <Button
          variant="secondary"
          size="md"
          onClick={onPortal}
          isLoading={isOpeningPortal}
          className="gap-2 self-start max-md:h-12 max-md:w-full"
        >
          {isOpeningPortal ? null : <ShellIcon name="card" size={18} />}
          {t('manage')}
        </Button>
      ) : null}
    </BillingCard>
  );
}
