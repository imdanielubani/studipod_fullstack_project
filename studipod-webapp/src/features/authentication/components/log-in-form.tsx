'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PasswordField, TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { afterLogInPath, LOGIN_REASONS, ROUTES } from '@/constants/routes';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { useSessionStore, type SsoNotice } from '@/stores/session-store';

import { AUTH_ERROR_CODES, loadAuthApi, type Session, type SsoProvider } from '../api';
import { useSso } from '../hooks/use-sso';
import { classifyAuthError, metaNumber, metaString, type AuthFailure } from '../lib/errors';
import { logInSchema, type LogInValues } from '../schemas/auth-schemas';
import { AuthAlert, AuthAlertAction } from './auth-alert';
import { AuthDivider, AuthFooterLink, AuthHeading, TextLink } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';
import { SsoButtons, SsoConnecting } from './sso-buttons';

type Problem =
  | { kind: 'wrong'; attemptsRemaining: number | null }
  | { kind: 'locked'; lockedUntil: number }
  | { kind: 'has-password'; notice: SsoNotice }
  /** `provider` is set when the failure came from Google / Apple, so retry goes there. */
  | { kind: 'failure'; failure: AuthFailure; provider?: SsoProvider };

type LogInFormProps = {
  reason: string | null;
  next: string | null;
};

const LOGGED_OUT_TOAST_ID = 'logged-out';

/** A closed account reopened by logging in shows "Welcome back" first. */
function pathAfterLogIn(session: Session, next: string | null): Route {
  return session.accountRestored ? ROUTES.accountRestored : afterLogInPath(session.candidate, next);
}

/**
 * Log in (design 10 · Log in): Default, Loading, Wrong email or password, Too many attempts,
 * No connection, Session expired, After logging out (toast), and the provider states.
 */
export function LogInForm({ reason, next }: LogInFormProps) {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const { lastEmail, ssoNotice, setSession, setSsoNotice } = useSessionStore();
  const passwordRef = useRef<HTMLInputElement | null>(null);

  const [initialNotice] = useState(ssoNotice);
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
  const { ref: passwordRegisterRef, ...passwordField } = register('password');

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
    if (prefillEmail) passwordRef.current?.focus();
    // Runs once per arrival on the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Inputs are disabled while a request runs, so focus falls to the page; put it back in
  // the password field once the request has failed and the form is usable again.
  useEffect(() => {
    if (isSubmitting || !problem || problem.kind === 'locked') return;
    passwordRef.current?.focus();
  }, [problem, isSubmitting]);

  const sso = useSso({
    onSuccess: (session) => router.replace(pathAfterLogIn(session, next)),
    onProblem: (ssoProblem) => {
      if (ssoProblem.kind === 'has-password') {
        setProblem({ kind: 'has-password', notice: ssoProblem });
        setValue('email', ssoProblem.email);
        setValue('password', '');
        requestAnimationFrame(() => passwordRef.current?.focus());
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
            : { kind: 'locked', lockedUntil: until },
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

  const disabled = isSubmitting || isLocked;
  const credentialsInvalid = problem?.kind === 'wrong';

  return (
    <AuthShell>
      <AuthHeading title={t('LogIn.title')} subtitle={t('LogIn.subtitle')} />

      {problem?.kind === 'wrong' ? (
        <AuthAlert tone="danger" title={t('LogIn.wrongTitle')}>
          {problem.attemptsRemaining === null
            ? t('LogIn.wrongBodyNoCount')
            : t('LogIn.wrongBody', { count: problem.attemptsRemaining })}
        </AuthAlert>
      ) : null}
      {isLocked ? (
        <AuthAlert
          tone="warning"
          title={t('LogIn.lockedTitle')}
          actions={
            <AuthAlertAction href={ROUTES.forgotPassword}>
              {t('LogIn.lockedAction')}
            </AuthAlertAction>
          }
        >
          {t('LogIn.lockedBody')}
        </AuthAlert>
      ) : null}
      {problem?.kind === 'has-password' ? (
        <AuthAlert tone="info" title={t('Sso.hasPasswordTitle')}>
          {t('Sso.hasPasswordBody', {
            email: problem.notice.email,
            provider: t(`Sso.${problem.notice.provider}`),
          })}
        </AuthAlert>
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
      {isSessionExpired && !problem ? (
        <AuthAlert tone="info" icon="clock" title={t('LogIn.expiredTitle')}>
          {t('LogIn.expiredBody')}
        </AuthAlert>
      ) : null}

      <SsoButtons onSelect={sso.start} disabled={disabled} />
      <AuthDivider>{t('LogIn.divider')}</AuthDivider>

      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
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
          {...register('email')}
        />
        <PasswordField
          label={t('Common.password')}
          labelAside={
            disabled ? (
              <span className="text-caption font-medium text-fg-disabled">
                {t('LogIn.forgotPassword')}
              </span>
            ) : (
              <TextLink href={ROUTES.forgotPassword} className="text-caption font-medium">
                {t('LogIn.forgotPassword')}
              </TextLink>
            )
          }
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
        <Checkbox label={t('LogIn.keepLoggedIn')} disabled={disabled} {...register('remember')} />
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
