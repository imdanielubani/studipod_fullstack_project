'use client';

import { ArrowDownLeft, CreditCard } from 'lucide-react';
import Link from 'next/link';

import { cn } from '@/lib/utils';

import type { TransactionRow } from '../api/contract';
import { ERASED_PERSON, formatDateTime, transactionStatus } from '../lib/format';
import { formatUsd } from '../lib/money';
import { paymentHref, StatusPill } from './billing-ui';

/** A refund reads as money going back: "-$9.99". */
export const signedAmount = (row: Pick<TransactionRow, 'type' | 'amountCents'>) =>
  row.type === 'refund' ? formatUsd(-Math.abs(row.amountCents)) : formatUsd(row.amountCents);

/**
 * A short list of payments and refunds (Billing overview, the dashboard, a user's Plan card).
 * Each row opens the payment.
 */
export function TransactionList({
  items,
  showPerson = true,
}: {
  items: ReadonlyArray<TransactionRow>;
  showPerson?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {items.map((row) => {
        const isRefund = row.type === 'refund';
        const Icon = isRefund ? ArrowDownLeft : CreditCard;
        const who = row.user?.fullName ?? ERASED_PERSON;
        const meta = [showPerson ? who : null, formatDateTime(row.occurredAt)]
          .filter(Boolean)
          .join(' · ');
        return (
          <li key={row.id}>
            <Link
              href={paymentHref(row.paymentId)}
              className="-mx-1.5 flex items-center gap-3 rounded-lg p-1.5 transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-8 shrink-0 place-items-center rounded-full',
                  isRefund ? 'bg-warning-bg text-icon-warning' : 'bg-subtle text-icon-strong',
                )}
              >
                <Icon className="size-4" />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="truncate text-body-sm font-medium text-fg">{row.description}</span>
                <span className="truncate text-caption text-fg-secondary">{meta}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1">
                <span className="text-body-sm font-semibold text-fg tabular-nums">
                  {signedAmount(row)}
                </span>
                <StatusPill status={transactionStatus(row.type, row.status)} />
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
