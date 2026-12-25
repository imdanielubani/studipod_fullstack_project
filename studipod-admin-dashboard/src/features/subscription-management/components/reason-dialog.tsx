'use client';

import type { LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import {
  DialogFrame,
  EffectList,
} from '@/features/examination-management/components/shared/dialogs';

import { BILLING_LIMITS as LIMITS } from '../api/contract';
import { billingProblem } from '../lib/errors';

type Callbacks = { onSuccess: () => void; onError: (error: unknown) => void };

/**
 * A billing change that needs a reason for the audit log (cancel, resume, end a
 * complimentary plan): what will happen, the reason, then one button.
 */
export function ReasonDialog({
  icon,
  tone,
  title,
  description,
  effects,
  confirmLabel,
  pendingLabel,
  isDestructive = false,
  isPending,
  run,
  onClose,
}: {
  icon: LucideIcon;
  tone: 'brand' | 'danger' | 'warning';
  title: string;
  description: ReactNode;
  effects: ReadonlyArray<ReactNode>;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive?: boolean;
  isPending: boolean;
  run: (reason: string, callbacks: Callbacks) => void;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const tooShort = reason.trim().length < LIMITS.reasonMin;
  const reasonError =
    hasTried && tooShort ? `Enter a reason of at least ${LIMITS.reasonMin} characters.` : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (tooShort) return;
    run(reason.trim(), {
      onSuccess: onClose,
      onError: (error) => {
        const message = billingProblem(error);
        if (message) return setProblem(message);
        notifyRequestFailure(error);
      },
    });
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={icon}
      tone={tone}
      title={title}
      description={description}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={isDestructive ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel={pendingLabel}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <EffectList
        title="What will happen"
        tone={isDestructive ? 'danger' : 'neutral'}
        items={effects}
      />
      <TextAreaField
        label="Reason (required)"
        value={reason}
        maxLength={LIMITS.reasonMax}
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
