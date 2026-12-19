'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PasswordField, TextField } from '@/components/ui/text-field';
import { notify, TOAST_DURATION_MS } from '@/components/ui/toast';
import { afterLogInPath, LOGIN_REASONS, ROUTES } from '@/constants/routes';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { readRememberedEmail, useSessionStore, type SsoNotice } from '@/stores/session-store';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';
import { rememberReturnPath } from '@/features/onboarding/lib/return-path';

import {
  AUTH_ERROR_CODES,
  isTwoStepRequired,
  loadAuthApi,
  type Session,
  type SsoProvider,
  type TwoStepChallenge,
} from '../api';
import { useSso } from '../hooks/use-sso';
import { classifyAuthError, metaNumber, metaString, type AuthFailure } from '../lib/errors';
import { logInSchema, type LogInValues } from '../schemas/auth-schemas';
import { AuthDivider, AuthFooterLink, AuthHeading, TextLink } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';
import { ProblemToast } from './problem-toast';
import { SsoButtons, SsoConnecting } from './sso-buttons';
import { TwoStepStep } from './two-step-step';

type Problem =
  | { kind: 'wrong'; attemptsRemaining: number | null }
  | { kind: 'locked'; lockedUntil: number; minutes: number }
  | { kind: 'has-password'; notice: SsoNotice }
  /** `provider` is set when the failure came from Google / Apple, so retry goes there. */
  | { kind: 'failure'; failure: AuthFailure; provider?: SsoProvider };

type LogInFormProps = {
  reason: string | null;
  next: string | null;
};

const LOGGED_OUT_TOAST_ID = 'logged-out';
const SESSION_EXPIRED_TOAST_ID = 'session-expired';

/** Whole minutes from now until `at` (ms), at least 1: how long logging in is paused. */
function wholeMinutesUntil(at: number): number {
  return Math.max(1, Math.ceil((at - Date.now()) / 60_000));
}

/**
 * A closed account reopened by logging in shows "Welcome back" first. Onboarding still to
 * finish comes before the requested page, which is kept for when it is done.
 */
function pathAfterLogIn(session: Session, next: string | null): Route {
  if (!session.candidate.onboardingCompleted) rememberReturnPath(session.candidate.id, next);
  return session.accountRestored ? ROUTES.accountRestored : afterLogInPath(session.candidate, next);
}

/**
 * Log in (design 10 · Log in): Default, Loading, Wrong email or password, Too many attempts,
 * No connection, Session expired, After logging out, and the provider states.
 *
 * Problems show as toasts that leave on their own. After a wrong email or password the two
 * fields stay red until the candidate edits one or the toast's time is up.
 */
