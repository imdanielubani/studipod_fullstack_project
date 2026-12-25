'use client';

import { DollarSign } from 'lucide-react';
import { useState } from 'react';

import { PageContent, PageHeader } from '@/components/layout/page-header';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  SwitchField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';

import {
  BILLING_LIMITS as LIMITS,
  type BillingSettingsPatch,
  type BillingSettingsView,
} from '../../api/contract';
import { useBillingSettings, useSaveBillingSettings } from '../../api/queries';
import { billingProblem } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import { useBillingPermissions } from '../../lib/permissions';
import {
  BILLING_CRUMB,
  DetailSkeleton,
  LoadErrorState,
  NoBillingAccess,
  SettingsCard,
} from '../billing-ui';
import { StripeStatusCard } from '../stripe-status-card';

type Settings = BillingSettingsView['settings'];
export type SettingsForm = {
  trialDays: string;
  gracePeriodDays: string;
  statementDescriptor: string;
  showYearly: boolean;
  supportEmail: string;
  reason: string;
};
type FormErrors = Partial<Record<keyof SettingsForm, string>>;

const INT_PATTERN = /^\d+$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const toForm = (s: Settings): SettingsForm => ({
  trialDays: String(s.trialDays),
  gracePeriodDays: String(s.gracePeriodDays),
  statementDescriptor: s.statementDescriptor,
  showYearly: s.showYearly,
  supportEmail: s.supportEmail,
  reason: '',
});

function wholeIn(text: string, max: number): number | null {
  const trimmed = text.trim();
  if (!INT_PATTERN.test(trimmed)) return null;
  const value = Number(trimmed);
  return value <= max ? value : null;
}

export function validateSettings(form: SettingsForm): FormErrors {
  const errors: FormErrors = {};
  if (wholeIn(form.trialDays, LIMITS.trialDaysMax) === null) {
    errors.trialDays = `Enter a whole number of days from 0 to ${LIMITS.trialDaysMax}.`;
  }
  if (wholeIn(form.gracePeriodDays, LIMITS.graceDaysMax) === null) {
    errors.gracePeriodDays = `Enter a whole number of days from 0 to ${LIMITS.graceDaysMax}.`;
  }
  const descriptor = form.statementDescriptor.trim();
  if (
    descriptor.length < LIMITS.descriptorMin ||
    descriptor.length > LIMITS.descriptorMax ||
    !LIMITS.descriptorPattern.test(descriptor)
  ) {
    errors.statementDescriptor = `Use ${LIMITS.descriptorMin} to ${LIMITS.descriptorMax} letters, numbers, spaces, full stops, commas or hyphens.`;
  }
  const email = form.supportEmail.trim();
  if (email && !EMAIL_PATTERN.test(email))
    errors.supportEmail = 'Enter an email address, or leave it empty.';
  return errors;
}

/** Only what changed is sent (the reason too, when given). */
export function settingsPatch(saved: Settings, form: SettingsForm): BillingSettingsPatch {
  const patch: BillingSettingsPatch = {};
  const trialDays = Number(form.trialDays.trim());
  const gracePeriodDays = Number(form.gracePeriodDays.trim());
  if (trialDays !== saved.trialDays) patch.trialDays = trialDays;
  if (gracePeriodDays !== saved.gracePeriodDays) patch.gracePeriodDays = gracePeriodDays;
  if (form.statementDescriptor.trim() !== saved.statementDescriptor) {
    patch.statementDescriptor = form.statementDescriptor.trim();
  }
  if (form.showYearly !== saved.showYearly) patch.showYearly = form.showYearly;
  if (form.supportEmail.trim() !== saved.supportEmail)
    patch.supportEmail = form.supportEmail.trim();
  return patch;
}

/** Business › Billing › Billing settings: currency, trials, grace period and Stripe. */
export function BillingSettingsPage() {
  const { canView, canManage } = useBillingPermissions();
  const query = useBillingSettings(canView);

  return (
    <>
      <PageHeader
        title="Billing settings"
        description="How billing works for every candidate, and how Stripe is connected."
        breadcrumb={[BILLING_CRUMB, { label: 'Billing settings' }]}
      />
      <PageContent className="pt-4 md:pt-0">
        {!canView ? (
          <NoBillingAccess />
        ) : query.isPending ? (
          <DetailSkeleton label="Loading billing settings…" />
        ) : query.isError ? (
          <LoadErrorState
            title="We couldn’t load billing settings"
            error={query.error}
            onRetry={() => void query.refetch()}
            isRetrying={query.isFetching}
          />
        ) : (
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_420px]">
            <div className="flex min-w-0 flex-col gap-5">
              <CurrencyCard />
              <SettingsFormCard
                key={query.data.settings.updatedAt}
                settings={query.data.settings}
                canManage={canManage}
              />
            </div>
            <StripeStatusCard stripe={query.data.stripe} index={2} showWebhookSetup />
          </div>
        )}
      </PageContent>
    </>
  );
}

