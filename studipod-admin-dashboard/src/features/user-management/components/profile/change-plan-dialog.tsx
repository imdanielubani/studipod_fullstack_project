'use client';

import { Check, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import { PLANS, USERS_ERROR_CODES as CODES, USERS_LIMITS, type Plan } from '../../api/contract';
import { useChangePlan } from '../../api/queries';
import { PLAN_LABELS } from '../../lib/format';

/** What each plan means while billing doesn't exist. */
export const PLAN_SUMMARIES: Record<Plan, string> = {
  free: 'Find partners, book sessions and join study groups.',
  plus: 'Everything in Free, and they can create study groups.',
};

const EFFECTS: Record<Plan, ReadonlyArray<string>> = {
  plus: [
    'They can create study groups (up to 10 at a time)',
    'No payment is taken: billing isn’t set up yet, so StudiPod grants Plus',
    'Nobody is emailed. The change is recorded in the audit log',
  ],
  free: [
    'They can’t create new study groups',
    'Groups where they’re the group admin keep running, and they stay the group admin',
    'Nobody is emailed. The change is recorded in the audit log',
  ],
};

/**
 * Users › a profile › Change plan: Free or Plus with a required reason. Billing doesn't exist
 * yet, so administrators grant Plus here. One step, no emailed code; audited.
 */
export function ChangePlanDialog({
  user,
  currentPlan,
  onClose,
}: {
  user: { id: string; name: string };
  currentPlan: Plan;
  onClose: () => void;
}) {
  const labelId = useId();
  const change = useChangePlan();
  const [plan, setPlan] = useState<Plan>(currentPlan === 'plus' ? 'free' : 'plus');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const isPending = change.isPending;
  const isSame = plan === currentPlan;
  const reasonError = hasTried && !reason.trim() ? 'Enter a reason before you continue.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!reason.trim() || isSame) return;
    change.mutate(
      { userId: user.id, plan, reason: reason.trim() },
      {
        onSuccess: (result) => {
          notify.success({
            id: 'user-plan-changed',
            title: `${user.name} is on ${PLAN_LABELS[result.plan]} now`,
            description:
              result.plan === 'plus'
                ? 'They can create study groups. Recorded in the audit log.'
                : 'They can’t create new study groups. Recorded in the audit log.',
          });
          onClose();
        },
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.notFound) {
            return setProblem('This account no longer exists.');
          }
          if (isApiError(error) && error.code === CODES.validation) {
            return setProblem('Check the reason: it’s required and can be up to 1,000 characters.');
          }
          notifyRequestFailure(error);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={Sparkles}
      tone="brand"
      title={`Change ${user.name}’s plan?`}
      description="Billing isn’t set up yet, so administrators grant Plus. Plus lets someone create study groups."
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={isPending} loadingLabel="Changing…" disabled={isSame}>
            {`Move to ${PLAN_LABELS[plan]}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <p id={labelId} className="text-body-md font-medium text-fg">
          Plan
        </p>
        <div role="radiogroup" aria-labelledby={labelId} className="grid gap-2 sm:grid-cols-2">
          {PLANS.map((option) => {
            const isChosen = option === plan;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={isChosen}
                disabled={isPending}
                onClick={() => setPlan(option)}
                className={cn(
                  'relative flex flex-col gap-1 rounded-lg border p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 ease-ui-out',
                  'focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-60',
                  isChosen
                    ? 'border-focus bg-brand-soft shadow-[0_0_0_1px_var(--sp-border-focus)]'
                    : 'border-line hover:bg-canvas',
                )}
              >
                <span className="flex items-center justify-between gap-2 text-body-md font-semibold text-fg">
                  {PLAN_LABELS[option]}
                  {option === currentPlan ? (
                    <span className="text-caption font-medium text-fg-secondary">Current plan</span>
                  ) : isChosen ? (
                    <Check
                      aria-hidden
                      className="size-4 text-icon-brand motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-50"
                    />
                  ) : null}
                </span>
                <span className="text-caption text-fg-secondary">{PLAN_SUMMARIES[option]}</span>
              </button>
            );
          })}
        </div>
      </div>
      {isSame ? (
        <p className="text-caption text-fg-secondary">
          They’re on {PLAN_LABELS[currentPlan]} already. Choose the other plan to change it.
        </p>
      ) : (
        <EffectList key={plan} title="What will happen" items={EFFECTS[plan]} />
      )}
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={USERS_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
