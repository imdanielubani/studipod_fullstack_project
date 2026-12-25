'use client';

import { Gift, TimerOff } from 'lucide-react';
import { useId, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { useDebouncedValue } from '@/features/email-settings/lib/hooks';
import {
  SearchField,
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { useUserList } from '@/features/user-management/api/queries';
import { NO_FILTERS } from '@/features/user-management/api/contract';
import { cn } from '@/lib/utils';

import { BILLING_LIMITS as LIMITS, type OverrideRow } from '../../api/contract';
import { useEndOverride, useGrantOverride, usePlans } from '../../api/queries';
import { billingProblem } from '../../lib/errors';
import { ERASED_PERSON, formatDay, overrideEnds } from '../../lib/format';
import { ReasonDialog } from '../reason-dialog';

const SEARCH_DELAY_MS = 300;
const RESULTS_SHOWN = 5;
const INT_PATTERN = /^\d+$/;

export type GrantPerson = {
  id: string;
  fullName: string;
  photoUrl: string | null;
  detail?: string;
};

/** Why the number of days can't be used, or null. */
export function daysProblem(text: string): string | null {
  const trimmed = text.trim();
  const days = INT_PATTERN.test(trimmed) ? Number(trimmed) : NaN;
  if (Number.isNaN(days) || days < LIMITS.overrideDaysMin || days > LIMITS.overrideDaysMax) {
    return `Enter a number of days from ${LIMITS.overrideDaysMin} to ${LIMITS.overrideDaysMax.toLocaleString('en-GB')}.`;
  }
  return null;
}

/** Search a candidate with the Users list (needs users.view) and choose one. */
function PersonPicker({
  chosen,
  onChoose,
  error,
}: {
  chosen: GrantPerson | null;
  onChoose: (person: GrantPerson) => void;
  error: string | null;
}) {
  const labelId = useId();
  const [input, setInput] = useState('');
  const search = useDebouncedValue(input, SEARCH_DELAY_MS).trim();
  const users = useUserList({ tab: 'all', search, filters: NO_FILTERS, page: 1 });
  const results = (users.data?.items ?? []).slice(0, RESULTS_SHOWN);

  return (
    <div className="flex flex-col gap-2">
      <p id={labelId} className="text-body-md font-medium text-fg">
        Candidate
      </p>
      <SearchField
        value={input}
        onChange={setInput}
        placeholder="Search by name or email"
        label="Search candidates"
      />
      {users.isError ? (
        <p className="text-caption text-danger-fg">
          We couldn’t search candidates. Searching needs the users.view permission.
        </p>
      ) : users.isPending ? (
        <p className="text-caption text-fg-secondary">Searching…</p>
      ) : results.length === 0 ? (
        <p className="text-caption text-fg-secondary">Nobody matches that search.</p>
      ) : (
        <div role="radiogroup" aria-labelledby={labelId} className="flex flex-col gap-1.5">
          {results.map((user) => {
            const isChosen = chosen?.id === user.id;
            return (
              <button
                key={user.id}
                type="button"
                role="radio"
                aria-checked={isChosen}
                onClick={() =>
                  onChoose({
                    id: user.id,
                    fullName: user.name,
                    photoUrl: user.photoUrl,
                    detail: user.maskedEmail,
                  })
                }
                className={cn(
                  'flex items-center gap-3 rounded-lg border px-3 py-2 text-left transition-[border-color,background-color] duration-150 ease-out',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  isChosen ? 'border-focus bg-brand-soft' : 'border-line hover:bg-canvas',
                )}
              >
                <Avatar initials={user.initials} photoUrl={user.photoUrl} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-body-sm font-medium text-fg">{user.name}</span>
                  <span className="truncate text-caption text-fg-secondary">
                    {user.maskedEmail}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      {error ? <p className="text-caption text-danger-fg">{error}</p> : null}
    </div>
  );
}

/**
 * Grant a complimentary plan: a candidate (fixed when opened from their profile), a paid plan,
 * how long, and a reason. It replaces any complimentary plan they already have.
 */
export function GrantOverrideDialog({
  person: fixedPerson,
  onClose,
}: {
  person?: GrantPerson;
  onClose: () => void;
}) {
  const durationId = useId();
  const grant = useGrantOverride();
  const plans = usePlans();
  const planOptions = (plans.data?.items ?? [])
    .filter((plan) => !plan.isDefault)
    .map((plan) => ({ value: plan.id, label: plan.name }));
  const [person, setPerson] = useState<GrantPerson | null>(fixedPerson ?? null);
  const [planId, setPlanId] = useState('');
  const [isUntilEnded, setIsUntilEnded] = useState(false);
  const [days, setDays] = useState('30');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosenPlan = planId || planOptions[0]?.value || '';

  const errors = {
    person: hasTried && !person ? 'Choose a candidate.' : null,
    plan: hasTried && !chosenPlan ? 'Choose a plan.' : null,
    days: hasTried && !isUntilEnded ? daysProblem(days) : null,
    reason:
      hasTried && reason.trim().length < LIMITS.reasonMin
        ? `Enter a reason of at least ${LIMITS.reasonMin} characters.`
        : null,
  };

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!person || !chosenPlan || reason.trim().length < LIMITS.reasonMin) return;
    if (!isUntilEnded && daysProblem(days)) return;
    const planName = planOptions.find((o) => o.value === chosenPlan)?.label ?? 'the plan';
    grant.mutate(
      {
        userId: person.id,
        planId: chosenPlan,
        days: isUntilEnded ? null : Number(days.trim()),
        reason: reason.trim(),
      },
      {
        onSuccess: (row) => {
          notify.success({
            id: 'billing-override-granted',
            title: `${person.fullName} is on ${planName} now`,
            description: row.expiresAt
              ? `Until ${formatDay(row.expiresAt)}. Recorded in the audit log.`
              : 'Until someone ends it. Recorded in the audit log.',
          });
          onClose();
        },
        onError: (error) => {
          const message = billingProblem(error);
          if (message) return setProblem(message);
          notifyRequestFailure(error);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={grant.isPending ? undefined : onClose}
      icon={Gift}
      tone="brand"
      size="wide"
      title={
        fixedPerson
          ? `Grant ${fixedPerson.fullName} a complimentary plan?`
          : 'Grant a complimentary plan'
      }
      description="They get the plan’s limits without paying. Nobody is charged and nothing changes in Stripe."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={grant.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={grant.isPending} loadingLabel="Granting…">
            Grant plan
          </Button>
        </>
      }
    >
      {fixedPerson ? null : (
        <PersonPicker chosen={person} onChoose={setPerson} error={errors.person} />
      )}
      <SelectField
        label="Plan"
        value={chosenPlan}
        onChange={setPlanId}
        options={planOptions}
        placeholder={plans.isPending ? 'Loading plans…' : 'No paid plans yet'}
        error={errors.plan}
        disabled={grant.isPending || planOptions.length === 0}
      />
      <div className="flex flex-col gap-2">
        <p id={durationId} className="text-body-md font-medium text-fg">
          How long
        </p>
        <div role="radiogroup" aria-labelledby={durationId} className="grid gap-2 sm:grid-cols-2">
          {[
            { value: false, label: 'A number of days' },
            { value: true, label: 'Until someone ends it' },
          ].map((choice) => (
            <button
              key={choice.label}
              type="button"
              role="radio"
              aria-checked={isUntilEnded === choice.value}
              onClick={() => setIsUntilEnded(choice.value)}
              className={cn(
                'rounded-lg border px-3.5 py-2.5 text-left text-body-sm font-medium text-fg transition-[border-color,background-color] duration-150 ease-out',
                'focus-visible:shadow-focus focus-visible:outline-none',
                isUntilEnded === choice.value
                  ? 'border-focus bg-brand-soft'
                  : 'border-line hover:bg-canvas',
              )}
            >
              {choice.label}
            </button>
          ))}
        </div>
        {isUntilEnded ? null : (
          <TextField
            label="Days"
            value={days}
            onChange={(event) => setDays(event.target.value)}
            inputMode="numeric"
            helper={`From ${LIMITS.overrideDaysMin} to ${LIMITS.overrideDaysMax.toLocaleString('en-GB')} days, starting now.`}
            error={errors.days}
            disabled={grant.isPending}
          />
        )}
      </div>
      <EffectList
        title="What will happen"
        items={[
          'They get the plan’s limits straight away',
          'Any complimentary plan they already have ends first',
          'A paid subscription they have isn’t touched',
        ]}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={LIMITS.reasonMax}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={errors.reason}
        disabled={grant.isPending}
        className="[&_textarea]:h-20"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

/** End a complimentary plan now, with a reason. */
export function EndOverrideDialog({ row, onClose }: { row: OverrideRow; onClose: () => void }) {
  const end = useEndOverride();
  const name = row.user?.fullName ?? ERASED_PERSON;
  return (
    <ReasonDialog
      icon={TimerOff}
      tone="danger"
      isDestructive
      title={`End ${name}’s complimentary ${row.plan.name}?`}
      description={`It was set to run ${row.expiresAt ? `until ${overrideEnds(row)}` : 'until someone ends it'}.`}
      effects={[
        `They lose ${row.plan.name} straight away`,
        'They go back to Free, unless they pay for a plan',
      ]}
      confirmLabel="End complimentary plan"
      pendingLabel="Ending…"
      isPending={end.isPending}
      run={(reason, callbacks) =>
        end.mutate(
          { id: row.id, reason },
          {
            onSuccess: () => {
              notify.success({
                id: 'billing-override-ended',
                title: `${name}’s complimentary plan has ended`,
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
