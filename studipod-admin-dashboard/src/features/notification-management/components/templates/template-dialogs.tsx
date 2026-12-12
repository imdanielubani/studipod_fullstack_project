'use client';

import { CircleAlert, Eye, EyeOff, Mail } from 'lucide-react';
import { useState } from 'react';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { useDisplayedSession } from '@/features/authentication/session/displayed-session';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import {
  DialogFrame,
  EffectList,
  FormFooter,
} from '@/features/examination-management/components/shared/dialogs';
import { isApiError } from '@/services/http/api-error';

import { NOTIFICATION_ERROR_CODES as CODES, type Channel } from '../../api/contract';
import { useSendTest, useTurnOff, useTurnOn } from '../../api/queries';
import { CHANNEL_LABELS, channelInSentence, failureDetail, failureTitle } from '../../lib/format';
import { DetailList, ReasonField, reasonProblem } from '../notifications-ui';

/** The message a popup acts on. */
export type MessageTarget = {
  key: string;
  channel: Channel;
  name: string;
  sentWhen: string;
};

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

/** "Email: a session is booked." */
export const targetLine = (target: MessageTarget) =>
  `${CHANNEL_LABELS[target.channel]}: ${lowerFirst(target.sentWhen)}.`;

/** "daniel.ubani@studipod.com" → "d••••@studipod.com". */
export function maskEmail(email: string | undefined): string {
  if (!email) return 'your email';
  const [local = '', domain = ''] = email.split('@');
  return `${local.charAt(0)}••••@${domain}`;
}

/** Turn off a message, with a reason for the audit log. */
export function TurnOffDialog({ target, onClose }: { target: MessageTarget; onClose: () => void }) {
  const turnOff = useTurnOff();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const channel = channelInSentence(target.channel);

  const submit = () => {
    const missing = reasonProblem(reason, true);
    setError(missing);
    if (missing) return;
    setProblem(null);
    turnOff.mutate(
      { channel: target.channel, key: target.key, reason: reason.trim() },
      {
        onSuccess: () => {
          notify.success({
            id: 'notification-turned-off',
            title: `“${target.name}” ${channel} is off`,
            description: 'You can turn it back on.',
          });
          onClose();
        },
        onError: (failure) => {
          if (isApiError(failure) && failure.code === CODES.alwaysOn) {
            setProblem('This message is always on, so it can’t be turned off.');
          } else if (isApiError(failure) && failure.code === CODES.validation) {
            setError('Add a few more words.');
          } else {
            notifyRequestFailure(failure);
          }
        },
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={turnOff.isPending ? undefined : onClose}
      icon={EyeOff}
      tone="warning"
      size="wide"
      title={`Turn off “${target.name}”?`}
      description={targetLine(target)}
      onSubmit={submit}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Turn off"
          pendingLabel="Turning off…"
          isPending={turnOff.isPending}
          isDestructive
        />
      }
    >
      <EffectList
        title="What will happen"
        items={[
          `No one gets this ${channel} until it’s back on.`,
          'The same message on other channels still goes out.',
        ]}
      />
      <ReasonField
        value={reason}
        onChange={(value) => {
          setReason(value);
          setError(null);
        }}
        error={error}
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
    </DialogFrame>
  );
}

/** Turn a message back on; the reason is optional. */
export function TurnOnDialog({ target, onClose }: { target: MessageTarget; onClose: () => void }) {
  const turnOn = useTurnOn();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const channel = channelInSentence(target.channel);

  const submit = () => {
    const tooShort = reasonProblem(reason, false);
    setError(tooShort);
    if (tooShort) return;
    turnOn.mutate(
      { channel: target.channel, key: target.key, reason: reason.trim() },
      {
        onSuccess: () => {
          notify.success({
            id: 'notification-turned-on',
            title: `“${target.name}” ${channel} is on`,
            description: 'People get it again from now on.',
          });
          onClose();
        },
        onError: (failure) => notifyRequestFailure(failure),
      },
    );
  };

  return (
    <DialogFrame
      open
      onClose={turnOn.isPending ? undefined : onClose}
      icon={Eye}
      tone="brand"
      size="wide"
      title={`Turn on “${target.name}”?`}
      description={targetLine(target)}
      onSubmit={submit}
      footer={
        <FormFooter
          onCancel={onClose}
          submitLabel="Turn on"
          pendingLabel="Turning on…"
          isPending={turnOn.isPending}
        />
      }
    >
      <EffectList
        title="What will happen"
        items={[
          'People get it again the next time it’s due.',
          'People who turned these messages off still don’t get it.',
        ]}
      />
      <ReasonField
        value={reason}
        onChange={(value) => {
          setReason(value);
          setError(null);
        }}
        error={error}
        isRequired={false}
      />
    </DialogFrame>
  );
}

/** Send the signed-in administrator a test with sample details. */
export function SendTestDialog({
  target,
  onClose,
}: {
  target: MessageTarget;
  onClose: () => void;
}) {
  const send = useSendTest();
  const email = useDisplayedSession().administrator?.email;
  const [failure, setFailure] = useState<unknown>(null);
  const isEmail = target.channel === 'email';

  const submit = () => {
    setFailure(null);
    send.mutate(
      { channel: target.channel, key: target.key },
      {
        onSuccess: (result) => {
          notify.success({
            id: 'notification-test-sent',
            title: `Test sent to ${result.sentTo}`,
            description: 'It should arrive in a minute. Only you get it.',
          });
          onClose();
        },
        onError: (error) => setFailure(error),
      },
    );
  };

  if (failure) {
    const emailOnly = isApiError(failure) && failure.code === CODES.testEmailOnly;
    return (
      <DialogFrame
        open
        onClose={onClose}
        icon={CircleAlert}
        tone="danger"
        size="sm"
        title="We couldn’t send the test"
        description="Nothing was sent."
        isAlert
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={send.isPending}>
              Close
            </Button>
            {emailOnly ? null : (
              <Button onClick={submit} isLoading={send.isPending} loadingLabel="Sending…">
                Try again
              </Button>
            )}
          </>
        }
      >
        {emailOnly ? (
          <Alert tone="warning" title="Tests go by email only for now">
            Push and in-app tests aren’t available yet. Send a test of the email version instead.
          </Alert>
        ) : (
          <Alert tone="error" title={failureTitle(failure)}>
            {failureDetail(failure)}
          </Alert>
        )}
      </DialogFrame>
    );
  }

  return (
    <DialogFrame
      open
      onClose={send.isPending ? undefined : onClose}
      icon={Mail}
      tone="brand"
      size="wide"
      title="Send yourself a test"
      description={`${target.name}, ${channelInSentence(target.channel)}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={send.isPending}>
            Cancel
          </Button>
          <Button onClick={submit} isLoading={send.isPending} loadingLabel="Sending…">
            Send test
          </Button>
        </>
      }
    >
      <DetailList
        label="Test details"
        rows={[
          { label: 'To', value: maskEmail(email) },
          { label: 'Fields', value: 'Filled with sample details' },
        ]}
      />
      <Alert tone="info" title="Only you get it">
        {isEmail
          ? 'It isn’t counted in the delivery log.'
          : 'It comes to your email and isn’t counted in the delivery log.'}
      </Alert>
    </DialogFrame>
  );
}
