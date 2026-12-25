'use client';

import { Badge } from '@/components/ui/badge';

import type { AdminPlan } from '../../api/contract';
import { formatCount, formatDay, INTERVAL_LABELS } from '../../lib/format';
import { formatUsd } from '../../lib/money';
import { Facts, Quiet, SettingsCard } from '../billing-ui';

const idOrNone = (id: string | null) =>
  id ? <code className="truncate font-mono text-caption">{id}</code> : 'Not created yet';

/** Who is on the plan, and whether Stripe has its product and prices. */
export function PlanStripeCard({ plan, index }: { plan: AdminPlan; index: number }) {
  return (
    <SettingsCard
      index={index}
      title="Stripe"
      subtitle={
        plan.isDefault
          ? 'The Free plan isn’t sold, so Stripe has nothing for it.'
          : 'Each price lives in Stripe as well.'
      }
      action={
        plan.isDefault ? null : (
          <Badge tone={plan.stripe.synced ? 'success' : 'warning'} showDot>
            {plan.stripe.synced ? 'In sync' : 'Not in sync'}
          </Badge>
        )
      }
    >
      <Facts
        rows={[
          { label: 'Subscribers', value: formatCount(plan.activeSubscribers) },
          { label: 'Complimentary', value: formatCount(plan.complimentaryUsers) },
          ...(plan.comingSoonLabel
            ? [{ label: 'Waitlist', value: formatCount(plan.waitlistCount) }]
            : []),
          ...(plan.isDefault
            ? []
            : [
                { label: 'Product', value: idOrNone(plan.stripe.productId) },
                { label: 'Monthly price', value: idOrNone(plan.stripe.monthPriceId) },
                { label: 'Yearly price', value: idOrNone(plan.stripe.yearPriceId) },
              ]),
          { label: 'Last changed', value: formatDay(plan.updatedAt) },
        ]}
      />
    </SettingsCard>
  );
}

/** Every price the plan has had, newest first. Old prices still bill the people on them. */
export function PriceHistoryCard({ plan, index }: { plan: AdminPlan; index: number }) {
  if (plan.isDefault) return null;
  const history = [...plan.priceHistory].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <SettingsCard
      index={index}
      title="Price history"
      subtitle="Archived prices keep billing the people who signed up on them."
    >
      {history.length === 0 ? (
        <Quiet>No prices yet.</Quiet>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {history.map((entry) => (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-body-sm font-medium text-fg tabular-nums">
                  {formatUsd(entry.amountCents)} · {INTERVAL_LABELS[entry.interval]}
                </span>
                <span className="truncate text-caption text-fg-secondary">
                  {entry.archivedAt
                    ? `${formatDay(entry.createdAt)} to ${formatDay(entry.archivedAt)}`
                    : `Since ${formatDay(entry.createdAt)}`}
                </span>
              </span>
              <Badge tone={entry.archivedAt ? 'neutral' : 'success'}>
                {entry.archivedAt ? 'Archived' : 'Current'}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}
