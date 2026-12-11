'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Alert, AlertAction } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { PasswordField, TextField } from '@/components/ui/text-field';
import { PLACEHOLDER_HREF, ROUTES } from '@/constants/routes';
import { useSessionStore } from '@/stores/session-store';

import { AUTH_ERROR_CODES, loadAuthApi, type SsoProvider } from '../api';
import { useSso } from '../hooks/use-sso';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { PASSWORD_MAX_LENGTH } from '../lib/password';
import { signUpSchema, type SignUpValues } from '../schemas/auth-schemas';
import { AuthDivider, AuthFooterLink, AuthHeading, AuthNote, TextLink } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';
import { PasswordRules } from './password-rules';
import { PasswordStrength } from './password-strength';
import { SsoButtons, SsoConnecting } from './sso-buttons';

type Problem =
  | { kind: 'email-taken' }
  /** `provider` is set when the failure came from Google / Apple, so retry goes there. */
  | { kind: 'failure'; failure: AuthFailure; provider?: SsoProvider };

/** Sign up (design 10 · Sign up): Default, Validation errors, Loading, Email already registered. */
export function SignUpForm() {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const setSession = useSessionStore((state) => state.setSession);
  const setSsoNotice = useSessionStore((state) => state.setSsoNotice);
  const [problem, setProblem] = useState<Problem | null>(null);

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

  const sso = useSso({
    onSuccess: () => router.replace(ROUTES.onboarding),
    onProblem: (ssoProblem) => {
      if (ssoProblem.kind === 'has-password') {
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

  const hasErrors = Object.keys(errors).length > 0;
  const disabled = isSubmitting;

  return (
    <AuthShell showMobileHeadline={!hasErrors}>
      <AuthHeading title={t('SignUp.title')} subtitle={t('SignUp.subtitle')} />

      {problem?.kind === 'email-taken' ? (
        <Alert
          tone="warning"
          icon="user"
          title={t('SignUp.emailTakenTitle')}
          actions={
            <>
              <AlertAction href={ROUTES.login}>{t('SignUp.emailTakenAction')}</AlertAction>
              <AlertAction href={ROUTES.forgotPassword}>{t('SignUp.emailTakenReset')}</AlertAction>
            </>
          }
        >
          {t('SignUp.emailTakenBody')}
        </Alert>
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

      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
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
          {...register('email')}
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
