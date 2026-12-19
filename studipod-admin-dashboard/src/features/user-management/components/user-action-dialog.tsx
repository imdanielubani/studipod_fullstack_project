'use client';

import {
  CircleAlert,
  Eye,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  ShieldOff,
  Trash2,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useState, type ReactNode } from 'react';
import { z } from 'zod';

import { Alert } from '@/components/ui/alert';
import { Button, TextButton } from '@/components/ui/button';
import { OtpInput } from '@/components/ui/otp-input';
import { notify } from '@/components/ui/toast';
import { notifyRequestFailure } from '@/features/authentication/lib/feedback';
import { signOut } from '@/features/authentication/session/session-manager';
import {
  DialogFrame,
  EffectList,
  type DialogTone,
} from '@/features/examination-management/components/shared/dialogs';
import {
  SelectField,
  TextAreaField,
} from '@/features/examination-management/components/shared/controls';
import { cn } from '@/lib/utils';
import { isApiError } from '@/services/http/api-error';

import {
  USERS_ERROR_CODES as CODES,
  USERS_LIMITS,
  type ActionChallenge,
  type ActionResult,
  type UserAction,
} from '../api/contract';
import {
  useConfirmUserAction,
  useResendActionCode,
  useStartUserAction,
  useUserFilterOptions,
} from '../api/queries';
import { formatDayMonth, plural, possessive } from '../lib/format';

const SECOND_MS = 1000;

/** The user the action is for. */
export type ActionTarget = { id: string; name: string; firstName: string };

type ActionCopy = {
  icon: LucideIcon;
  tone: DialogTone;
  title: string;
  description: string;
  effects?: ReadonlyArray<string>;
  reasonLabel: string;
  reasonMissing: string;
  isDestructive: boolean;
  /** "reactivating Daniel Mensah" in "…to confirm reactivating Daniel Mensah." */
  phrase: string;
  confirmLabel: string;
  pendingLabel: string;
  toast: (result: ActionResult) => { title: string; description: string };
};

const RESTORE_EFFECTS = [
  'Can book and join sessions again',
  'Cancelled sessions aren’t brought back',
  'They’re told by email',
];

function copyFor(action: UserAction, user: ActionTarget): ActionCopy {
  const { name, firstName } = user;
  const reason = {
    reasonLabel: 'Reason (required)',
    reasonMissing: 'Enter a reason before you continue.',
  };
  switch (action) {
    case 'reactivate':
      return {
        ...reason,
        icon: RefreshCw,
        tone: 'brand',
        title: `Reactivate ${name}?`,
        description: 'They can sign in again straight away.',
        effects: RESTORE_EFFECTS,
        isDestructive: false,
        phrase: `reactivating ${name}`,
        confirmLabel: 'Reactivate user',
        pendingLabel: 'Reactivating…',
        toast: () => ({ title: `${name} reactivated`, description: 'They were told by email.' }),
      };
    case 'unblock':
      return {
        ...reason,
        icon: RefreshCw,
        tone: 'brand',
        title: `Unblock ${name}?`,
        description: 'They can sign in again straight away.',
        effects: RESTORE_EFFECTS,
        isDestructive: false,
        phrase: `unblocking ${name}`,
        confirmLabel: 'Unblock user',
        pendingLabel: 'Unblocking…',
        toast: () => ({ title: `${name} unblocked`, description: 'They were told by email.' }),
      };
    case 'block':
      return {
        icon: Lock,
        tone: 'danger',
        title: `Block ${name}?`,
        description: 'For serious or repeated harm. Suspension happens automatically.',
        effects: [
          'Signed out everywhere and can’t sign in again',
          'Can’t make a new account with this email',
          'They’re told by email',
        ],
        reasonLabel: 'Details (required)',
        reasonMissing: 'Add details before you continue.',
        isDestructive: true,
        phrase: `blocking ${name}`,
        confirmLabel: 'Block user',
        pendingLabel: 'Blocking…',
        toast: () => ({ title: `${name} blocked`, description: 'They can’t sign in again.' }),
      };
    case 'show-contact':
      return {
        ...reason,
        icon: Eye,
        tone: 'warning',
        title: 'Show contact details?',
        description: `${possessive(firstName)} full email and phone show to you for 10 minutes.`,
        isDestructive: false,
        phrase: `showing ${possessive(name)} contact details`,
        confirmLabel: 'Show details',
        pendingLabel: 'Checking…',
        toast: () => ({
          title: 'Contact details shown',
          description: 'This is recorded in the audit log.',
        }),
      };
    case 'approve-deactivation':
      return {
        ...reason,
        icon: Trash2,
        tone: 'danger',
        title: `Deactivate ${possessive(name)} account?`,
        description: 'This closes the account now. Their data is erased after 30 days.',
        effects: [
          'Signed out everywhere and hidden from other candidates',
          'They can cancel within 30 days by signing in',
          'After 30 days their profile, messages and activity are erased',
          'Payment records are kept for as long as the law asks',
        ],
        isDestructive: true,
        phrase: `deactivating ${possessive(name)} account`,
        confirmLabel: 'Deactivate account',
        pendingLabel: 'Deactivating…',
        toast: (result) => ({
          title: `${possessive(name)} account is closed`,
          description: result.eraseAt
            ? `Their data is erased on ${formatDayMonth(result.eraseAt)}.`
            : 'Their data is erased after 30 days.',
        }),
      };
    case 'sign-out-everywhere':
      return {
        ...reason,
        icon: LogOut,
        tone: 'warning',
        title: `Sign ${name} out of all devices?`,
        description: 'For a lost phone or a shared computer. Their account stays as it is.',
        effects: [
          'Every device has to log in again',
          'Their password and connected accounts don’t change',
          'Recorded in the audit log with your reason',
        ],
        isDestructive: false,
        phrase: `signing ${name} out of every device`,
        confirmLabel: 'Sign out everywhere',
        pendingLabel: 'Signing out…',
        toast: (result) => ({
          title: `${firstName} is signed out everywhere`,
          description:
            result.sessionsEnded === undefined
              ? 'Every device has to log in again.'
              : `${plural(result.sessionsEnded, 'device')} signed out.`,
        }),
      };
    case 'reset-two-step':
      return {
        ...reason,
        icon: ShieldOff,
        tone: 'warning',
        title: `Turn off ${possessive(name)} two-step verification?`,
        description:
          'Only when they’ve lost their phone and their recovery codes. Check it’s really them first.',
        effects: [
          'They log in with just their password, Google or Apple',
          'Their recovery codes stop working',
          'They’re told by email and can turn it on again in Settings',
          'Recorded in the audit log with your reason',
        ],
        isDestructive: false,
        phrase: `turning off ${possessive(name)} two-step verification`,
        confirmLabel: 'Turn off two-step',
        pendingLabel: 'Turning off…',
        toast: () => ({
          title: `Two-step verification is off for ${firstName}`,
          description: 'They’ve been told by email.',
        }),
      };
  }
}

