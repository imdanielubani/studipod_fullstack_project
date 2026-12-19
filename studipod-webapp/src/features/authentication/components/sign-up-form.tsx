'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { TOAST_DURATION_MS } from '@/components/ui/toast';
import { PasswordField, TextField } from '@/components/ui/text-field';
import { PLACEHOLDER_HREF, ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { AUTH_ERROR_CODES, loadAuthApi, type SsoProvider, type TwoStepChallenge } from '../api';
import { useSso } from '../hooks/use-sso';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { PASSWORD_MAX_LENGTH } from '../lib/password';
import { signUpSchema, type SignUpValues } from '../schemas/auth-schemas';
import { AuthDivider, AuthFooterLink, AuthHeading, AuthNote, TextLink } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';
import { PasswordRules } from './password-rules';
import { PasswordStrength } from './password-strength';
import { ProblemToast } from './problem-toast';
import { SsoButtons, SsoConnecting } from './sso-buttons';
import { TwoStepStep } from './two-step-step';

type Problem =
  | { kind: 'email-taken' }
  /** `provider` is set when the failure came from Google / Apple, so retry goes there. */
  | { kind: 'failure'; failure: AuthFailure; provider?: SsoProvider };

/**
 * Sign up (design 10 · Sign up): Default, Validation errors, Loading, Email already registered.
 * An email that already has an account shows a toast with Log in and Reset password; the
 * email field stays red until it is edited or the toast's time is up.
 */
export function SignUpForm() {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const setSession = useSessionStore((state) => state.setSession);
  const setSsoNotice = useSessionStore((state) => state.setSsoNotice);
  const [problem, setProblem] = useState<Problem | null>(null);
  /** Google / Apple found an account with two-step on: its code step comes next. */
  const [twoStep, setTwoStep] = useState<{
    challenge: TwoStepChallenge;
    provider: SsoProvider;
  } | null>(null);
  const clearEmailTaken = useCallback(
    () => setProblem((current) => (current?.kind === 'email-taken' ? null : current)),
    [],
  );

  const {
    register,
    handleSubmit,
    control,
    setFocus,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { firstName: '', lastName: '', email: '', password: '', acceptedTerms: false },
    reValidateMode: 'onChange',
  });
  const [password, firstName, lastName, email] = useWatch({
    control,
    name: ['password', 'firstName', 'lastName', 'email'],
  });

  // Fields are disabled during the request; return focus to the email that needs changing.
  useEffect(() => {
    if (!isSubmitting && problem?.kind === 'email-taken') setFocus('email');
  }, [problem, isSubmitting, setFocus]);

  useEffect(() => {
    if (problem?.kind !== 'email-taken') return;
    const timer = window.setTimeout(clearEmailTaken, TOAST_DURATION_MS.warning);
    return () => window.clearTimeout(timer);
  }, [problem, clearEmailTaken]);

  const sso = useSso({
    onSuccess: () => router.replace(ROUTES.onboarding),
    onProblem: (ssoProblem) => {
      if (ssoProblem.kind === 'two-step') {
        setTwoStep({ challenge: ssoProblem.challenge, provider: ssoProblem.provider });
      } else if (ssoProblem.kind === 'has-password') {
        setSsoNotice({ provider: ssoProblem.provider, email: ssoProblem.email });
        router.push(ROUTES.login);
      } else if (ssoProblem.kind === 'failure') {
        setProblem({ kind: 'failure', failure: ssoProblem.failure, provider: ssoProblem.provider });
      } else {
        setProblem({
          kind: 'failure',
          failure: {
            kind: 'code',
            code: AUTH_ERROR_CODES.ssoCancelled,
            meta: { provider: ssoProblem.provider },
          },
        });
      }
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setProblem(null);
    try {
      const api = await loadAuthApi();
      const session = await api.signUp({ ...values, acceptedTerms: true });
      setSession(session);
      router.replace(ROUTES.verifyEmail);
    } catch (error: unknown) {
      const failure = classifyAuthError(error);
      setProblem(
        failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.emailAlreadyRegistered
          ? { kind: 'email-taken' }
          : { kind: 'failure', failure },
      );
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
          setSession(session, twoStep.provider);
          router.replace(ROUTES.onboarding);
        }}
        onRestart={() => setTwoStep(null)}
      />
    );
  }

  const hasErrors = Object.keys(errors).length > 0;
  const disabled = isSubmitting;

  return (
    <AuthShell showMobileHeadline={!hasErrors}>
      <AuthHeading title={t('SignUp.title')} subtitle={t('SignUp.subtitle')} />

      {problem?.kind === 'email-taken' ? (
        <ProblemToast
          id="auth-email-taken"
          tone="warning"
          icon="user"
          title={t('SignUp.emailTakenTitle')}
          description={t('SignUp.emailTakenBody')}
          dismissLabel={t('Common.dismiss')}
          action={{ label: t('SignUp.emailTakenAction'), onClick: () => router.push(ROUTES.login) }}
          secondaryAction={{
            label: t('SignUp.emailTakenReset'),
            onClick: () => router.push(ROUTES.forgotPassword),
          }}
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
      <AuthDivider>{t('SignUp.divider')}</AuthDivider>

      <form
        method="post"
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-4"
      >
        <div className="flex gap-3">
          <TextField
            className="min-w-0 flex-1"
            label={t('SignUp.firstName')}
            placeholder={t('SignUp.firstName')}
            autoComplete="given-name"
            disabled={disabled}
            error={messageFor(errors.firstName?.message)}
            {...register('firstName')}
          />
          <TextField
            className="min-w-0 flex-1"
            label={t('SignUp.lastName')}
            placeholder={t('SignUp.lastName')}
            autoComplete="family-name"
            disabled={disabled}
            error={messageFor(errors.lastName?.message)}
            {...register('lastName')}
          />
        </div>
        <TextField
          label={t('Common.email')}
          placeholder={t('Common.emailPlaceholder')}
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          disabled={disabled}
          error={messageFor(errors.email?.message)}
          isInvalid={problem?.kind === 'email-taken'}
          {...register('email', { onChange: clearEmailTaken })}
        />
        <PasswordField
          label={t('Common.password')}
          showLabel={t('Common.show')}
          hideLabel={t('Common.hide')}
          placeholder={t('Common.newPasswordPlaceholder')}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          disabled={disabled}
          isInvalid={Boolean(errors.password)}
          error={messageFor(errors.password?.message)}
          aria-describedby="sign-up-password-rules"
          footer={
            <>
              <PasswordStrength password={password} context={[firstName, lastName, email]} />
              <PasswordRules
                id="sign-up-password-rules"
                password={password}
                showErrors={submitCount > 0 && Boolean(errors.password) && password.length > 0}
              />
            </>
          }
          {...register('password')}
        />
        <Checkbox
          disabled={disabled}
          error={messageFor(errors.acceptedTerms?.message)}
          label={t.rich('SignUp.terms', {
            terms: (chunks) => (
              <TextLink href={PLACEHOLDER_HREF} className="font-medium">
                {chunks}
              </TextLink>
            ),
            privacy: (chunks) => (
              <TextLink href={PLACEHOLDER_HREF} className="font-medium">
                {chunks}
              </TextLink>
            ),
          })}
          {...register('acceptedTerms')}
        />
        <Button
          type="submit"
          fullWidth
          isLoading={isSubmitting}
          loadingLabel={t('SignUp.submitting')}
        >
          {t('SignUp.submit')}
        </Button>
      </form>

      <AuthFooterLink lead={t('SignUp.haveAccount')} href={ROUTES.login}>
        {t('SignUp.logIn')}
      </AuthFooterLink>
      <AuthNote>{t('SignUp.ssoTerms')}</AuthNote>
    </AuthShell>
  );
}
