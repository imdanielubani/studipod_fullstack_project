'use client';

import { CircleAlert, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  DialogFrame,
  FormFooter,
} from '@/features/examination-management/components/shared/dialogs';

import { failureDetail, failureTitle } from '../../lib/format';
import { ChangeList, ReasonField, reasonProblem } from '../notifications-ui';

/** Ask for the reason, then publish. */
export function PublishDialog({
  title,
  description,
  changes,
  isPending,
  onPublish,
  onClose,
  confirmLabel = 'Publish',
  pendingLabel = 'Publishing…',
  isReasonRequired = true,
}: {
  title: string;
  description: string;
  changes: ReadonlyArray<{ label: string; from: string; to: string }>;
  isPending: boolean;
  onPublish: (reason: string) => void;
  onClose: () => void;
  confirmLabel?: string;
  pendingLabel?: string;
  isReasonRequired?: boolean;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const problem = reasonProblem(reason, isReasonRequired);
    setError(problem);
    if (!problem) onPublish(reason.trim());
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={ShieldCheck}
      tone="brand"
      size="wide"
      title={title}
      description={description}
      onSubmit={submit}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel={confirmLabel}
          pendingLabel={pendingLabel}
          isPending={isPending}
        />
      }
    >
      <ChangeList changes={changes} />
      <ReasonField
        value={reason}
        onChange={(value) => {
          setReason(value);
          setError(null);
        }}
        error={error}
        isRequired={isReasonRequired}
      />
    </DialogFrame>
  );
}

/** Publishing or saving failed for a reason the form can't fix. */
export function SaveFailedDialog({
  title,
  error,
  isRetrying,
  onRetry,
  onClose,
}: {
  title: string;
  error: unknown;
  isRetrying: boolean;
  onRetry: () => void;
  onClose: () => void;
}) {
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={CircleAlert}
      tone="danger"
      size="sm"
      title={title}
      description="Nothing was changed. Your edits are still here."
      isAlert
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isRetrying}>
            Close
          </Button>
          <Button onClick={onRetry} isLoading={isRetrying} loadingLabel="Trying again…">
            Try again
          </Button>
        </>
      }
    >
      <Alert tone="error" title={failureTitle(error).replace('sending service', 'server')}>
        {failureDetail(error)}
      </Alert>
    </DialogFrame>
  );
}

/** Confirm throwing away unsaved edits. */
export function DiscardDialog({
  count,
  description,
  onDiscard,
  onClose,
}: {
  count: number;
  description: string;
  onDiscard: () => void;
  onClose: () => void;
}) {
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={TriangleAlert}
      tone="warning"
      size="sm"
      title={`Discard ${count} change${count === 1 ? '' : 's'}?`}
      description={description}
      isAlert
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Keep editing
          </Button>
          <Button variant="danger" onClick={onDiscard}>
            Discard changes
          </Button>
        </>
      }
    />
  );
}
