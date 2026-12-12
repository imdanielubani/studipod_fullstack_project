'use client';

import { CircleAlert, MailCheck, MailX, Send } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { notify } from '@/components/ui/toast';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import {
  NOTIFICATION_ERROR_CODES as CODES,
  type DeliveryDetail,
  type DeliveryRow,
} from '../../api/contract';
import { useDelivery, useSendAgain } from '../../api/queries';
import {
  DELIVERY_BADGES,
  channelInSentence,
  failureDetail,
  failureTitle,
  formatWhen,
  nextStep,
  reasonSentence,
  triedLine,
} from '../../lib/format';
import { DetailList } from '../notifications-ui';

type Row = { label: string; value: string };

/** The lines shown for a message, by what happened to it. */
export function deliveryRows(item: DeliveryDetail): Row[] {
  const sent = { label: 'Sent', value: formatWhen(item.createdAt) };
  const why = { label: 'Why it was sent', value: item.why };
  switch (item.status) {
    case 'delivered':
      return [
        sent,
        { label: 'Delivered', value: formatWhen(item.lastTriedAt ?? item.createdAt) },
        why,
      ];
    case 'sending':
      return [sent, { label: 'Tried', value: triedLine(item) }, why];
    case 'skipped':
      return [
        { label: 'Not sent', value: formatWhen(item.createdAt) },
        { label: 'Why', value: reasonSentence(item.reason) },
        why,
      ];
    case 'failed': {
      const rows = [
        { label: 'Tried', value: triedLine(item) },
        { label: 'Why it failed', value: reasonSentence(item.reason) },
      ];
      return item.canSendAgain
        ? [...rows, why]
        : [...rows, { label: 'Next step', value: nextStep(item.reason) }];
    }
  }
}

/**
 * One message in the log: what happened, why, and Send again when it can go again.
 * The list row shows while the full record loads.
 */
export function DeliveryDialog({
  row,
  canManage,
  onClose,
}: {
  row: DeliveryRow;
  canManage: boolean;
  onClose: () => void;
}) {
  const detail = useDelivery(row.id);
  const sendAgain = useSendAgain();
  const [failure, setFailure] = useState<unknown>(null);
  const item = detail.data ?? null;
  const current = item ?? row;
  const badge = DELIVERY_BADGES[current.status];
  const isFailed = current.status === 'failed';
  const canSend = canManage && isFailed && current.canSendAgain;

  const send = () => {
    setFailure(null);
    sendAgain.mutate(row.id, {
      onSuccess: () => {
        notify.success({
          id: 'delivery-sent-again',
          title: 'Sent again',
          description: `${row.user.name} should get it in a minute.`,
        });
        onClose();
      },
      onError: (error) => {
        if (isApiError(error) && error.code === CODES.notResendable) {
          notify.warning({
            id: 'delivery-not-resendable',
            title: 'This message can’t be sent again',
            description: 'What it said isn’t kept. They can ask for a new one.',
          });
          onClose();
          return;
        }
        setFailure(error);
      },
    });
  };

  if (failure) {
    return (
      <DialogFrame
        open
        onClose={onClose}
        icon={CircleAlert}
        tone="danger"
        size="sm"
        title="It failed again"
        description={`${row.user.name} still hasn’t got it.`}
        isAlert
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={sendAgain.isPending}>
              Close
            </Button>
            <Button onClick={send} isLoading={sendAgain.isPending} loadingLabel="Sending…">
              Try again
            </Button>
          </>
        }
      >
        <Alert tone="error" title={failureTitle(failure)}>
          {failureDetail(failure, 'Try again in a few minutes.')}
        </Alert>
      </DialogFrame>
    );
  }

  return (
    <DialogFrame
      open
      onClose={sendAgain.isPending ? undefined : onClose}
      icon={isFailed ? MailX : current.status === 'delivered' ? MailCheck : Send}
      tone={isFailed ? 'danger' : 'brand'}
      size="wide"
      title={row.name}
      description={`${row.shortId}, ${channelInSentence(row.channel)} to ${row.user.name}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={sendAgain.isPending}>
            Close
          </Button>
          {canSend ? (
            <Button onClick={send} isLoading={sendAgain.isPending} loadingLabel="Sending…">
              Send again
            </Button>
          ) : null}
        </>
      }
    >
      <div>
        <Badge tone={badge.tone} showDot>
          {badge.label}
        </Badge>
      </div>
      {item ? (
        <DetailList label="What happened" rows={deliveryRows(item)} />
      ) : detail.isError ? (
        <Alert tone="error" title="We couldn’t load the details">
          {failureDetail(detail.error)}
        </Alert>
      ) : (
        <div className="flex flex-col gap-2" aria-busy aria-label="Loading details">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      )}
      {isFailed && !current.canSendAgain ? (
        <Alert tone="warning" title="This one can’t be sent again">
          Nothing to change in the console. The next step is theirs.
        </Alert>
      ) : (
        <Alert tone="info" title="What it said isn’t kept">
          Open the template to see the wording.
        </Alert>
      )}
    </DialogFrame>
  );
}
