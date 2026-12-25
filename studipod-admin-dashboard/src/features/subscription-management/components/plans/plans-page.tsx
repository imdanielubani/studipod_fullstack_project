'use client';

import { ArrowDown, ArrowUp, Eye, EyeOff, PencilLine, Plus, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { ContentCard } from '@/components/shared/content-state';
import { Alert } from '@/components/ui/alert';
import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  RowMenu,
  type RowAction,
} from '@/features/examination-management/components/shared/controls';
import {
  DataList,
  ListSkeleton,
  TwoLine,
  type Column,
} from '@/features/examination-management/components/shared/data-list';
import { ListError, ListState } from '@/features/user-management/components/list/list-states';
import { cn } from '@/lib/utils';

import type { AdminPlan } from '../../api/contract';
import { usePlans, useReorderPlans, useSavePlan } from '../../api/queries';
import { billingProblem } from '../../lib/errors';
import { formatCount, plural } from '../../lib/format';
import { formatUsd } from '../../lib/money';
import { moveItem } from '../../lib/plan-form';
import { useBillingPermissions } from '../../lib/permissions';
import { BILLING_CRUMB, billingHref, NoBillingAccess, planHref, StatusPill } from '../billing-ui';

export function planStatus(plan: Pick<AdminPlan, 'isDefault' | 'isVisible' | 'comingSoonLabel'>) {
  if (!plan.isVisible) return { label: 'Hidden', tone: 'neutral' as const };
  if (plan.comingSoonLabel) return { label: 'Coming soon', tone: 'info' as const };
  return { label: 'Visible', tone: 'success' as const };
}

const price = (cents: number | undefined) => (cents === undefined ? 'No price' : formatUsd(cents));

