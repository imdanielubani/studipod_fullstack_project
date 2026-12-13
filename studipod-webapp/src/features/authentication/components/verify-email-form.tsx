'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { OtpInput } from '@/components/ui/otp-input';
import { notify, TOAST_DURATION_MS } from '@/components/ui/toast';
import { ROUTES } from '@/constants/routes';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { useSessionStore } from '@/stores/session-store';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { AUTH_ERROR_CODES, loadAuthApi } from '../api';
import { classifyAuthError, metaString, type AuthFailure } from '../lib/errors';
import { AuthHeading, AuthNote, TextAction } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert } from './failure-alert';
import { ProblemToast } from './problem-toast';

const CODE_LENGTH = 6;
/** A new code can be requested 60 seconds after each email. */
const RESEND_COOLDOWN_MS = 60_000;

type Problem =
  | { kind: 'wrong' }
  /** `minutes`: how long until codes are accepted again (null when the API didn't say). */
  | { kind: 'too-many'; minutes: number | null }
  | { kind: 'failure'; failure: AuthFailure };

/** Whole minutes until `retryAt` from the error's meta, at least 1. */
function minutesUntil(retryAt: string | null): number | null {
  const at = Date.parse(retryAt ?? '');
  return Number.isNaN(at) ? null : Math.max(1, Math.ceil((at - Date.now()) / 60_000));
}

/**
 * Verify email (design 10 · Verify email): Enter code, Code resent (toast), Verifying,
 * Wrong or expired code, Too many tries, Email verified.
 *
 * A wrong code or too many tries shows a toast. The code boxes stay red until the code is
 * changed or the toast's time is up; after too many tries Verify stays off for that long.
 */
