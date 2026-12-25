'use client';

import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { EmptyState } from '@/components/shared/empty-state';
import { Alert } from '@/components/ui/alert';
import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { isApiError } from '@/services/http/api-error';

import {
  BILLING_ERROR_CODES as CODES,
  BILLING_LIMITS as LIMITS,
  type AdminPlan,
} from '../../api/contract';
import { usePlan, useSavePlan } from '../../api/queries';
import { billingProblem, isNotFound } from '../../lib/errors';
import {
  changesPrice,
  EMPTY_PLAN_FORM,
  planToForm,
  toNewPlanInput,
  toPlanInput,
  validatePlanForm,
  type PlanForm,
  type PlanFormErrors,
} from '../../lib/plan-form';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  billingHref,
  DetailSkeleton,
  LoadErrorState,
  NoBillingAccess,
  planHref,
  SettingsCard,
  STATE_BOX,
  StatusPill,
} from '../billing-ui';
import { PlanCardPreview } from './plan-card-preview';
import {
  DetailsSection,
  FeaturesSection,
  LimitsSection,
  PricesSection,
} from './plan-editor-sections';
import { PlanStripeCard, PriceHistoryCard } from './plan-side-cards';
import { planStatus } from './plans-page';

const PLANS_CRUMB = { label: 'Plans & pricing', href: '/billing/plans' };
const BACK = { href: PLANS_CRUMB.href, label: PLANS_CRUMB.label };

/** Plans & pricing › a plan (or a new one): every field, a live preview and the price history. */
export function PlanEditorPage({ id }: { id?: string }) {
  const { canView, canManagePlans } = useBillingPermissions();
  const query = usePlan(id ?? '', canView && id !== undefined);

  if (!canView)
    return (
      <Shell title="Plan">
        <NoBillingAccess />
      </Shell>
    );
  if (id === undefined) {
    return canManagePlans ? (
      <PlanEditor plan={null} isReadOnly={false} />
    ) : (
      <Shell title="New plan">
        <Alert tone="info" title="You can’t create plans">
          Creating plans needs the plans.manage permission. Ask a Super Admin if you need it.
        </Alert>
      </Shell>
    );
  }
  if (query.isPending) {
    return (
      <Shell title="Plan">
        <DetailSkeleton label="Loading the plan…" />
      </Shell>
    );
  }
  if (query.isError) {
    return (
      <Shell title="Plan">
        {isNotFound(query.error) ? (
          <div className={STATE_BOX}>
            <EmptyState
              icon={SearchX}
              title="We couldn’t find this plan"
              description="It may have been removed, or the link is wrong."
              actions={
                <Link
                  href={billingHref('/plans')}
                  className={buttonVariants({ variant: 'secondary' })}
                >
                  Back to Plans & pricing
                </Link>
              }
            />
          </div>
        ) : (
          <LoadErrorState
            title="We couldn’t load this plan"
            error={query.error}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        )}
      </Shell>
    );
  }
  return <PlanEditor key={query.data.updatedAt} plan={query.data} isReadOnly={!canManagePlans} />;
}

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <PageHeader
        title={title}
        breadcrumb={[BILLING_CRUMB, PLANS_CRUMB, { label: title }]}
        back={BACK}
      />
      <PageContent className="pt-4 md:pt-0">{children}</PageContent>
    </>
  );
}

