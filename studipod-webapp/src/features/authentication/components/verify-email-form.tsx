'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { OtpInput } from '@/components/ui/otp-input';
import { notify } from '@/components/ui/toast';
import { ROUTES } from '@/constants/routes';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { useSessionStore } from '@/stores/session-store';

import { AUTH_ERROR_CODES, loadAuthApi } from '../api';
import { classifyAuthError, metaString, type AuthFailure } from '../lib/errors';
import { AuthAlert, AuthAlertAction } from './auth-alert';
import { AuthFooterLink, AuthHeading, AuthNote, TextAction, TextLink } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert } from './failure-alert';

const CODE_LENGTH = 6;
/** A new code can be requested 60 seconds after each email. */
const RESEND_COOLDOWN_MS = 60_000;

type Problem = { kind: 'wrong' } | { kind: 'too-many' } | { kind: 'failure'; failure: AuthFailure };

/**
 * Verify email (design 10 · Verify email): Enter code, Code resent (toast), Verifying,
 * Wrong or expired code, Too many tries, Email verified.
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
  const resendSeconds = useCountdown(resendAt);
  /** A new code can be requested only once the countdown has finished. */
  const canResend = resendSeconds === 0;

  const email = candidate?.email ?? null;

  // The code boxes are disabled while verifying; put focus back in the first one afterwards.
  useEffect(() => {
    if (isVerifying || !problem) return;
    codeRef.current?.querySelector('input')?.focus();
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
        setProblem({ kind: 'too-many' });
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
        <AuthAlert tone="danger" title={t('Verify.wrongTitle')}>
          {t('Verify.wrongBody')}
        </AuthAlert>
      ) : null}
      {problem?.kind === 'too-many' ? (
        <AuthAlert
          tone="warning"
          title={t('Verify.tooManyTitle')}
          actions={
            <AuthAlertAction
              icon="mail"
              onClick={() => void resend()}
              disabled={isResending || !canResend}
            >
              {t('Verify.tooManyAction')}
            </AuthAlertAction>
          }
        >
          {t('Verify.tooManyBody')}
        </AuthAlert>
      ) : null}
      {problem?.kind === 'failure' ? <FailureAlert failure={problem.failure} /> : null}

      <form noValidate onSubmit={(event) => void verify(event)} className="flex flex-col gap-4">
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

      <div className="flex flex-col gap-1 rounded-lg border border-line bg-canvas px-4 py-3">
        <p className="text-body-sm font-medium text-fg">{t('Verify.laterTitle')}</p>
        <p className="text-body-sm text-fg-secondary">{t('Verify.laterBody')}</p>
        <TextLink href={ROUTES.home} className="self-start text-caption font-medium">
          {t('Verify.laterAction')}
        </TextLink>
      </div>

      <AuthFooterLink lead={t('Verify.wrongEmail')} href={ROUTES.signUp}>
        {t('Verify.changeEmail')}
      </AuthFooterLink>
    </AuthShell>
  );
}