const COLUMNS: ReadonlyArray<Column<AdminPlan>> = [
  {
    key: 'plan',
    header: 'Plan',
    width: 300,
    cell: (plan) => (
      <span className="flex min-w-0 items-center gap-3">
        <span className="grid size-7 shrink-0 place-items-center rounded-md bg-subtle text-caption font-semibold text-fg-secondary tabular-nums">
          {plan.position + 1}
        </span>
        <TwoLine
          primary={
            <Link
              href={planHref(plan.id)}
              className="underline-offset-2 hover:text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {plan.name}
            </Link>
          }
          secondary={[plan.isDefault ? 'Default plan' : null, plan.badge, `Key ${plan.key}`]
            .filter(Boolean)
            .join(' · ')}
        />
      </span>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    width: 130,
    cell: (plan) => <StatusPill status={planStatus(plan)} />,
  },
  {
    key: 'month',
    header: 'Monthly',
    width: 120,
    className: 'tabular-nums',
    cell: (plan) => (plan.isDefault ? 'Free' : price(plan.prices.month?.amountCents)),
  },
  {
    key: 'year',
    header: 'Yearly',
    width: 120,
    className: 'tabular-nums',
    cell: (plan) => (plan.isDefault ? 'Free' : price(plan.prices.year?.amountCents)),
  },
  {
    key: 'subscribers',
    header: 'Subscribers',
    width: 140,
    className: 'tabular-nums',
    cell: (plan) =>
      plan.complimentaryUsers > 0
        ? `${formatCount(plan.activeSubscribers)} + ${formatCount(plan.complimentaryUsers)} free`
        : formatCount(plan.activeSubscribers),
  },
  {
    key: 'waitlist',
    header: 'Waitlist',
    className: 'tabular-nums',
    cell: (plan) => (plan.comingSoonLabel ? formatCount(plan.waitlistCount) : 'Not open'),
  },
];

/** Business › Billing › Plans & pricing: every plan in the order candidates see them. */
export function PlansPage() {
  const { canView, canManagePlans } = useBillingPermissions();
  const plans = usePlans(canView);
  const items = plans.data?.items ?? [];
  const visible = items.filter((plan) => plan.isVisible).length;

  const newButton = canManagePlans ? (
    <Link href={billingHref('/plans/new')} className={buttonVariants({ variant: 'primary' })}>
      <Plus aria-hidden className="size-4" />
      New plan
    </Link>
  ) : null;

  return (
    <>
      <PageHeader
        title="Plans & pricing"
        description="What candidates see on Compare plans and the Pricing page, in this order. Prices are in US dollars."
        breadcrumb={[BILLING_CRUMB, { label: 'Plans & pricing' }]}
        stats={
          plans.data
            ? [
                { label: 'Plans', value: formatCount(items.length) },
                { label: 'Visible', value: formatCount(visible) },
              ]
            : undefined
        }
        showStatsOnPhone={false}
        actions={newButton}
        actionsFromDesktop
      />
      <PageContent className="flex flex-col gap-4 pt-4 md:pt-0">
        {!canView ? (
          <NoBillingAccess />
        ) : (
          <>
            {newButton ? (
              <div className="flex lg:hidden [&>*]:w-full sm:[&>*]:w-auto">{newButton}</div>
            ) : null}
            {!canManagePlans && plans.data ? (
              <Alert tone="info" title="You can view plans">
                Creating, editing, ordering, publishing and hiding plans need the plans.manage
                permission.
              </Alert>
            ) : null}
            <ContentCard className="overflow-hidden shadow-elevation-sm">
              <PlansList query={plans} canManage={canManagePlans} />
            </ContentCard>
          </>
        )}
      </PageContent>
    </>
  );
}

function PlansList({
  query,
  canManage,
}: {
  query: ReturnType<typeof usePlans>;
  canManage: boolean;
}) {
  const router = useRouter();
  const reorder = useReorderPlans();
  const save = useSavePlan();
  const isBusy = reorder.isPending || save.isPending;

  if (query.isPending) return <ListSkeleton columns={COLUMNS} label="Loading plans…" rows={3} />;
  if (query.isError) {
    return (
      <ListError
        title="We couldn’t load the plans"
        error={query.error}
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  }
  const items = query.data.items;
  if (items.length === 0) {
    return (
      <ListState
        icon={Sparkles}
        tone="brand"
        title="No plans yet"
        description="The Free plan is created when the server starts. Reload in a moment."
      />
    );
  }

  const onFailure = (error: unknown) => {
    const problem = billingProblem(error);
    if (!problem) return notifyRequestFailure(error);
    notify.warning({ id: 'billing-plans', title: 'That didn’t work', description: problem });
  };

  const move = (index: number, step: -1 | 1) => {
    const ids = moveItem(items, index, step).map((plan) => plan.id);
    reorder.mutate(ids, {
      onSuccess: () => notify.success({ id: 'billing-plans-order', title: 'Plan order saved' }),
      onError: onFailure,
    });
  };

  const setVisible = (plan: AdminPlan, isVisible: boolean) =>
    save.mutate(
      { kind: 'update', id: plan.id, input: { isVisible } },
      {
        onSuccess: () =>
          notify.success({
            id: 'billing-plan-visibility',
            title: isVisible ? `${plan.name} is visible` : `${plan.name} is hidden`,
            description: isVisible
              ? 'Candidates see it on Compare plans and the Pricing page.'
              : 'Candidates no longer see it. People already on it keep it.',
          }),
        onError: onFailure,
      },
    );

  const actions = (plan: AdminPlan, index: number): RowAction[] => {
    const open: RowAction = {
      key: 'open',
      label: canManage ? 'Edit plan' : 'View plan',
      icon: canManage ? PencilLine : Eye,
      onSelect: () => router.push(planHref(plan.id)),
    };
    if (!canManage || isBusy) return [open];
    return [
      open,
      ...(index > 0
        ? [{ key: 'up', label: 'Move up', icon: ArrowUp, onSelect: () => move(index, -1) }]
        : []),
      ...(index < items.length - 1
        ? [{ key: 'down', label: 'Move down', icon: ArrowDown, onSelect: () => move(index, 1) }]
        : []),
      plan.isVisible
        ? {
            key: 'hide',
            label: 'Hide from candidates',
            icon: EyeOff,
            onSelect: () => setVisible(plan, false),
          }
        : { key: 'publish', label: 'Publish', icon: Eye, onSelect: () => setVisible(plan, true) },
    ];
  };

  return (
    <div aria-busy={isBusy || undefined} className={cn(isBusy && 'pointer-events-none')}>
      <DataList
        label="Plans"
        columns={COLUMNS}
        rows={items}
        rowKey={(plan) => plan.id}
        onRowClick={(plan) => router.push(planHref(plan.id))}
        menu={(plan) => (
          <RowMenu itemName={plan.name} actions={actions(plan, items.indexOf(plan))} />
        )}
      />
      <p className="px-5 py-3 text-caption text-fg-secondary">
        {plural(items.length, 'plan')}. Use each plan’s menu to move it up or down, publish or hide
        it.
      </p>
    </div>
  );
}