function PlanEditor({ plan, isReadOnly }: { plan: AdminPlan | null; isReadOnly: boolean }) {
  const router = useRouter();
  const save = useSavePlan();
  const isNew = plan === null;
  const isDefault = plan?.isDefault ?? false;
  const [form, setForm] = useState<PlanForm>(() => (plan ? planToForm(plan) : EMPTY_PLAN_FORM));
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const errors: PlanFormErrors = hasTried ? validatePlanForm(form, { isNew, isDefault }) : {};
  const update = (change: Partial<PlanForm>) => setForm((current) => ({ ...current, ...change }));
  const title = isNew ? 'New plan' : plan.name;
  const sectionProps = { form, errors, update, isReadOnly, isDefault };

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    const found = validatePlanForm(form, { isNew, isDefault });
    if (Object.keys(found).length > 0) {
      setProblem('Check the highlighted fields, then save again.');
      return;
    }
    const priceChanged = plan ? changesPrice(plan, form) : false;
    const onError = (error: unknown) => {
      if (isApiError(error) && error.code === CODES.keyTaken) {
        return setProblem('Another plan already uses this key. Choose a different one.');
      }
      const message = billingProblem(error);
      if (message) return setProblem(message);
      notifyRequestFailure(error);
    };
    if (isNew) {
      save.mutate(
        { kind: 'create', input: toNewPlanInput(form) },
        {
          onSuccess: (created) => {
            notify.success({
              id: 'billing-plan-saved',
              title: `${created.name} is created`,
              description: created.isVisible
                ? 'Candidates see it on Compare plans now.'
                : 'It stays hidden until you publish it.',
            });
            router.replace(planHref(created.id));
          },
          onError,
        },
      );
      return;
    }
    save.mutate(
      { kind: 'update', id: plan.id, input: toPlanInput(form, { isDefault }) },
      {
        onSuccess: (saved) =>
          notify.success({
            id: 'billing-plan-saved',
            title: `${saved.name} is saved`,
            description: priceChanged
              ? 'New checkouts use the new price. People already paying keep theirs.'
              : 'Candidates see the changes straight away.',
          }),
        onError,
      },
    );
  };

  const saveButton = isReadOnly ? null : (
    <Button onClick={submit} isLoading={save.isPending} loadingLabel="Saving…">
      {isNew ? 'Create plan' : 'Save changes'}
    </Button>
  );

  return (
    <>
      <PageHeader
        title={title}
        description={
          isDefault
            ? 'The plan everyone starts on. Its weekly partner requests are also the Matching request limit.'
            : 'Changes show to candidates as soon as you save.'
        }
        breadcrumb={[BILLING_CRUMB, PLANS_CRUMB, { label: title }]}
        back={BACK}
        badge={
          plan ? <StatusPill status={planStatus(plan)} className="max-md:hidden" /> : undefined
        }
        actions={saveButton}
        actionsFromDesktop
      />
      <PageContent className="pt-4 md:pt-0">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
          className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]"
        >
          <div className="flex min-w-0 flex-col gap-5">
            {isReadOnly ? (
              <Alert tone="info" title="You can view this plan">
                Editing plans needs the plans.manage permission.
              </Alert>
            ) : null}
            {problem ? <Alert tone="warning" title={problem} /> : null}
            <DetailsSection {...sectionProps} isNew={isNew} index={0} />
            <PricesSection {...sectionProps} index={1} />
            <FeaturesSection {...sectionProps} index={2} />
            <LimitsSection {...sectionProps} index={3} />
            {isReadOnly ? null : (
              <SettingsCard index={4} title="Save">
                <TextAreaField
                  label="Reason (optional)"
                  value={form.reason}
                  maxLength={LIMITS.reasonMax}
                  onChange={(event) => update({ reason: event.target.value })}
                  helper="Kept in the audit log with your name."
                  rows={2}
                />
                <div className="flex justify-end [&>*]:max-sm:w-full">
                  <Button type="submit" isLoading={save.isPending} loadingLabel="Saving…">
                    {isNew ? 'Create plan' : 'Save changes'}
                  </Button>
                </div>
              </SettingsCard>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-5 xl:sticky xl:top-6">
            <SettingsCard
              index={1}
              title="Preview"
              subtitle="The plan card candidates see on Compare plans."
            >
              <PlanCardPreview form={form} isDefault={isDefault} />
            </SettingsCard>
            {plan ? <PlanStripeCard plan={plan} index={2} /> : null}
            {plan ? <PriceHistoryCard plan={plan} index={3} /> : null}
          </div>
        </form>
      </PageContent>
    </>
  );
}
