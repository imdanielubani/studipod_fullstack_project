'use client';

import Link from 'next/link';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { Plan, UserStatus } from '@/features/user-management/api/contract';
import { ProfileCard } from '@/features/user-management/components/profile/profile-ui';
import { PLAN_LABELS, PLAN_TONES } from '@/features/user-management/lib/format';

import type { UserBilling } from '../../api/contract';
import { useUserBilling } from '../../api/queries';
import { overrideEnds, renewalLabel, SUBSCRIPTION_STATUS } from '../../lib/format';
import { formatUsdPer } from '../../lib/money';
import { useBillingPermissions } from '../../lib/permissions';
import { Facts, LoadErrorState, Quiet, StatusPill, subscriptionHref } from '../billing-ui';
import { EndOverrideDialog, GrantOverrideDialog } from '../entitlements/override-dialogs';
import { TransactionList } from '../transaction-list';

export type PlanCardPerson = {
  id: string;
  name: string;
  photoUrl: string | null;
  plan: Plan;
  status: UserStatus;
};

const SOURCE_LABELS: Record<UserBilling['source'], string> = {
  default: 'Free plan',
  subscription: 'Paid subscription',
  complimentary: 'Complimentary',
};

/**
 * Users › a profile › Plan. With billing.view: the plan in force and why, their subscription,
 * complimentary plan and recent payments. With billing.manage: grant or end a complimentary
 * plan. Without billing.view only the plan name shows.
 */
export function UserPlanCard({ person, index }: { person: PlanCardPerson; index: number }) {
  const { canView } = useBillingPermissions();
  if (!canView) {
    return (
      <ProfileCard index={index} title="Plan">
        <Facts
          rows={[
            {
              label: 'Plan',
              value: <Badge tone={PLAN_TONES[person.plan]}>{PLAN_LABELS[person.plan]}</Badge>,
            },
          ]}
        />
      </ProfileCard>
    );
  }
  return <BillingPlanCard person={person} index={index} />;
}

function BillingPlanCard({ person, index }: { person: PlanCardPerson; index: number }) {
  const { canManage } = useBillingPermissions();
  const query = useUserBilling(person.id);
  const [dialog, setDialog] = useState<'grant' | 'end' | null>(null);
  const billing = query.data;
  const canGrant = canManage && person.status !== 'deactivated';

  return (
    <ProfileCard
      index={index}
      title="Plan"
      subtitle="Paid through Stripe, or complimentary from an administrator."
      action={
        canGrant && billing ? (
          <Button variant="secondary" onClick={() => setDialog('grant')} aria-haspopup="dialog">
            Grant complimentary plan
          </Button>
        ) : null
      }
    >
      {query.isPending ? (
        <div role="status" aria-label="Loading their plan…" className="flex flex-col gap-3">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : query.isError ? (
        <LoadErrorState
          title="We couldn’t load their plan"
          error={query.error}
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
          placement="section"
        />
      ) : (
        <BillingFacts billing={query.data} canManage={canManage} onEnd={() => setDialog('end')} />
      )}
      {dialog === 'grant' ? (
        <GrantOverrideDialog
          person={{ id: person.id, fullName: person.name, photoUrl: person.photoUrl }}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog === 'end' && billing?.complimentary ? (
        <EndOverrideDialog row={billing.complimentary} onClose={() => setDialog(null)} />
      ) : null}
    </ProfileCard>
  );
}

function BillingFacts({
  billing,
  canManage,
  onEnd,
}: {
  billing: UserBilling;
  canManage: boolean;
  onEnd: () => void;
}) {
  const { subscription, complimentary } = billing;
  return (
    <>
      <Facts
        rows={[
          {
            label: 'Plan',
            value: (
              <Badge tone={billing.source === 'default' ? 'neutral' : 'brand'}>
                {billing.plan.name}
              </Badge>
            ),
          },
          { label: 'Why', value: SOURCE_LABELS[billing.source] },
          ...(subscription
            ? [
                {
                  label: 'Subscription',
                  value: (
                    <Link
                      href={subscriptionHref(subscription.id)}
                      className="flex items-center gap-2 text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
                    >
                      {formatUsdPer(subscription.amountCents, subscription.interval)}
                      <StatusPill status={SUBSCRIPTION_STATUS[subscription.status]} />
                    </Link>
                  ),
                },
                { label: 'Renews or ends', value: renewalLabel(subscription) },
              ]
            : []),
          ...(complimentary
            ? [
                { label: 'Complimentary', value: complimentary.plan.name },
                { label: 'Until', value: overrideEnds(complimentary) },
              ]
            : []),
        ]}
      />
      {complimentary ? (
        <div className="flex flex-col gap-2 rounded-lg bg-canvas px-3.5 py-2.5">
          <p className="text-caption break-words text-fg-secondary">
            {complimentary.grantedByName ? `Granted by ${complimentary.grantedByName}: ` : ''}
            {complimentary.reason}
          </p>
          {canManage ? (
            <div>
              <Button variant="secondary" onClick={onEnd} aria-haspopup="dialog" className="h-9">
                End complimentary plan
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-col gap-2 border-t border-line pt-3">
        <h3 className="text-body-sm text-fg-secondary">Recent payments</h3>
        {billing.recentPayments.length === 0 ? (
          <Quiet>No payments yet.</Quiet>
        ) : (
          <TransactionList items={billing.recentPayments} showPerson={false} />
        )}
      </div>
    </>
  );
}
