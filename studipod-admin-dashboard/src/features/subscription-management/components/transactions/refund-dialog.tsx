'use client';

import { CircleCheck, Undo2 } from 'lucide-react';
import { useId, useState } from 'react';
import { z } from 'zod';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';
import { CodeNote, EmailCodeDialog } from '@/features/moderation-management/components/code-dialog';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  BILLING_ERROR_CODES as CODES,
  BILLING_LIMITS as LIMITS,
  type BillingChallenge,
  type PaymentDetail,
} from '../../api/contract';
import { useConfirmRefund, useResendBillingCode, useStartRefund } from '../../api/queries';
import { billingProblem } from '../../lib/errors';
import { ERASED_PERSON, transactionStatus } from '../../lib/format';
import { dollarsToCents, formatUsd } from '../../lib/money';

const refundableSchema = z.object({ refundableCents: z.number() });

/** Why a partial refund amount can't be sent, or null when it's fine. */
export function refundAmountProblem(text: string, refundableCents: number): string | null {
  if (!text.trim()) return 'Enter the amount to refund.';
  const cents = dollarsToCents(text);
  if (cents === null) return 'Enter an amount in dollars, for example 4.99.';
  if (cents < 1) return 'Enter an amount of at least $0.01.';
  if (cents > refundableCents) return `You can refund up to ${formatUsd(refundableCents)}.`;
  return null;
}

type Step =
  | { kind: 'form' }
  | { kind: 'code'; challenge: BillingChallenge; amountCents: number }
  | { kind: 'done'; payment: PaymentDetail; amountCents: number };

/**
 * Refund a payment: all of what's left or part of it, with a reason, then the 6-digit code
 * emailed to the administrator. Stripe makes the refund once the code is confirmed.
 */