export function VerifyEmailForm() {
  const t = useTranslations('Auth');
  const router = useRouter();
  const labelId = useId();
  const candidate = useSessionStore((state) => state.session?.candidate ?? null);
  const updateCandidate = useSessionStore((state) => state.updateCandidate);

  const [code, setCode] = useState('');
  const [problem, setProblem] = useState<Problem | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [isVerified, setIsVerified] = useState(false);
  const [resendAt, setResendAt] = useState(() => Date.now() + RESEND_COOLDOWN_MS);
  const codeRef = useRef<HTMLDivElement>(null);
  const clearSession = useSessionStore((state) => state.clearSession);
  const [isLeaving, setIsLeaving] = useState(false);
  const resendSeconds = useCountdown(resendAt);
  /** A new code can be requested only once the countdown has finished. */
  const canResend = resendSeconds === 0;

  /**
   * "Sign up with a different email": this unverified account is signed in, and Sign up is
   * for signed-out visitors, so log out first (best effort) and then start again.
   */
  const signUpAgain = async () => {
    setIsLeaving(true);
    try {
      const api = await loadAuthApi();
      await api.logOut({ allDevices: false });
    } catch {
      // Leave anyway. If the API kept the session, Sign up sends them back here to retry.
    }
    clearSession('log-out');
    router.push(ROUTES.signUp);
  };

  const email = candidate?.email ?? null;

  // The red code boxes (and, after too many tries, the paused Verify) leave with the toast.
  useEffect(() => {
    if (problem?.kind !== 'wrong' && problem?.kind !== 'too-many') return;
    const duration = TOAST_DURATION_MS[problem.kind === 'wrong' ? 'danger' : 'warning'];
    const timer = window.setTimeout(() => setProblem(null), duration);
    return () => window.clearTimeout(timer);
  }, [problem]);

  // The code boxes are disabled while verifying; put focus back in the first one afterwards.
  useEffect(() => {
    if (isVerifying || !problem) return;
    focusWithoutKeyboard(codeRef.current?.querySelector('input'));
  }, [problem, isVerifying]);

  const resend = async () => {
    setIsResending(true);
    try {
      const api = await loadAuthApi();
      const challenge = await api.resendVerification();
      setResendAt(Date.parse(challenge.resendAvailableAt));
      setCode('');
      setProblem(null);
      notify.success({
        id: 'code-resent',
        title: t('Verify.resentTitle'),
        description: email ? t('Verify.resentBody', { email }) : t('Verify.resentBodyNoEmail'),
        dismissLabel: t('Common.dismiss'),
      });
    } catch (error: unknown) {
      const failure = classifyAuthError(error);
      if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.resendTooSoon) {
        const at = Date.parse(metaString(failure.meta, 'resendAvailableAt') ?? '');
        if (!Number.isNaN(at)) setResendAt(at);
      } else {
        setProblem({ kind: 'failure', failure });
      }
    } finally {
      setIsResending(false);
    }
  };

  const verify = async (event?: FormEvent) => {
    event?.preventDefault();
    if (code.length !== CODE_LENGTH) return;
    setIsVerifying(true);
    setProblem(null);
    try {
      const api = await loadAuthApi();
      updateCandidate(await api.verifyEmail({ code }));
      setIsVerified(true);
    } catch (error: unknown) {
      const failure = classifyAuthError(error);
      if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.codeIncorrect) {
        setProblem({ kind: 'wrong' });
      } else if (
        failure.kind === 'code' &&
        failure.code === AUTH_ERROR_CODES.codeAttemptsExceeded
      ) {
        setProblem({
          kind: 'too-many',
          minutes: minutesUntil(metaString(failure.meta, 'retryAt')),
        });
      } else {
        setProblem({ kind: 'failure', failure });
      }
    } finally {
      setIsVerifying(false);
    }
  };

  if (isVerified) {
    return (
      <AuthShell>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
          title={t('Verify.verifiedTitle')}
          subtitle={
            candidate?.firstName
              ? t('Verify.verifiedBody', { name: candidate.firstName })
              : t('Verify.verifiedBodyNoName')
          }
        />
        <Button fullWidth onClick={() => router.push(ROUTES.onboarding)}>
          {t('Verify.setUpProfile')}
        </Button>
        <AuthNote>{t('Verify.setUpHint')}</AuthNote>
      </AuthShell>
    );
  }

  const codeInvalid = problem?.kind === 'wrong' || problem?.kind === 'too-many';
  const canSubmit = code.length === CODE_LENGTH && problem?.kind !== 'too-many';

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/mail-28-brand.svg" size="md" tone="brand" />}
        title={t('Verify.title')}
        subtitle={email ? t('Verify.subtitle', { email }) : t('Verify.subtitleNoEmail')}
      />

      {problem?.kind === 'wrong' ? (
        <ProblemToast
          id="auth-code-wrong"
          tone="danger"
          title={t('Verify.wrongTitle')}
          description={t('Verify.wrongBody')}
          dismissLabel={t('Common.dismiss')}
        />
      ) : null}
      {problem?.kind === 'too-many' ? (
        <ProblemToast
          id="auth-code-too-many"
          tone="warning"
          title={t('Verify.tooManyTitle')}
          description={
            problem.minutes === null
              ? t('Verify.tooManyBodyNoTime')
              : t('Verify.tooManyBody', { minutes: problem.minutes })
          }
          dismissLabel={t('Common.dismiss')}
          action={
            canResend && !isResending
              ? { label: t('Verify.tooManyAction'), onClick: () => void resend() }
              : undefined
          }
        />
      ) : null}
      {problem?.kind === 'failure' ? <FailureAlert failure={problem.failure} /> : null}

      <form
        method="post"
        noValidate
        onSubmit={(event) => void verify(event)}
        className="flex flex-col gap-4"
      >
        <p id={labelId} className="sr-only">
          {t('Verify.codeLabel')}
        </p>
        <div ref={codeRef}>
          <OtpInput
            value={code}
            onChange={(value) => {
              setCode(value);
              if (problem?.kind === 'wrong') setProblem(null);
            }}
            labelledBy={labelId}
            isInvalid={codeInvalid}
            disabled={isVerifying}
            autoFocus
            cellLabel={(index, length) => t('Verify.digit', { index, length })}
          />
        </div>
        <Button
          type="submit"
          fullWidth
          disabled={!canSubmit}
          isLoading={isVerifying}
          loadingLabel={t('Verify.submitting')}
        >
          {t('Verify.submit')}
        </Button>
      </form>

      <p className="flex flex-wrap justify-center gap-1 text-body-sm">
        <span className="text-fg-secondary">{t('Verify.resendLead')}</span>
        {!canResend ? (
          <span className="font-medium text-fg-tertiary">
            {t('Verify.resendIn', {
              time: formatMinutesSeconds(resendSeconds ?? RESEND_COOLDOWN_MS / 1_000),
            })}
          </span>
        ) : (
          <TextAction onClick={() => void resend()} disabled={isResending}>
            {t('Verify.resend')}
          </TextAction>
        )}
      </p>

      {/* Looking around first is a real choice, so it is a proper button, not small print. */}
      <div className="flex flex-col gap-2">
        <Link
          href={ROUTES.home}
          className={buttonVariants({ variant: 'secondary', fullWidth: true })}
        >
          {t('Verify.laterAction')}
        </Link>
        <AuthNote>{t('Verify.laterBody')}</AuthNote>
      </div>

      <p className="flex flex-wrap justify-center gap-1 text-body-md">
        <span className="text-fg-secondary">{t('Verify.wrongEmail')}</span>
        <TextAction onClick={() => void signUpAgain()} disabled={isLeaving}>
          {t('Verify.changeEmail')}
        </TextAction>
      </p>
    </AuthShell>
  );
}
