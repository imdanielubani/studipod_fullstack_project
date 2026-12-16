'use client';

import { CircleAlert, Lock, Mail } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { z } from 'zod';

import { Button, TextButton } from '@/components/ui/button';
import { OtpInput } from '@/components/ui/otp-input';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { signOut } from '@/features/authentication/session/session-manager';
import { DialogFrame } from '@/features/examination-management/components/shared/dialogs';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  MODERATION_ERROR_CODES as CODES,
  MODERATION_LIMITS,
  type ConfirmResult,
  type ModerationChallenge,
} from '../api/contract';
import { useConfirmChallenge, useResendChallenge } from '../api/queries';

const SECOND_MS = 1000;
const attemptsSchema = z.object({ attemptsRemaining: z.number() });

/** "0:45" until the next code can be sent; null once it can. */
function useResendCountdown(availableAt: string): string | null {
  const [now, setNow] = useState(() => Date.now());
  const remaining = Math.max(0, Math.ceil((new Date(availableAt).getTime() - now) / SECOND_MS));
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, [remaining]);
  if (remaining <= 0) return null;
  return `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
}

/** The emailed-code request in progress: when its code expires and when it can be resent. */
export type EmailChallenge = {
  challengeId: string;
  maskedEmail: string;
  codeExpiresAt: string;
  resendAvailableAt: string;
};

type Callbacks<T> = { onSuccess: (result: T) => void; onError: (error: unknown) => void };

/**
 * Second step of a sensitive change: the 6-digit code emailed to the administrator.
 * Nothing changes until it's confirmed; five wrong codes lock the account for 15 minutes.
 * Moderation uses CodeDialog below; other screens pass their own confirm and resend calls.
 */
export function EmailCodeDialog<Result, Next extends EmailChallenge = EmailChallenge>({
  challenge,
  phrase,
  confirmLabel,
  pendingLabel,
  isDestructive = false,
  toastPrefix,
  confirm,
  isConfirming,
  resend,
  isResending,
  onBack,
  onClose,
  onExpired,
  onResent,
  onDone,
  onProblem,
}: {
  challenge: EmailChallenge;
  /** "opening messages on RPT-2059" in "…to confirm opening messages on RPT-2059." */
  phrase: string;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive?: boolean;
  /** Keeps the toasts of different screens apart ("moderation", "announcement"). */
  toastPrefix: string;
  confirm: (code: string, callbacks: Callbacks<Result>) => void;
  isConfirming: boolean;
  resend: (callbacks: Callbacks<Next>) => void;
  isResending: boolean;
  onBack: () => void;
  onClose: () => void;
  onExpired: () => void;
  onResent: (challenge: Next) => void;
  onDone: (result: Result) => void;
  /** An error of the screen itself (too soon, not allowed); returns true when handled. */
  onProblem?: (code: string, error: unknown) => boolean;
}) {
  const labelId = useId();
  const helperId = useId();
  const [code, setCode] = useState('');
  const [error, setError] = useState<ReactNode>(null);
  const [isLocked, setIsLocked] = useState(false);
  const countdown = useResendCountdown(challenge.resendAvailableAt);
  const isBusy = isConfirming || isResending;

  const submit = () => {
    if (code.length < MODERATION_LIMITS.codeLength) {
      setError('Enter all 6 digits of the code.');
      return;
    }
    setError(null);
    confirm(code, {
      onSuccess: onDone,
      onError: (failure) => {
        if (!isApiError(failure)) return notifyRequestFailure(failure);
        switch (failure.code) {
          case CODES.codeIncorrect: {
            const meta = attemptsSchema.safeParse(failure.meta);
            const left = meta.success ? meta.data.attemptsRemaining : null;
            setError(
              left === null
                ? 'That code is incorrect.'
                : `That code is incorrect. ${left === 1 ? '1 attempt' : `${left} attempts`} left before your account is locked for 15 minutes.`,
            );
            return;
          }
          case CODES.codeExpired:
            setError('That code has expired. Send a new one.');
            return;
          case CODES.challengeExpired:
            onExpired();
            notify.warning({
              id: `${toastPrefix}-code-expired`,
              title: 'This confirmation has expired',
              description: 'Start again to get a new code.',
            });
            return;
          case CODES.accountLocked:
            setIsLocked(true);
            return;
          default:
            if (onProblem?.(failure.code, failure)) return;
            notifyRequestFailure(failure);
        }
      },
    });
  };

  const sendAgain = () =>
    resend({
      onSuccess: (next) => {
        onResent(next);
        setCode('');
        setError(null);
        notify.info({ id: `${toastPrefix}-code-resent`, title: 'We sent a new code' });
      },
      onError: (failure) => {
        if (isApiError(failure) && failure.code === CODES.challengeExpired) return onExpired();
        if (isApiError(failure) && failure.code === CODES.resendTooSoon) {
          setError('Wait a moment before asking for another code.');
          return;
        }
        notifyRequestFailure(failure);
      },
    });

  if (isLocked) {
    return (
      <DialogFrame
        open
        icon={Lock}
        tone="danger"
        size="sm"
        isAlert
        title="Your account is locked"
        description="Too many incorrect codes. For your security you’re signed out, and you can sign in again in 15 minutes. Nothing was changed."
        footer={<Button onClick={() => void signOut('signed-out')}>Go to sign in</Button>}
      />
    );
  }

  return (
    <DialogFrame
      open
      onClose={isBusy ? undefined : onClose}
      icon={Mail}
      tone="brand"
      size="sm"
      title={<span id={labelId}>Enter the code we emailed you</span>}
      description={`We sent a 6-digit code to ${challenge.maskedEmail} to confirm ${phrase}. It expires in 10 minutes.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onBack} disabled={isBusy}>
            Back
          </Button>
          <Button
            type="submit"
            variant={isDestructive ? 'danger' : 'primary'}
            isLoading={isConfirming}
            loadingLabel={pendingLabel}
            disabled={isResending}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1">
        <OtpInput
          value={code}
          onChange={(next) => {
            setCode(next);
            if (error) setError(null);
          }}
          labelledBy={labelId}
          describedBy={helperId}
          isInvalid={Boolean(error)}
          disabled={isConfirming}
        />
        <div id={helperId} aria-live="polite" className="pt-1 text-caption">
          {error ? (
            <p className="flex items-start gap-1 text-danger-fg">
              <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
              {error}
            </p>
          ) : null}
          {countdown ? (
            error ? null : (
              <p className="text-fg-secondary">Didn’t get it? You can resend in {countdown}.</p>
            )
          ) : (
            <p className={cn('text-fg-secondary', error && 'pt-1')}>
              Didn’t get it?{' '}
              <TextButton onClick={sendAgain} disabled={isBusy} className="text-caption">
                {isResending ? 'Sending…' : 'Resend code'}
              </TextButton>
            </p>
          )}
        </div>
      </div>
    </DialogFrame>
  );
}