function CurrencyCard() {
  return (
    <SettingsCard index={0} title="Currency">
      <div className="flex items-start gap-3 rounded-lg bg-canvas p-4">
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-icon-brand"
        >
          <DollarSign className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <p className="text-body-md font-semibold text-fg">US dollars (USD), fixed</p>
          <p className="text-body-sm text-fg-secondary">
            Everyone pays in US dollars, whatever their country. Prices on every plan are in US
            dollars, and this can’t be changed.
          </p>
        </div>
      </div>
    </SettingsCard>
  );
}

function SettingsFormCard({ settings, canManage }: { settings: Settings; canManage: boolean }) {
  const save = useSaveBillingSettings();
  const [form, setForm] = useState<SettingsForm>(() => toForm(settings));
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const errors = hasTried ? validateSettings(form) : {};
  const update = (change: Partial<SettingsForm>) =>
    setForm((current) => ({ ...current, ...change }));
  const isReadOnly = !canManage || save.isPending;
  const patch = settingsPatch(settings, form);
  const hasChanges = Object.keys(patch).length > 0;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (Object.keys(validateSettings(form)).length > 0 || !hasChanges) return;
    const reason = form.reason.trim();
    save.mutate(reason ? { ...patch, reason } : patch, {
      onSuccess: () =>
        notify.success({
          id: 'billing-settings-saved',
          title: 'Billing settings saved',
          description: 'New checkouts use them straight away.',
        }),
      onError: (error) => {
        const message = billingProblem(error);
        if (message) return setProblem(message);
        notifyRequestFailure(error);
      },
    });
  };

  return (
    <SettingsCard
      index={1}
      title="Billing"
      subtitle={`Last changed ${formatDateTime(settings.updatedAt)}.`}
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {!canManage ? (
          <Alert tone="info" title="You can view these settings">
            Changing them needs the billing.manage permission.
          </Alert>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Free trial (days)"
            value={form.trialDays}
            onChange={(event) => update({ trialDays: event.target.value })}
            inputMode="numeric"
            helper="0 means no trial. Applies to new subscriptions."
            error={errors.trialDays}
            disabled={isReadOnly}
          />
          <TextField
            label="Grace period (days)"
            value={form.gracePeriodDays}
            onChange={(event) => update({ gracePeriodDays: event.target.value })}
            inputMode="numeric"
            helper="How long someone keeps their plan after a failed payment."
            error={errors.gracePeriodDays}
            disabled={isReadOnly}
          />
        </div>
        <TextField
          label="Statement descriptor"
          value={form.statementDescriptor}
          onChange={(event) => update({ statementDescriptor: event.target.value })}
          maxLength={LIMITS.descriptorMax}
          helper="What candidates see on their bank statement, for example STUDIPOD."
          error={errors.statementDescriptor}
          disabled={isReadOnly}
        />
        <TextField
          label="Billing support email (optional)"
          type="email"
          value={form.supportEmail}
          onChange={(event) => update({ supportEmail: event.target.value })}
          helper="Shown to candidates on Plan & billing for payment questions."
          error={errors.supportEmail}
          disabled={isReadOnly}
        />
        <SwitchField
          label="Offer yearly billing"
          description="Candidates can choose to pay yearly on plans that have a yearly price."
          checked={form.showYearly}
          onChange={(showYearly) => update({ showYearly })}
          disabled={isReadOnly}
        />
        {canManage ? (
          <>
            <TextAreaField
              label="Reason (optional)"
              value={form.reason}
              maxLength={LIMITS.reasonMax}
              onChange={(event) => update({ reason: event.target.value })}
              helper="Kept in the audit log with your name."
              rows={2}
              disabled={save.isPending}
            />
            {problem ? <Alert tone="warning" title={problem} /> : null}
            <div className="flex justify-end [&>*]:max-sm:w-full">
              <Button
                type="submit"
                isLoading={save.isPending}
                loadingLabel="Saving…"
                disabled={!hasChanges}
              >
                Save settings
              </Button>
            </div>
          </>
        ) : null}
      </form>
    </SettingsCard>
  );
}
