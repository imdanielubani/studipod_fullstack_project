'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { OtpInput } from '@/components/ui/otp-input';
import { TextField } from '@/components/ui/text-field';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { AUTH_ERROR_CODES, loadAuthApi, type Session, type TwoStepChallenge } from '../api';
import { classifyAuthError, metaNumber, metaString, type AuthFailure } from '../lib/errors';
import { AuthHeading, AuthNote, TextAction } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert } from './failure-alert';
import { ProblemToast } from './problem-toast';

const CODE_LENGTH = 6;

type Mode = 'code' | 'recovery';

type Problem =
  | { kind: 'wrong'; attemptsRemaining: number | null }
  | { kind: 'locked'; lockedUntil: number; minutes: number }
  | { kind: 'expired' }
  | { kind: 'failure'; failure: AuthFailure };

type TwoStepStepProps = {
  challenge: TwoStepChallenge;
  /** The session started: continue as after any log in. */
  onVerified: (session: Session) => void;
  /** Back to the log-in form (the challenge expired, or the person chose to). */
  onRestart: () => void;
};

/** Whole minutes from now until `at` (ms), at least 1. */
function wholeMinutesUntil(at: number): number {
  return Math.max(1, Math.ceil((at - Date.now()) / 60_000));
}

function problemFrom(error: unknown): Problem {
  const failure = classifyAuthError(error);
  if (failure.kind !== 'code') return { kind: 'failure', failure };
  if (failure.code === AUTH_ERROR_CODES.twoStepCodeIncorrect) {
    return { kind: 'wrong', attemptsRemaining: metaNumber(failure.meta, 'attemptsRemaining') };
  }
  if (failure.code === AUTH_ERROR_CODES.twoStepChallengeInvalid) return { kind: 'expired' };
  if (failure.code === AUTH_ERROR_CODES.accountLocked) {
    const until = Date.parse(metaString(failure.meta, 'lockedUntil') ?? '');
    return Number.isNaN(until)
      ? { kind: 'failure', failure: { kind: 'server' } }
      : { kind: 'locked', lockedUntil: until, minutes: wholeMinutesUntil(until) };
  }
  return { kind: 'failure', failure };
}

/**
 * The code step of logging in, after the password (or Google or Apple) when two-step
 * verification is on: the 6-digit code from the authenticator app, or a recovery code. Paste
 * fills every cell; the cursor goes to the first cell only where there is no on-screen
 * keyboard to raise.
 */
