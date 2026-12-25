'use client';

import { CalendarX2, RotateCcw, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';

import type { InvoiceRow, SubscriptionDetail } from '../../api/contract';
import { useChangeSubscription, useSubscription } from '../../api/queries';
import { isNotFound } from '../../lib/errors';
import {
  ERASED_PERSON,
  formatDateTime,
  formatDay,
  INTERVAL_LABELS,
  invoiceStatus,
  renewalLabel,
  SUBSCRIPTION_STATUS,
  TIMELINE_LABELS,
} from '../../lib/format';
import { formatUsd, formatUsdPer } from '../../lib/money';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  billingHref,
  DetailSkeleton,
  ExternalLink,
  Facts,
  HEADER_BUTTON,
  LoadErrorState,
  NoBillingAccess,
  PersonCell,
  Quiet,
  SettingsCard,
  STATE_BOX,
  StatusPill,
} from '../billing-ui';
import { ReasonDialog } from '../reason-dialog';

const LIST_CRUMB = { label: 'Subscriptions', href: '/billing/subscriptions' };
const BACK = { href: LIST_CRUMB.href, label: LIST_CRUMB.label };
const ENDED = new Set(['canceled', 'incomplete_expired']);

/** Which action fits: cancel at the period end, undo that, or nothing once it has ended. */
export function subscriptionAction(
  sub: Pick<SubscriptionDetail, 'status' | 'cancelAtPeriodEnd' | 'endedAt'>,
): 'cancel' | 'resume' | null {
  if (sub.endedAt || ENDED.has(sub.status)) return null;
  return sub.cancelAtPeriodEnd ? 'resume' : 'cancel';
}

/** Subscriptions › one subscription: facts, timeline and invoices; cancel or resume it. */
export function SubscriptionDetailPage({ id }: { id: string }) {
  const { canView, canManage } = useBillingPermissions();
  const query = useSubscription(id, canView);
  const sub = query.data;
  const [dialog, setDialog] = useState<'cancel' | 'resume' | null>(null);
  const action = sub ? subscriptionAction(sub) : null;
  const title = sub ? `${sub.user?.fullName ?? ERASED_PERSON} · ${sub.plan.name}` : 'Subscription';

  const actionButton =
    sub && canManage && action ? (
      action === 'cancel' ? (
        <Button variant="danger" onClick={() => setDialog('cancel')} aria-haspopup="dialog">
          <CalendarX2 aria-hidden className="size-4" />
          Cancel at period end
        </Button>
      ) : (
        <Button
          variant="secondary"
          className={HEADER_BUTTON}
          onClick={() => setDialog('resume')}
          aria-haspopup="dialog"
        >
          <RotateCcw aria-hidden className="size-4" />
          Resume
        </Button>
      )
    ) : null;

  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[BILLING_CRUMB, LIST_CRUMB, { label: sub?.plan.name ?? 'Subscription' }]}
        back={BACK}
        badge={
          sub ? (
            <StatusPill status={SUBSCRIPTION_STATUS[sub.status]} className="max-md:hidden" />
          ) : undefined
        }
        description={
          sub ? `${formatUsdPer(sub.amountCents, sub.interval)} · ${renewalLabel(sub)}` : undefined
        }
        actions={actionButton}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoBillingAccess />
        ) : query.isPending ? (
          <DetailSkeleton label="Loading the subscription…" />
        ) : query.isError ? (
          isNotFound(query.error) ? (
            <div className={STATE_BOX}>
              <EmptyState
                icon={SearchX}
                title="We couldn’t find this subscription"
                description="The link may be wrong."
                actions={
                  <Link
                    href={billingHref('/subscriptions')}
                    className={buttonVariants({ variant: 'secondary' })}
                  >
                    Back to Subscriptions
                  </Link>
                }
              />
            </div>
          ) : (
            <LoadErrorState
              title="We couldn’t load this subscription"
              error={query.error}
              onRetry={() => void query.refetch()}
              isRetrying={query.isFetching}
            />
          )
        ) : (
          <div className="flex flex-col gap-5">
            {actionButton ? (
              <div className="flex lg:hidden [&>*]:flex-1">{actionButton}</div>
            ) : null}
            <Notice sub={query.data} canManage={canManage} />
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
              <div className="flex min-w-0 flex-col gap-5">
                <FactsCard sub={query.data} />
                <InvoicesCard invoices={query.data.invoices} />
              </div>
              <div className="flex min-w-0 flex-col gap-5">
                <SettingsCard index={1} title="Candidate">
                  <PersonCell user={query.data.user} />
                </SettingsCard>
                <TimelineCard sub={query.data} />
              </div>
            </div>
          </div>
        )}
      </PageContent>
      {sub && dialog ? (
        <SubscriptionDialog sub={sub} action={dialog} onClose={() => setDialog(null)} />
      ) : null}
    </>
  );
}

function Notice({ sub, canManage }: { sub: SubscriptionDetail; canManage: boolean }) {
  if (sub.status === 'past_due' && sub.graceEndsAt) {
    return (
      <Alert tone="warning" title="Their last payment failed">
        Stripe is retrying it. If it’s still unpaid on {formatDay(sub.graceEndsAt)}, they move back
        to Free.
      </Alert>
    );
  }
  if (sub.cancelAtPeriodEnd && !sub.endedAt && sub.currentPeriodEnd) {
    return (
      <Alert tone="info" title={`Ends on ${formatDay(sub.currentPeriodEnd)}`}>
        They keep {sub.plan.name} until then and aren’t charged again.
      </Alert>
    );
  }
  if (!canManage) {
    return (
      <Alert tone="info" title="You can view this subscription">
        Cancelling and resuming need the billing.manage permission.
      </Alert>
    );
  }
  return null;
}

