'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { IconBadge } from '@/components/ui/icon-badge';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { ROUTES } from '@/constants/routes';

import { loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../schemas/auth-schemas';
import { AuthFooterLink, AuthHeading, AuthNote, TextAction } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, useMessageKey } from './failure-alert';

/**
 * Forgot password (design 10 · Forgot password): Default, Invalid email, Sending,
 * Couldn’t send, Link sent. The confirmation is the same whether or not the email has an
 * account, so the screen never reveals who is registered.
 */
export function ForgotPasswordForm() {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
    reValidateMode: 'onChange',
  });

  // The field is disabled while sending; return focus to it if sending failed.
  useEffect(() => {
    if (!isSubmitting && failure && !sentTo) setFocus('email');
  }, [failure, isSubmitting, sentTo, setFocus]);

  const send = async (email: string) => {
    const api = await loadAuthApi();
    await api.requestPasswordReset({ email });
    notify.success({
      id: 'reset-link-sent',
      title: t('Forgot.toastTitle'),
      description: t('Forgot.toastBody'),
      dismissLabel: t('Common.dismiss'),
    });
  };

  const onSubmit = handleSubmit(async ({ email }) => {
    setFailure(null);
    try {
      await send(email);
      setSentTo(email);
    } catch (error: unknown) {
      setFailure(classifyAuthError(error));
    }
  });

  if (sentTo) {
    return (
      <AuthShell>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/mail-28-brand.svg" size="md" tone="brand" />}
          title={t('Forgot.sentTitle')}
          subtitle={t('Forgot.sentBody', { email: sentTo })}
        />
        {failure ? <FailureAlert failure={failure} /> : null}
        <Button fullWidth onClick={() => router.push(ROUTES.login)}>
          {t('Common.backToLogIn')}
        </Button>
        <p className="flex flex-wrap justify-center gap-1 text-body-sm">
          <span className="text-fg-secondary">{t('Forgot.sendAgainLead')}</span>
          <TextAction
            disabled={isResending}
            onClick={() => {
              setIsResending(true);
              setFailure(null);
              send(sentTo)
                .catch((error: unknown) => setFailure(classifyAuthError(error)))
                .finally(() => setIsResending(false));
            }}
          >
            {t('Forgot.sendAgain')}
          </TextAction>
        </p>
      </AuthShell>
    );
  }

  const retry = () => void onSubmit();

  return (
    <AuthShell>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/lock-28-brand.svg" size="md" tone="brand" />}
        title={t('Forgot.title')}
        subtitle={t('Forgot.subtitle')}
      />

      {failure?.kind === 'server' ? (
        <Alert
          tone="danger"
          title={t('Forgot.failedTitle')}
          action={<TextAction onClick={retry}>{t('Common.tryAgainLink')}</TextAction>}
        >
          {t('Common.serverBody')}
        </Alert>
      ) : failure ? (
        <FailureAlert failure={failure} onRetry={retry} />
      ) : null}

      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <TextField
          label={t('Common.email')}
          placeholder={t('Common.emailPlaceholder')}
          type="email"
          autoComplete="email"
          inputMode="email"
          spellCheck={false}
          disabled={isSubmitting}
          error={messageFor(errors.email?.message)}
          {...register('email')}
        />
        <Button
          type="submit"
          fullWidth
          isLoading={isSubmitting}
          loadingLabel={t('Forgot.submitting')}
        >
          {t('Forgot.submit')}
        </Button>
      </form>

      <AuthFooterLink lead={t('Forgot.remembered')} href={ROUTES.login}>
        {t('Common.backToLogIn')}
      </AuthFooterLink>
      <AuthNote>{t('Forgot.ssoNote')}</AuthNote>
    </AuthShell>
  );
}
