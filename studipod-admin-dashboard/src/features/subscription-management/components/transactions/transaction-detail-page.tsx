'use client';

import { SearchX, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';

import type { PaymentDetail } from '../../api/contract';
import { usePayment } from '../../api/queries';
import { isNotFound } from '../../lib/errors';
import { cardLabel, ERASED_PERSON, formatDateTime, transactionStatus } from '../../lib/format';
import { formatUsd } from '../../lib/money';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  billingHref,
  DetailSkeleton,
  Facts,
  LoadErrorState,
  NoBillingAccess,
  PersonCell,
  Quiet,
  SettingsCard,
  STATE_BOX,
  StatusPill,
  subscriptionHref,
} from '../billing-ui';
import { InvoicesCard } from '../subscriptions/subscription-detail-page';
import { RefundDialog } from './refund-dialog';

const LIST_CRUMB = { label: 'Transactions', href: '/billing/transactions' };
const BACK = { href: LIST_CRUMB.href, label: LIST_CRUMB.label };

/** Transactions › one payment: what was paid, the card, the invoice and its refunds. */
export function TransactionDetailPage({ id }: { id: string }) {
  const { canView, canManage } = useBillingPermissions();
  const query = usePayment(id, canView);
  const payment = query.data;
  const [isRefunding, setIsRefunding] = useState(false);
  const canRefund = Boolean(payment && canManage && payment.refundableCents > 0);
  const title = payment
    ? `${formatUsd(payment.amountCents)} from ${payment.user?.fullName ?? ERASED_PERSON}`
    : 'Payment';

  const refundButton = canRefund ? (
    <Button variant="danger" onClick={() => setIsRefunding(true)} aria-haspopup="dialog">
      <Undo2 aria-hidden className="size-4" />
      Refund
    </Button>
  ) : null;

  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[BILLING_CRUMB, LIST_CRUMB, { label: 'Payment' }]}
        back={BACK}
        badge={
          payment ? (
            <StatusPill
              status={transactionStatus('payment', payment.status)}
              className="max-md:hidden"
            />
          ) : undefined
        }
        description={
          payment
            ? [payment.planName, formatDateTime(payment.occurredAt)].filter(Boolean).join(' · ')
            : undefined
        }
        actions={refundButton}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoBillingAccess />
        ) : query.isPending ? (
          <DetailSkeleton label="Loading the payment…" />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this payment"
                description="The link may be wrong."
                actions={
                  <Link
                    href={billingHref('/transactions')}
                    className={buttonVariants({ variant: 'secondary' })}
                  >
                    Back to Transactions
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this payment"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <PaymentBody payment={query.data} canManage={canManage} refundButton={refundButton} />
        )}
      </PageContent>
      {payment && isRefunding ? (
        <RefundDialog payment={payment} onClose={() => setIsRefunding(false)} />
      ) : null}
    </>
  );
}

function PaymentBody({
  payment,
  canManage,
  refundButton,
}: {
  payment: PaymentDetail;
  canManage: boolean;
  refundButton: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      {refundButton ? <div className="flex lg:hidden [&>*]:flex-1">{refundButton}</div> : null}
      {payment.failureMessage ? (
        <Alert tone="error" title="This payment failed">
          {payment.failureMessage}
        </Alert>
      ) : null}
      {!canManage ? (
        <Alert tone="info" title="You can view this payment">
          Refunds need the billing.manage permission.
        </Alert>
      ) : null}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <SettingsCard index={0} title="Payment">
            <Facts
              rows={[
                { label: 'Amount', value: formatUsd(payment.amountCents) },
                { label: 'Refunded', value: formatUsd(payment.amountRefundedCents) },
                { label: 'Still refundable', value: formatUsd(payment.refundableCents) },
                {
                  label: 'Status',
                  value: <StatusPill status={transactionStatus('payment', payment.status)} />,
                },
                { label: 'Card', value: cardLabel(payment.cardBrand, payment.cardLast4) },
                { label: 'Paid on', value: formatDateTime(payment.occurredAt) },
                ...(payment.planName ? [{ label: 'Plan', value: payment.planName }] : []),
                ...(payment.subscriptionId
                  ? [
                      {
                        label: 'Subscription',
                        value: (
                          <Link
                            href={subscriptionHref(payment.subscriptionId)}
                            className="text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                          >
                            Open subscription
                          </Link>
                        ),
                      },
                    ]
                  : []),
                ...(payment.stripePaymentIntentId
                  ? [
                      {
                        label: 'Stripe payment',
                        value: (
                          <code className="truncate font-mono text-caption">
                            {payment.stripePaymentIntentId}
                          </code>
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </SettingsCard>
          <InvoicesCard invoices={payment.invoice ? [payment.invoice] : []} index={1} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <SettingsCard index={1} title="Candidate">
            <PersonCell user={payment.user} />
          </SettingsCard>
          <RefundsCard payment={payment} />
        </div>
      </div>
    </div>
  );
}

function RefundsCard({ payment }: { payment: PaymentDetail }) {
  return (
    <SettingsCard index={2} title="Refunds">
      {payment.refunds.length === 0 ? (
        <Quiet>Nothing has been refunded.</Quiet>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {payment.refunds.map((refund) => (
            <li key={refund.id} className="flex flex-col gap-1 py-3">
              <span className="flex items-center justify-between gap-3">
                <span className="text-body-sm font-semibold text-fg tabular-nums">
                  {formatUsd(refund.amountCents)}
                </span>
                <StatusPill status={transactionStatus('refund', refund.status)} />
              </span>
              <span className="text-caption text-fg-secondary">
                {formatDateTime(refund.createdAt)}
                {refund.administratorName ? ` · by ${refund.administratorName}` : ''}
              </span>
              {refund.reason ? (
                <span className="text-caption break-words text-fg-secondary">{refund.reason}</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}