function FactsCard({ sub }: { sub: SubscriptionDetail }) {
  const optional = (label: string, iso: string | null) =>
    iso ? [{ label, value: formatDateTime(iso) }] : [];
  return (
    <SettingsCard index={0} title="Subscription">
      <Facts
        rows={[
          { label: 'Plan', value: sub.plan.name },
          { label: 'Status', value: <StatusPill status={SUBSCRIPTION_STATUS[sub.status]} /> },
          { label: 'Amount', value: formatUsd(sub.amountCents) },
          { label: 'Billing', value: INTERVAL_LABELS[sub.interval] },
          { label: 'Started', value: formatDateTime(sub.startedAt) },
          { label: 'Renews or ends', value: renewalLabel(sub) },
          ...optional('Trial ends', sub.trialEnd),
          ...optional('Past due since', sub.pastDueSince),
          ...optional('Grace period ends', sub.graceEndsAt),
          ...optional('Cancelled', sub.canceledAt),
          {
            label: 'Stripe subscription',
            value: (
              <code className="truncate font-mono text-caption">{sub.stripeSubscriptionId}</code>
            ),
          },
        ]}
      />
    </SettingsCard>
  );
}

function InvoiceLine({ invoice }: { invoice: InvoiceRow }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-body-sm font-medium text-fg">
          {invoice.number ?? 'Invoice'} · {formatUsd(invoice.amountDueCents)}
        </span>
        <span className="text-caption text-fg-secondary">
          Issued {formatDay(invoice.issuedAt)}
          {invoice.paidAt ? ` · paid ${formatDay(invoice.paidAt)}` : ''}
        </span>
      </span>
      <span className="flex items-center gap-3">
        <StatusPill status={invoiceStatus(invoice.status)} />
        {invoice.hostedInvoiceUrl ? (
          <ExternalLink href={invoice.hostedInvoiceUrl}>View</ExternalLink>
        ) : null}
        {invoice.invoicePdfUrl ? (
          <ExternalLink href={invoice.invoicePdfUrl}>PDF</ExternalLink>
        ) : null}
      </span>
    </li>
  );
}

export function InvoicesCard({
  invoices,
  index = 1,
}: {
  invoices: ReadonlyArray<InvoiceRow>;
  index?: number;
}) {
  return (
    <SettingsCard index={index} title="Invoices" subtitle="Stripe keeps the invoice and its PDF.">
      {invoices.length === 0 ? (
        <Quiet>No invoices yet.</Quiet>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {invoices.map((invoice) => (
            <InvoiceLine key={invoice.id} invoice={invoice} />
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

function TimelineCard({ sub }: { sub: SubscriptionDetail }) {
  const entries = [...sub.timeline].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <SettingsCard index={2} title="Timeline">
      {entries.length === 0 ? (
        <Quiet>Nothing has happened yet.</Quiet>
      ) : (
        <ol className="flex flex-col gap-4 border-l border-line pl-4">
          {entries.map((entry) => (
            <li key={entry.id} className="relative flex flex-col gap-0.5">
              <span
                aria-hidden
                className="absolute top-1.5 -left-[21px] size-2.5 rounded-full border-2 border-surface bg-icon-brand"
              />
              <span className="text-body-sm font-medium text-fg">
                {TIMELINE_LABELS[entry.kind]}
              </span>
              <span className="text-caption text-fg-secondary">
                {formatDateTime(entry.createdAt)}
                {entry.administratorName ? ` · by ${entry.administratorName}` : ''}
              </span>
              {entry.note ? (
                <span className="text-caption break-words text-fg-secondary">{entry.note}</span>
              ) : null}
            </li>
          ))}
        </ol>
      )}
    </SettingsCard>
  );
}

function SubscriptionDialog({
  sub,
  action,
  onClose,
}: {
  sub: SubscriptionDetail;
  action: 'cancel' | 'resume';
  onClose: () => void;
}) {
  const change = useChangeSubscription();
  const name = sub.user?.fullName ?? ERASED_PERSON;
  const end = sub.currentPeriodEnd ? formatDay(sub.currentPeriodEnd) : 'the end of the period';
  const isCancel = action === 'cancel';
  return (
    <ReasonDialog
      icon={isCancel ? CalendarX2 : RotateCcw}
      tone={isCancel ? 'danger' : 'brand'}
      isDestructive={isCancel}
      title={isCancel ? `Cancel ${name}’s subscription?` : `Resume ${name}’s subscription?`}
      description={
        isCancel
          ? `It stops at the end of the current period, on ${end}. Nothing is refunded.`
          : `It renews on ${end} as before.`
      }
      effects={
        isCancel
          ? [
              `They keep ${sub.plan.name} until ${end}`,
              'They aren’t charged again, then they move to Free',
              'They can resume it themselves before then',
            ]
          : [
              `They stay on ${sub.plan.name}`,
              `They’re charged ${formatUsdPer(sub.amountCents, sub.interval)} again on ${end}`,
            ]
      }
      confirmLabel={isCancel ? 'Cancel at period end' : 'Resume subscription'}
      pendingLabel={isCancel ? 'Cancelling…' : 'Resuming…'}
      isPending={change.isPending}
      run={(reason, callbacks) =>
        change.mutate(
          { action, id: sub.id, reason },
          {
            onSuccess: () => {
              notify.success({
                id: 'billing-subscription-change',
                title: isCancel ? `Ends on ${end}` : 'Subscription resumed',
                description: 'Recorded in the audit log.',
              });
              callbacks.onSuccess();
            },
            onError: callbacks.onError,
          },
        )
      }
      onClose={onClose}
    />
  );
}