export function TwoStepStep({ challenge, onVerified, onRestart }: TwoStepStepProps) {
  const t = useTranslations('Auth');
  const labelId = useId();
  const recoveryRef = useRef<HTMLInputElement | null>(null);
  const [mode, setMode] = useState<Mode>('code');
  const [code, setCode] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const lockedUntil = problem?.kind === 'locked' ? problem.lockedUntil : null;
  const lockSeconds = useCountdown(lockedUntil);
  const isLocked = lockedUntil !== null && (lockSeconds === null || lockSeconds > 0);

  // Switching to the recovery code puts the cursor there (never raising a keyboard by itself).
  useEffect(() => {
    if (mode === 'recovery') focusWithoutKeyboard(recoveryRef.current);
  }, [mode]);

  const canSubmit =
    !isLocked && (mode === 'code' ? code.length === CODE_LENGTH : recoveryCode.trim().length > 0);

  const verify = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!canSubmit || isVerifying) return;
    setIsVerifying(true);
    setProblem(null);
    try {
      const api = await loadAuthApi();
      const session = await api.verifyTwoStep(
        mode === 'code'
          ? { challengeToken: challenge.challengeToken, code }
          : { challengeToken: challenge.challengeToken, recoveryCode: recoveryCode.trim() },
      );
      onVerified(session);
    } catch (error: unknown) {
      const next = problemFrom(error);
      setProblem(next);
      if (next.kind === 'wrong') {
        setCode('');
        setRecoveryCode('');
      }
    } finally {
      setIsVerifying(false);
    }
  };

  const switchMode = () => {
    setMode((current) => (current === 'code' ? 'recovery' : 'code'));
    setProblem((current) => (current?.kind === 'wrong' ? null : current));
  };

  if (problem?.kind === 'expired') {
    return (
      <AuthShell>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/clock-28-warning.svg" size="md" tone="warning" />}
          title={t('TwoStep.expiredTitle')}
          subtitle={t('TwoStep.expiredBody')}
        />
        <Button fullWidth onClick={onRestart}>
          {t('TwoStep.logInAgain')}
        </Button>
      </AuthShell>
    );
  }

  const isRecovery = mode === 'recovery';
  const isWrong = problem?.kind === 'wrong';

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/lock-28-brand.svg" size="md" tone="brand" />}
        title={t('TwoStep.title')}
        subtitle={isRecovery ? t('TwoStep.recoverySubtitle') : t('TwoStep.subtitle')}
      />

      {isWrong ? (
        <ProblemToast
          id="auth-two-step-wrong"
          tone="danger"
          title={isRecovery ? t('TwoStep.wrongRecoveryTitle') : t('TwoStep.wrongTitle')}
          description={
            problem.attemptsRemaining === null
              ? t('TwoStep.wrongBodyNoCount')
              : isRecovery
                ? t('TwoStep.wrongRecoveryBody', { count: problem.attemptsRemaining })
                : t('TwoStep.wrongBody', { count: problem.attemptsRemaining })
          }
          dismissLabel={t('Common.dismiss')}
        />
      ) : null}
      {isLocked && problem?.kind === 'locked' ? (
        <ProblemToast
          id="auth-two-step-locked"
          tone="warning"
          title={t('TwoStep.lockedTitle')}
          description={t('TwoStep.lockedBody', { minutes: problem.minutes })}
          dismissLabel={t('Common.dismiss')}
        />
      ) : null}
      {problem?.kind === 'failure' ? (
        <FailureAlert failure={problem.failure} onRetry={() => void verify()} />
      ) : null}

      <form
        method="post"
        noValidate
        onSubmit={(event) => void verify(event)}
        className="flex flex-col gap-4"
      >
        {isRecovery ? (
          <div key="recovery" className="animate-enter">
            <TextField
              label={t('TwoStep.recoveryLabel')}
              placeholder={t('TwoStep.recoveryPlaceholder')}
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={recoveryCode}
              onChange={(event) => {
                setRecoveryCode(event.target.value);
                if (isWrong) setProblem(null);
              }}
              isInvalid={isWrong}
              disabled={isVerifying || isLocked}
              ref={recoveryRef}
              className="[&_input]:font-mono"
            />
          </div>
        ) : (
          <div key="code" className="flex animate-enter flex-col gap-2">
            <p id={labelId} className="text-body-sm font-medium text-fg">
              {t('TwoStep.codeLabel')}
            </p>
            <OtpInput
              value={code}
              onChange={(value) => {
                setCode(value);
                if (isWrong) setProblem(null);
              }}
              labelledBy={labelId}
              isInvalid={isWrong}
              disabled={isVerifying || isLocked}
              autoFocus
              cellLabel={(index, length) => t('TwoStep.digit', { index, length })}
            />
          </div>
        )}

        {isLocked ? (
          <Button type="submit" fullWidth disabled>
            {lockSeconds === null
              ? t('TwoStep.submit')
              : t('TwoStep.lockedButton', { time: formatMinutesSeconds(lockSeconds) })}
          </Button>
        ) : (
          <Button
            type="submit"
            fullWidth
            disabled={!canSubmit}
            isLoading={isVerifying}
            loadingLabel={t('TwoStep.submitting')}
          >
            {t('TwoStep.submit')}
          </Button>
        )}
      </form>

      <p className="flex flex-wrap justify-center gap-1 text-body-sm">
        <TextAction onClick={switchMode} disabled={isVerifying}>
          {isRecovery ? t('TwoStep.useApp') : t('TwoStep.useRecovery')}
        </TextAction>
      </p>
      {isRecovery ? <AuthNote>{t('TwoStep.lostBoth')}</AuthNote> : null}
      <p className="flex justify-center text-body-sm">
        <TextAction onClick={onRestart} disabled={isVerifying}>
          {t('TwoStep.back')}
        </TextAction>
      </p>
    </AuthShell>
  );
}