const attemptsSchema = z.object({ attemptsRemaining: z.number() });
const openTicketsSchema = z.object({ openTickets: z.array(z.string()) });

/** "0:45" until the next code can be sent; null once it can. */
function useResendCountdown(availableAt: string | null): string | null {
  const [now, setNow] = useState(() => Date.now());
  const target = availableAt ? new Date(availableAt).getTime() : 0;
  const remaining = Math.max(0, Math.ceil((target - now) / SECOND_MS));
  useEffect(() => {
    if (remaining <= 0) return;
    const timer = setInterval(() => setNow(Date.now()), SECOND_MS);
    return () => clearInterval(timer);
  }, [remaining]);
  if (remaining <= 0) return null;
  return `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
}

type UserActionDialogProps = {
  action: UserAction;
  user: ActionTarget;
  onClose: () => void;
  onDone?: (result: ActionResult) => void;
  /** Approve only: something is still open (the ticket references). */
  onBlocked?: (openTickets: string[]) => void;
};

/**
 * A sensitive change in two steps: a reason (and, to block, a category), then the
 * 6-digit code emailed to the administrator. Nothing changes until the code is
 * confirmed. Five wrong codes lock the administrator's account for 15 minutes.
 */
export function UserActionDialog({
  action,
  user,
  onClose,
  onDone,
  onBlocked,
}: UserActionDialogProps) {
  const copy = copyFor(action, user);
  const [challenge, setChallenge] = useState<ActionChallenge | null>(null);
  const start = useStartUserAction();

  if (challenge) {
    return (
      <CodeStep
        copy={copy}
        challenge={challenge}
        onBack={() => setChallenge(null)}
        onClose={onClose}
        onExpired={() => setChallenge(null)}
        onDone={(result) => {
          notify.success({ id: `user-action-${action}`, ...copy.toast(result) });
          onDone?.(result);
          onClose();
        }}
        onResent={(times) => setChallenge({ ...challenge, ...times })}
      />
    );
  }

  return (
    <ReasonStep
      action={action}
      copy={copy}
      isPending={start.isPending}
      onClose={onClose}
      onContinue={(input, showProblem) =>
        start.mutate(
          { userId: user.id, action, ...input },
          {
            onSuccess: setChallenge,
            onError: (error) => {
              if (isApiError(error) && error.code === CODES.deactivationBlocked) {
                const meta = openTicketsSchema.safeParse(error.meta);
                onBlocked?.(meta.success ? meta.data.openTickets : []);
                return;
              }
              if (isApiError(error) && error.code === CODES.twoStepNotOn) {
                showProblem('Two-step verification is already off for this account.');
                return;
              }
              if (isApiError(error) && error.code === CODES.actionNotAllowed) {
                showProblem('This account changed since you opened it. Close this and try again.');
                return;
              }
              if (isApiError(error) && error.code === CODES.notFound) {
                showProblem('This account no longer exists.');
                return;
              }
              notifyRequestFailure(error);
            },
          },
        )
      }
    />
  );
}

function ReasonStep({
  action,
  copy,
  isPending,
  onClose,
  onContinue,
}: {
  action: UserAction;
  copy: ActionCopy;
  isPending: boolean;
  onClose: () => void;
  onContinue: (
    input: { reason: string; category?: string },
    showProblem: (message: string) => void,
  ) => void;
}) {
  const isBlock = action === 'block';
  const options = useUserFilterOptions();
  const reasons = options.data?.blockReasons ?? [];
  const [category, setCategory] = useState('');
  const [reason, setReason] = useState('');
  const [hasTried, setHasTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const chosenCategory = category || reasons[0]?.value || '';
  const reasonError = hasTried && !reason.trim() ? copy.reasonMissing : null;
  const categoryError = hasTried && isBlock && !chosenCategory ? 'Choose a reason.' : null;

  const submit = () => {
    setHasTried(true);
    setProblem(null);
    if (!reason.trim() || (isBlock && !chosenCategory)) return;
    onContinue(
      { reason: reason.trim(), ...(isBlock ? { category: chosenCategory } : {}) },
      setProblem,
    );
  };

  return (
    <DialogFrame
      open
      onClose={isPending ? undefined : onClose}
      icon={copy.icon}
      tone={copy.tone}
      title={copy.title}
      description={copy.description}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isPending}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant={copy.isDestructive ? 'danger' : 'primary'}
            isLoading={isPending}
            loadingLabel="Sending code…"
          >
            Continue
          </Button>
        </>
      }
    >
      {copy.effects ? <EffectList title="What will happen" items={copy.effects} /> : null}
      {isBlock ? (
        <SelectField
          label="Reason category"
          options={reasons}
          value={chosenCategory}
          onChange={setCategory}
          placeholder={options.isPending ? 'Loading reasons…' : 'Choose a reason'}
          error={categoryError}
          disabled={isPending || options.isPending}
        />
      ) : null}
      <TextAreaField
        label={copy.reasonLabel}
        value={reason}
        maxLength={USERS_LIMITS.reason}
        onChange={(event) => setReason(event.target.value)}
        helper="Recorded in the audit log with your name."
        error={reasonError}
        disabled={isPending}
        className="[&_textarea]:h-24"
      />
      {problem ? <Alert tone="warning" title={problem} /> : null}
      <p className="flex items-center gap-2 text-caption text-fg-secondary">
        <Mail aria-hidden className="size-3.5 shrink-0 text-icon-brand" />
        We’ll email you a verification code to confirm on the next step.
      </p>
    </DialogFrame>
  );
}

function CodeStep({
  copy,
  challenge,
  onBack,
  onClose,
  onExpired,
  onDone,
  onResent,
}: {
  copy: ActionCopy;
  challenge: ActionChallenge;
  onBack: () => void;
  onClose: () => void;
  onExpired: () => void;
  onDone: (result: ActionResult) => void;
  onResent: (times: Pick<ActionChallenge, 'codeExpiresAt' | 'resendAvailableAt'>) => void;
}) {
  const labelId = useId();
  const helperId = useId();
  const confirm = useConfirmUserAction();
  const resend = useResendActionCode();
  const [code, setCode] = useState('');
  const [error, setError] = useState<ReactNode>(null);
  const [isLocked, setIsLocked] = useState(false);
  const countdown = useResendCountdown(challenge.resendAvailableAt);
  const isBusy = confirm.isPending || resend.isPending;

  const submit = () => {
    if (code.length < USERS_LIMITS.codeLength) {
      setError('Enter all 6 digits of the code.');
      return;
    }
    setError(null);
    confirm.mutate(
      { challengeId: challenge.challengeId, code },
      {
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
                id: 'user-action-expired',
                title: 'This confirmation has expired',
                description: 'Start again to get a new code.',
              });
              return;
            case CODES.accountLocked:
              setIsLocked(true);
              return;
            case CODES.actionNotAllowed:
              setError('This account changed since you started. Close this and try again.');
              return;
            case CODES.twoStepNotOn:
              setError('Two-step verification is already off for this account.');
              return;
            default:
              notifyRequestFailure(failure);
          }
        },
      },
    );
  };

  const sendAgain = () =>
    resend.mutate(challenge.challengeId, {
      onSuccess: (times) => {
        onResent(times);
        setCode('');
        setError(null);
        notify.info({ id: 'user-action-resent', title: 'We sent a new code' });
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
      description={`We sent a 6-digit code to ${challenge.maskedEmail} to confirm ${copy.phrase}. It expires in 10 minutes.`}
      onSubmit={submit}
      footer={
        <>
          <Button variant="secondary" onClick={onBack} disabled={isBusy}>
            Back
          </Button>
          <Button
            type="submit"
            variant={copy.isDestructive ? 'danger' : 'primary'}
            isLoading={confirm.isPending}
            loadingLabel={copy.pendingLabel}
            disabled={resend.isPending}
          >
            {copy.confirmLabel}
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
          disabled={confirm.isPending}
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
                {resend.isPending ? 'Sending…' : 'Resend code'}
              </TextButton>
            </p>
          )}
        </div>
      </div>
    </DialogFrame>
  );
}