export function RefundDialog({
  payment,
  onClose,
}: {
  payment: PaymentDetail;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>({ kind: 'form' });
  const confirm = useConfirmRefund();
  const resend = useResendBillingCode();
  const name = payment.user?.fullName ?? ERASED_PERSON;

  if (step.kind === 'code') {
    return (
      <EmailCodeDialog<PaymentDetail, BillingChallenge>
        challenge={step.challenge}
        phrase={`refunding ${formatUsd(step.amountCents)} to ${name}`}
        confirmLabel={`Refund ${formatUsd(step.amountCents)}`}
        pendingLabel="Refunding…"
        isDestructive
        toastPrefix="billing-refund"
        confirm={(code, callbacks) =>
          confirm.mutate({ challengeId: step.challenge.challengeId, code }, callbacks)
        }
        isConfirming={confirm.isPending}
        resend={(callbacks) => resend.mutate(step.challenge.challengeId, callbacks)}
        isResending={resend.isPending}
        onBack={() => setStep({ kind: 'form' })}
        onClose={onClose}
        onExpired={() => setStep({ kind: 'form' })}
        onResent={(challenge) => setStep({ ...step, challenge })}
        onDone={(result) =>
          setStep({ kind: 'done', payment: result, amountCents: step.amountCents })
        }
        onProblem={(_code, error) => {
          const problem = billingProblem(error);
          if (!problem) return false;
          notify.warning({
            id: 'billing-refund-problem',
            title: 'Nothing was refunded',
            description: problem,
          });
          setStep({ kind: 'form' });
          return true;
        }}
      />
    );
  }

  if (step.kind === 'done') {
    const latest = step.payment.refunds.at(-1);
    const status = latest ? transactionStatus('refund', latest.status) : null;
    return (
      <DialogFrame
        open
        onClose={onClose}
        icon={CircleCheck}
        tone="success"
        size="sm"
        title={`${formatUsd(step.amountCents)} refunded to ${name}`}
        description={
          latest?.status === 'pending'
            ? 'Stripe is processing it. It usually reaches their card in 5 to 10 days.'
            : 'It usually reaches their card in 5 to 10 days. Recorded in the audit log.'
        }
        footer={<Button onClick={onClose}>Done</Button>}
      >
        <EffectList
          title="This payment now"
          items={[
            `Refunded so far: ${formatUsd(step.payment.amountRefundedCents)}`,
            `Still refundable: ${formatUsd(step.payment.refundableCents)}`,
            ...(status ? [`Refund status: ${status.label}`] : []),
          ]}
        />
      </DialogFrame>
    );
  }

  return (
    <RefundForm
      payment={payment}
      onClose={onClose}
      onCodeSent={(challenge, amountCents) => setStep({ kind: 'code', challenge, amountCents })}
    />
  );
}

function RefundForm({
  payment,
  onClose,
  onCodeSent,
}: {
  payment: PaymentDetail;
  onClose: () => void;
  onCodeSent: (challenge: BillingChallenge, amountCents: number) => void;
}) {
  const labelId = useId();
  const start = useStartRefund();
  const [mode, setMode] = useState<'full' | 'partial'>('full');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [refundable, setRefundable] = useState(payment.refundableCents);
  const amountError =
    hasTried && mode === 'partial' ? refundAmountProblem(amount, refundable) : null;
  const reasonError =
    hasTried && reason.trim().length < LIMITS.reasonMin
      ? `Enter a reason of at least ${LIMITS.reasonMin} characters.`
      : null;
  const name = payment.user?.fullName ?? ERASED_PERSON;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    const amountProblem = mode === 'partial' ? refundAmountProblem(amount, refundable) : null;
    if (amountProblem || reason.trim().length < LIMITS.reasonMin) return;
    const amountCents = mode === 'full' ? refundable : (dollarsToCents(amount) ?? 0);
    start.mutate(
      { paymentId: payment.id, amountCents, reason: reason.trim() },
      {
        onSuccess: (challenge) => onCodeSent(challenge, amountCents),
        onError: (error) => {
          if (isApiError(error) && error.code === CODES.refundTooLarge) {
            const meta = refundableSchema.safeParse(error.meta);
            if (meta.success) setRefundable(meta.data.refundableCents);
            return setProblem(
              meta.success
                ? `Only ${formatUsd(meta.data.refundableCents)} can be refunded now.`
                : 'That’s more than can be refunded now.',
            );
          }
          const message = billingProblem(error);
          if (message) return setProblem(message);
          notifyRequestFailure(error);
        },
      },
    );
  };

  const choices = [
    { key: 'full' as const, title: 'Full refund', detail: formatUsd(refundable) },
    { key: 'partial' as const, title: 'Partial refund', detail: 'Choose an amount' },
  ];

  return (
    <DialogFrame
      open
      onClose={start.isPending ? undefined : onClose}
      icon={Undo2}
      tone="danger"
      title={`Refund ${name}?`}
      description={`They paid ${formatUsd(payment.amountCents)}. Up to ${formatUsd(refundable)} can be refunded, to the card they paid with.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={start.isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="danger"
            isLoading={start.isPending}
            loadingLabel="Sending code…"
          >
            Continue
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2">
        <p id={labelId} className="text-body-md font-medium text-fg">
          Amount
        </p>
        <div role="radiogroup" aria-labelledby={labelId} className="grid gap-2 sm:grid-cols-2">
          {choices.map((choice) => {
            const isChosen = choice.key === mode;
            return (
              <button
                key={choice.key}
                type="button"
                role="radio"
                aria-checked={isChosen}
                disabled={start.isPending}
                onClick={() => setMode(choice.key)}
                className={cn(
                  'flex flex-col gap-0.5 rounded-lg border p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 ease-out',
                  'focus-visible:shadow-focus focus-visible:outline-none',
                  isChosen
                    ? 'border-focus bg-brand-soft shadow-[0_0_0_1px_var(--sp-border-focus)]'
                    : 'border-line hover:bg-canvas',
                )}
              >
                <span className="text-body-md font-semibold text-fg">{choice.title}</span>
                <span className="text-caption text-fg-secondary">{choice.detail}</span>
              </button>
            );
          })}
        </div>
      </div>
      {mode === 'partial' ? (
        <TextField
          label="Amount to refund (USD)"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          inputMode="decimal"
          placeholder="4.99"
          helper={`Up to ${formatUsd(refundable)}.`}
          error={amountError}
          disabled={start.isPending}
        />
      ) : null}
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={LIMITS.reasonMax}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={start.isPending}
        className="[&_textarea]:h-24"
      />
      <CodeNote />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}
