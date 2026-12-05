'use client';

import { Trash2, TriangleAlert, UserX } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { TextAreaField } from '@/features/examination-management/components/shared/controls';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import { USERS_ERROR_CODES, USERS_LIMITS, type DeactivationRequest } from '../../api/contract';
import { useDeclineDeactivation } from '../../api/queries';
import { PLAN_LABELS, formatDay, formatLongDay, possessive } from '../../lib/format';
import { daysAgo } from './user-columns';

/** "TCK-8851", "TCK-8851 and TCK-8852", "TCK-1, TCK-2 and TCK-3". */
function listOf(items: ReadonlyArray<string>): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-line px-4 py-3 text-body-sm not-first:border-t">
      <dt className="shrink-0 text-fg-secondary">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-fg">{value}</dd>
    </div>
  );
}

/** "Bilal Ahmed’s deactivation request": the facts, then Decline or Approve. */
export function ReviewRequestDialog({
  request,
  canManage,
  onClose,
  onDecline,
  onApprove,
}: {
  request: DeactivationRequest;
  canManage: boolean;
  onClose: () => void;
  onDecline: () => void;
  onApprove: () => void;
}) {
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={Trash2}
      tone="neutral"
      size="wide"
      title={`${possessive(request.name)} deactivation request`}
      description={`${request.reference} · answer by ${formatLongDay(request.answerBy)}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Close
          </Button>
          {canManage ? (
            <>
              <Button variant="secondary" onClick={onDecline}>
                Decline
              </Button>
              <Button variant="danger" onClick={onApprove}>
                Approve deactivation
              </Button>
            </>
          ) : null}
        </>
      }
      footerClassName="max-sm:flex-wrap max-sm:gap-x-3 max-sm:gap-y-2"
    >
      <dl className="rounded-lg border border-line">
        <Fact
          label="Requested"
          value={`${formatDay(request.requestedAt)} · ${daysAgo(request.requestedAt).toLowerCase()}`}
        />
        <Fact label="Why they’re leaving" value={request.reason} />
        {request.details ? <Fact label="Anything else" value={request.details} /> : null}
        <Fact label="Plan" value={PLAN_LABELS[request.plan]} />
        <Fact
          label="Open tickets"
          value={request.openTickets.length > 0 ? listOf(request.openTickets) : 'None'}
        />
      </dl>
    </DialogFrame>
  );
}

/** Something is still open on the account, so it can't be closed yet. */
export function CannotDeactivateDialog({
  request,
  openTickets,
  onClose,
}: {
  request: DeactivationRequest;
  openTickets: ReadonlyArray<string>;
  onClose: () => void;
}) {
  const count = openTickets.length;
  return (
    <DialogFrame
      open
      onClose={onClose}
      icon={TriangleAlert}
      tone="warning"
      isAlert
      title={`${request.name} can’t be deactivated yet`}
      description={`${request.reference} · answer by ${formatLongDay(request.answerBy)}`}
      footer={<Button onClick={onClose}>OK</Button>}
    >
      <Alert
        tone="warning"
        title={
          count === 1
            ? '1 support ticket is still open'
            : `${count > 0 ? count : 'Some'} support tickets are still open`
        }
      >
        {count > 0
          ? `${listOf(openTickets)} ${count === 1 ? 'is' : 'are'} still open. Close ${count === 1 ? 'it' : 'them'} in Support first, then come back.`
          : 'Close them in Support first, then come back.'}
      </Alert>
    </DialogFrame>
  );
}

/** Decline this request? The person keeps the account and is emailed the message. */
export function DeclineRequestDialog({
  request,
  onClose,
}: {
  request: DeactivationRequest;
  onClose: () => void;
}) {
  const decline = useDeclineDeactivation();
  const [message, setMessage] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const error = hasTried && !message.trim() ? 'Write a message before you continue.' : null;

  const submit = () => {
    setHasTried(true);
    if (!message.trim()) return;
    decline.mutate(
      { userId: request.userId, message: message.trim() },
      {
        onSuccess: () => {
          notify.success({
            id: 'deactivation-declined',
            title: 'Request declined',
            description: `${request.firstName} was told by email.`,
          });
          onClose();
        },
        onError: (failure) => {
          if (isApiError(failure) && failure.code === USERS_ERROR_CODES.noDeactivationRequest) {
            notify.warning({
              id: 'deactivation-answered',
              title: 'This request was already answered',
              description: 'The list is up to date now.',
            });
            onClose();
            return;
          }
          notifyRequestFailure(failure);
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={decline.isPending ? undefined : onClose}
      icon={UserX}
      tone="warning"
      title="Decline this request?"
      description={`${request.name} keeps the account and is told why.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={decline.isPending}>
            Cancel
          </Button>
          <Button type="submit" isLoading={decline.isPending} loadingLabel="Declining…">
            Decline request
          </Button>
        </>
      }
    >
      <TextAreaField
        label={`Message to ${request.firstName} (required)`}
        value={message}
        maxLength={USERS_LIMITS.reason}
        onChange={(event) => setMessage(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={error}
        disabled={decline.isPending}
        className="[&_textarea]:h-24"
      />
    </DialogFrame>
  );
}
