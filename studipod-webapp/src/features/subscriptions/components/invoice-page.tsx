'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Pill } from '@/features/settings/components/settings-ui';
import { cn } from '@/lib/utilities/cn';

import { formatDay } from '../lib/billing';
import { defaultCard, useBillingStore } from '../lib/billing-store';
import { PLAN_BILLING_HREF, SubpageHeader, useBillingAccount } from './billing-ui';
import { InvoiceSummary, useInvoiceActions } from './invoice-summary';

/**
 * One invoice on its own page (design "Mobile / Plan & billing — invoice"), opened from the
 * phone's invoice list: the number, Paid and the date, the amounts, Bill to, Download PDF
 * and Email me a copy. Wider screens open the same invoice in a popup instead.
 */
export function InvoicePage({ number }: { number: string }) {
  const t = useTranslations('Billing.Invoice');
  const tb = useTranslations('Billing');
  useBillingAccount();
  const invoice = useBillingStore(
    (state) => state.invoices.find((entry) => entry.number === number) ?? null,
  );
  const card = useBillingStore((state) =>
    invoice
      ? (state.cards.find((saved) => saved.id === invoice.cardId) ?? defaultCard(state))
      : null,
  );
  const details = useBillingStore((state) => state.details);
  const actions = useInvoiceActions(invoice, card, details);

  if (!invoice) {
    return (
      <div className="flex animate-enter flex-col gap-5 md:max-w-[640px] md:gap-6">
        <SubpageHeader title={t('title', { number })} phoneTitle={tb('metaInvoice')} />
        <Alert
          tone="info"
          title={t('notFoundTitle')}
          actions={
            <Link
              href={PLAN_BILLING_HREF}
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
            >
              {tb('back')}
            </Link>
          }
        >
          {t('notFoundBody')}
        </Alert>
      </div>
    );
  }

  const isPaid = invoice.status === 'paid';
  const date = formatDay(invoice.issuedOn, 'long');
  return (
    <div className="flex animate-enter flex-col gap-4 md:max-w-[640px] md:gap-6">
      <SubpageHeader
        title={t('title', { number: invoice.number })}
        phoneTitle={tb('metaInvoice')}
      />
      <div className="flex flex-col items-start gap-2 md:hidden">
        <p className="text-h2 font-bold text-fg">{invoice.number}</p>
        <Pill tone={isPaid ? 'success' : 'danger'} icon={isPaid ? 'check' : 'alert'}>
          {isPaid ? t('paidChip', { date }) : t('failedChip', { date })}
        </Pill>
      </div>
      <InvoiceSummary invoice={invoice} card={card} details={details} layout="page" />
      <div className="flex flex-col gap-3 md:flex-row-reverse md:justify-end">
        <Button fullWidth onClick={actions.download} className="gap-2 md:w-auto">
          <ShellIcon name="folder" size={18} />
          {t('download')}
        </Button>
        <Button
          variant="secondary"
          fullWidth
          onClick={actions.email}
          isLoading={actions.isEmailing}
          className="gap-2 md:w-auto"
        >
          {actions.isEmailing ? null : <ShellIcon name="mail" size={18} />}
          {t('email')}
        </Button>
      </div>
    </div>
  );
}
