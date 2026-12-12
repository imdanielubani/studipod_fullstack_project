'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { IconBadge } from '@/components/ui/icon-badge';
import { PasswordField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { ROUTES } from '@/constants/routes';

import { AUTH_ERROR_CODES, loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { PASSWORD_MAX_LENGTH } from '../lib/password';
import { resetPasswordSchema, type ResetPasswordValues } from '../schemas/auth-schemas';
import { AuthBackLink, AuthHeading } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';
import { PasswordRules } from './password-rules';
import { PasswordStrength } from './password-strength';

type LinkState =
  | { kind: 'checking' }
  | { kind: 'valid'; email: string }
  | { kind: 'expired' }
  | { kind: 'failure'; failure: AuthFailure };

const isLinkInvalid = (failure: AuthFailure) =>
  failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.resetLinkInvalid;

/**
 * Reset password (design 10 · Reset password): Default, Errors, Updating, Link expired,
 * Password updated. The link is checked first so an expired link never shows the form.
 */
export function ResetPasswordForm({ token }: { token: string | null }) {
  const t = useTranslations('Auth');
  const router = useRouter();
  const [submitFailure, setSubmitFailure] = useState<AuthFailure | null>(null);
  const [linkExpiredOnSubmit, setLinkExpiredOnSubmit] = useState(false);
  const [updated, setUpdated] = useState<{ loggedOutOthers: boolean } | null>(null);

  // The link is checked once; never cached beyond this screen and never retried
  // automatically (an expired link stays expired).
  const tokenCheck = useQuery({
    queryKey: ['auth', 'reset-token', token],
    queryFn: async () => (await loadAuthApi()).validateResetToken({ token: token ?? '' }),
    enabled: Boolean(token),
    retry: false,
    gcTime: 0,
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  });

  const link = ((): LinkState => {
    if (!token || linkExpiredOnSubmit) return { kind: 'expired' };
    if (tokenCheck.isPending || tokenCheck.isFetching) return { kind: 'checking' };
    if (tokenCheck.isError) {
      const failure = classifyAuthError(tokenCheck.error);
      return isLinkInvalid(failure) ? { kind: 'expired' } : { kind: 'failure', failure };
    }
    return { kind: 'valid', email: tokenCheck.data.email };
  })();

  if (updated) {
    return (
      <AuthShell>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/check-32-success.svg" size="lg" tone="success" />}
          title={t('Reset.updatedTitle')}
          subtitle={
            updated.loggedOutOthers ? t('Reset.updatedBody') : t('Reset.updatedBodyKeptDevices')
          }
        />
        <Button fullWidth onClick={() => router.push(ROUTES.login)}>
          {t('Reset.logIn')}
        </Button>
      </AuthShell>
    );
  }

  if (link.kind === 'expired') {
    return (
      <AuthShell>
        <AuthBackLink href={ROUTES.login}>{t('Common.backToLogIn')}</AuthBackLink>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/clock-28-warning.svg" size="md" tone="warning" />}
          title={t('Reset.expiredTitle')}
          subtitle={t('Reset.expiredBody')}
        />
        <Button fullWidth onClick={() => router.push(ROUTES.forgotPassword)}>
          {t('Reset.sendNewLink')}
        </Button>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <AuthBackLink href={ROUTES.login}>{t('Common.backToLogIn')}</AuthBackLink>
      <AuthHeading
        title={t('Reset.title')}
        subtitle={
          link.kind === 'valid'
            ? t('Reset.subtitle', { email: link.email })
            : t('Reset.subtitleNoEmail')
        }
      />
      {link.kind === 'failure' ? (
        <FailureAlert failure={link.failure} onRetry={() => void tokenCheck.refetch()} />
      ) : null}
      {link.kind === 'checking' ? (
        <p role="status" className="text-body-md text-fg-tertiary">
          {t('Reset.checking')}
        </p>
      ) : null}
      {link.kind === 'valid' && token ? (
        <ResetFields
          token={token}
          email={link.email}
          failure={submitFailure}
          onFailure={(failure) => {
            if (isLinkInvalid(failure)) setLinkExpiredOnSubmit(true);
            else setSubmitFailure(failure);
          }}
          onUpdated={(loggedOutOthers) => {
            notify.success({
              id: 'password-updated',
              title: t('Reset.toastTitle'),
              description: t('Reset.toastBody'),
              dismissLabel: t('Common.dismiss'),
            });
            setUpdated({ loggedOutOthers });
          }}
          onRetryFailure={() => setSubmitFailure(null)}
        />
      ) : null}
    </AuthShell>
  );
}

type ResetFieldsProps = {
  token: string;
  /** Account the link belongs to; a password built from it rates lower. */
  email: string;
  failure: AuthFailure | null;
  onFailure: (failure: AuthFailure) => void;
  onUpdated: (loggedOutOthers: boolean) => void;
  onRetryFailure: () => void;
};

function ResetFields({
  token,
  email,
  failure,
  onFailure,
  onUpdated,
  onRetryFailure,
}: ResetFieldsProps) {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const {
    register,
    handleSubmit,
    control,
    setFocus,
    formState: { errors, isSubmitting, submitCount },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { password: '', confirmPassword: '', logOutOtherDevices: true },
    reValidateMode: 'onChange',
  });
  const password = useWatch({ control, name: 'password' });

  // Fields are disabled while updating; return focus to the form if the update failed.
  useEffect(() => {
    if (!isSubmitting && failure) setFocus('password');
  }, [failure, isSubmitting, setFocus]);

  const onSubmit = handleSubmit(async ({ password: newPassword, logOutOtherDevices }) => {
    onRetryFailure();
    try {
      const api = await loadAuthApi();
      await api.resetPassword({ token, password: newPassword, logOutOtherDevices });
      onUpdated(logOutOtherDevices);
    } catch (error: unknown) {
      onFailure(classifyAuthError(error));
    }
  });

  return (
    <>
      {failure ? <FailureAlert failure={failure} onRetry={() => void onSubmit()} /> : null}
      <form
        method="post"
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-4"
      >
        <PasswordField
          label={t('Reset.newPassword')}
          showLabel={t('Common.show')}
          hideLabel={t('Common.hide')}
          placeholder={t('Common.newPasswordPlaceholder')}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          disabled={isSubmitting}
          isInvalid={Boolean(errors.password)}
          error={messageFor(errors.password?.message)}
          aria-describedby="reset-password-rules"
          footer={
            <>
              <PasswordStrength password={password} context={[email]} />
              <PasswordRules
                id="reset-password-rules"
                password={password}
                showErrors={submitCount > 0 && Boolean(errors.password) && password.length > 0}
              />
            </>
          }
          // Re-check "Passwords don’t match" when the new password changes.
          {...register('password', { deps: ['confirmPassword'] })}
        />
        <PasswordField
          label={t('Reset.confirmPassword')}
          showLabel={t('Common.show')}
          hideLabel={t('Common.hide')}
          placeholder={t('Reset.confirmPlaceholder')}
          autoComplete="new-password"
          maxLength={PASSWORD_MAX_LENGTH}
          disabled={isSubmitting}
          error={messageFor(errors.confirmPassword?.message)}
          {...register('confirmPassword')}
        />
        <Checkbox
          label={t('Reset.logOutOthers')}
          disabled={isSubmitting}
          {...register('logOutOtherDevices')}
        />
        <Button
          type="submit"
          fullWidth
          isLoading={isSubmitting}
          loadingLabel={t('Reset.submitting')}
        >
          {t('Reset.submit')}
        </Button>
      </form>
    </>
  );
}