export function LogInForm({ reason, next }: LogInFormProps) {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const { lastEmail, ssoNotice, setSession, setSsoNotice } = useSessionStore();
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const [initialNotice] = useState(ssoNotice);
  /** The code step, after a right password (or Google / Apple) with two-step on. */
  const [twoStep, setTwoStep] = useState<{
    challenge: TwoStepChallenge;
    provider?: SsoProvider;
  } | null>(null);
  const [problem, setProblem] = useState<Problem | null>(() =>
    initialNotice ? { kind: 'has-password', notice: initialNotice } : null,
  );
  const isSessionExpired = reason === LOGIN_REASONS.sessionExpired;
  const prefillEmail = initialNotice?.email ?? (isSessionExpired ? lastEmail : null) ?? '';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LogInValues>({
    resolver: zodResolver(logInSchema),
    defaultValues: { email: prefillEmail, password: '', remember: true },
    reValidateMode: 'onChange',
  });
  // Editing either field after a wrong email or password clears the red outlines.
  const clearWrong = useCallback(
    () => setProblem((current) => (current?.kind === 'wrong' ? null : current)),
    [],
  );
  const { ref: passwordRegisterRef, ...passwordField } = register('password', {
    onChange: clearWrong,
  });

  const lockedUntil = problem?.kind === 'locked' ? problem.lockedUntil : null;
  const lockSeconds = useCountdown(lockedUntil);
  // null = first render after locking, before the countdown's first tick: still locked.
  const isLocked = lockedUntil !== null && (lockSeconds === null || lockSeconds > 0);

  // One-time effects on arrival: clear a consumed provider notice, confirm a log-out, and
  // put the cursor in the password field when the email is already known.
  useEffect(() => {
    if (initialNotice) setSsoNotice(null);
    if (reason === LOGIN_REASONS.signedOut) {
      notify.success({
        id: LOGGED_OUT_TOAST_ID,
        title: t('LogIn.loggedOutTitle'),
        description: t('LogIn.loggedOutBody'),
        dismissLabel: t('Common.dismiss'),
      });
      router.replace(ROUTES.login);
    }
    if (isSessionExpired && !initialNotice) {
      notify.info({
        id: SESSION_EXPIRED_TOAST_ID,
        title: t('LogIn.expiredTitle'),
        description: t('LogIn.expiredBody'),
        dismissLabel: t('Common.dismiss'),
      });
    }
    // After a reload the in-memory email is gone; this tab still remembers it.
    const remembered = !prefillEmail && isSessionExpired ? readRememberedEmail() : null;
    if (remembered) setValue('email', remembered);
    if (prefillEmail || remembered) focusWithoutKeyboard(passwordRef.current);
    // Runs once per arrival on the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inputs are disabled while a request runs, so focus falls to the page; put it back in
  // the password field once the request has failed and the form is usable again.
  useEffect(() => {
    if (isSubmitting || !problem || problem.kind === 'locked') return;
    focusWithoutKeyboard(passwordRef.current);
  }, [problem, isSubmitting]);

  // The red outlines leave with the "Wrong email or password" toast.
  useEffect(() => {
    if (problem?.kind !== 'wrong') return;
    const timer = window.setTimeout(clearWrong, TOAST_DURATION_MS.danger);
    return () => window.clearTimeout(timer);
  }, [problem, clearWrong]);

  const sso = useSso({
    onSuccess: (session) => router.replace(pathAfterLogIn(session, next)),
    onProblem: (ssoProblem) => {
      if (ssoProblem.kind === 'two-step') {
        setTwoStep({ challenge: ssoProblem.challenge, provider: ssoProblem.provider });
      } else if (ssoProblem.kind === 'has-password') {
        setProblem({ kind: 'has-password', notice: ssoProblem });
        setValue('email', ssoProblem.email);
        setValue('password', '');
        requestAnimationFrame(() => focusWithoutKeyboard(passwordRef.current));
      } else if (ssoProblem.kind === 'closed') {
        setProblem({
          kind: 'failure',
          failure: {
            kind: 'code',
            code: AUTH_ERROR_CODES.ssoCancelled,
            meta: { provider: ssoProblem.provider },
          },
        });
      } else {
        setProblem({ kind: 'failure', failure: ssoProblem.failure, provider: ssoProblem.provider });
      }
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setProblem(null);
    try {
      const api = await loadAuthApi();
      const session = await api.logIn(values);
      setSession(session);
      router.replace(pathAfterLogIn(session, next));
    } catch (error: unknown) {
      if (isTwoStepRequired(error)) {
        setTwoStep({ challenge: error.challenge });
        return;
      }
      const failure = classifyAuthError(error);
      if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.invalidCredentials) {
        setProblem({
          kind: 'wrong',
          attemptsRemaining: metaNumber(failure.meta, 'attemptsRemaining'),
        });
      } else if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountLocked) {
        const until = Date.parse(metaString(failure.meta, 'lockedUntil') ?? '');
        setProblem(
          Number.isNaN(until)
            ? { kind: 'failure', failure: { kind: 'server' } }
            : {
                kind: 'locked',
                lockedUntil: until,
                minutes: wholeMinutesUntil(until),
              },
        );
      } else {
        setProblem({ kind: 'failure', failure });
      }
    }
  });

  if (sso.connecting) {
    return (
      <AuthShell centreOnMobile>
        <SsoConnecting provider={sso.connecting} onCancel={sso.cancel} />
      </AuthShell>
    );
  }

  if (twoStep) {
    return (
      <TwoStepStep
        challenge={twoStep.challenge}
        onVerified={(session) => {
          // Remembered so onboarding can say "Signed in with Google".
          setSession(session, twoStep.provider);
          router.replace(pathAfterLogIn(session, next));
        }}
        onRestart={() => {
          setTwoStep(null);
          setValue('password', '');
        }}
      />
    );
  }

  const disabled = isSubmitting || isLocked;
  const credentialsInvalid = problem?.kind === 'wrong';

  return (
    <AuthShell>
      <AuthHeading title={t('LogIn.title')} subtitle={t('LogIn.subtitle')} />

      {problem?.kind === 'has-password' ? (
        <ProblemToast
          id="auth-has-password"
          tone="info"
          title={t('Sso.hasPasswordTitle')}
          description={t('Sso.hasPasswordBody', {
            email: problem.notice.email,
            provider: t(`Sso.${problem.notice.provider}`),
          })}
          dismissLabel={t('Common.dismiss')}
        />
      ) : null}
      {problem?.kind === 'failure' ? (
        <FailureAlert
          failure={problem.failure}
          provider={problem.provider}
          onRetry={() => {
            const provider = problem.provider;
            if (provider) sso.start(provider);
            else void onSubmit();
          }}
        />
      ) : null}

      <SsoButtons onSelect={sso.start} disabled={disabled} />
      <AuthDivider>{t('LogIn.divider')}</AuthDivider>

      <form
        method="post"
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-4"
      >
        {problem?.kind === 'wrong' ? (
          <ProblemToast
            id="auth-wrong-credentials"
            tone="danger"
            title={t('LogIn.wrongTitle')}
            description={
              problem.attemptsRemaining === null
                ? t('LogIn.wrongBodyNoCount')
                : t('LogIn.wrongBody', { count: problem.attemptsRemaining })
            }
            dismissLabel={t('Common.dismiss')}
          />
        ) : null}
        {/* The button counts down the wait; the toast says why and offers a reset. */}
        {isLocked && problem?.kind === 'locked' ? (
          <ProblemToast
            id="auth-locked"
            tone="warning"
            title={t('LogIn.lockedTitle')}
            description={t('LogIn.lockedBody', { minutes: problem.minutes })}
            dismissLabel={t('Common.dismiss')}
            action={{
              label: t('LogIn.lockedAction'),
              onClick: () => router.push(ROUTES.forgotPassword),
            }}
          />
        ) : null}
        <TextField
          label={t('Common.email')}
          placeholder={t('Common.emailPlaceholder')}
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          disabled={disabled}
          error={messageFor(errors.email?.message)}
          isInvalid={credentialsInvalid}
          {...register('email', { onChange: clearWrong })}
        />
        <PasswordField
          label={t('Common.password')}
          showLabel={t('Common.show')}
          hideLabel={t('Common.hide')}
          placeholder={t('Common.passwordPlaceholder')}
          autoComplete="current-password"
          disabled={disabled}
          error={messageFor(errors.password?.message)}
          isInvalid={credentialsInvalid}
          {...passwordField}
          ref={(node) => {
            passwordRegisterRef(node);
            passwordRef.current = node;
          }}
        />
        {/* Under the password: stay logged in on the left, the way to reset it on the right. */}
        <div className="flex items-start justify-between gap-3">
          <Checkbox
            label={t('LogIn.keepLoggedIn')}
            disabled={disabled}
            className="w-auto"
            {...register('remember')}
          />
          {isSubmitting ? (
            <span className="shrink-0 text-body-sm font-medium text-fg-disabled">
              {t('LogIn.forgotPassword')}
            </span>
          ) : (
            <TextLink href={ROUTES.forgotPassword} className="shrink-0 text-body-sm font-medium">
              {t('LogIn.forgotPassword')}
            </TextLink>
          )}
        </div>
        {isLocked ? (
          <Button type="submit" fullWidth disabled>
            {lockSeconds === null
              ? t('LogIn.submit')
              : t('LogIn.lockedButton', { time: formatMinutesSeconds(lockSeconds) })}
          </Button>
        ) : (
          <Button
            type="submit"
            fullWidth
            isLoading={isSubmitting}
            loadingLabel={t('LogIn.submitting')}
          >
            {t('LogIn.submit')}
          </Button>
        )}
      </form>

      <AuthFooterLink lead={t('LogIn.newHere')} href={ROUTES.signUp}>
        {t('LogIn.createAccount')}
      </AuthFooterLink>
    </AuthShell>
  );
}