/** The emailed-code step for a moderation decision or private-message access. */
export function CodeDialog({
  challenge,
  ...props
}: {
  challenge: ModerationChallenge;
  phrase: string;
  confirmLabel: string;
  pendingLabel: string;
  isDestructive?: boolean;
  onBack: () => void;
  onClose: () => void;
  onExpired: () => void;
  onResent: (challenge: ModerationChallenge) => void;
  onDone: (result: ConfirmResult) => void;
  /** A moderation error (already decided, not allowed); returns true when handled. */
  onProblem?: (code: string) => boolean;
}) {
  const confirm = useConfirmChallenge();
  const resend = useResendChallenge();
  return (
    <EmailCodeDialog<ConfirmResult, ModerationChallenge>
      {...props}
      challenge={challenge}
      toastPrefix="moderation"
      confirm={(code, callbacks) =>
        confirm.mutate({ challengeId: challenge.challengeId, code }, callbacks)
      }
      isConfirming={confirm.isPending}
      resend={(callbacks) => resend.mutate(challenge.challengeId, callbacks)}
      isResending={resend.isPending}
    />
  );
}

/** The "We’ll email you a verification code" line under a reason. */
export function CodeNote() {
  return (
    <p className="flex items-center gap-2 text-caption text-fg-secondary">
      <Mail aria-hidden className="size-3.5 shrink-0 text-icon-brand" />
      We’ll email you a verification code to confirm on the next step.
    </p>
  );
}
