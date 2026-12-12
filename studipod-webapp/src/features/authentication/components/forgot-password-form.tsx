'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/icon-badge';
import { TextField } from '@/components/ui/text-field';
import { notify } from '@/components/ui/toast';
import { ROUTES } from '@/constants/routes';
import { formatMinutesSeconds, useCountdown } from '@/hooks/use-countdown';
import { cn } from '@/lib/utilities/cn';

import { loadAuthApi } from '../api';
import { classifyAuthError, type AuthFailure } from '../lib/errors';
import { forgotPasswordSchema, type ForgotPasswordValues } from '../schemas/auth-schemas';
import { AuthBackLink, AuthHeading, AuthNote, TextAction } from './auth-parts';
import { AuthShell } from './auth-shell';
import { FailureAlert, ServerAlert, useMessageKey } from './failure-alert';

/** Reset links work once and expire 10 minutes after they are sent (the API's limit). */
const RESET_LINK_TTL_MS = 10 * 60_000;
const RESET_LINK_MINUTES = RESET_LINK_TTL_MS / 60_000;

/** When a link sent now stops working. */
function linkExpiryFromNow(): number {
  return Date.now() + RESET_LINK_TTL_MS;
}

/**
 * Forgot password (design 10 · Forgot password): Default, Invalid email, Sending,
 * Couldn’t send, Link sent. The confirmation is the same whether or not the email has an
 * account, so the screen never reveals who is registered.
 *
 * Link sent counts down the 10 minutes the link works for, from when it was sent; sending
 * it again starts a new link and a new countdown.
 */
export function ForgotPasswordForm() {
  const t = useTranslations('Auth');
  const messageFor = useMessageKey();
  const router = useRouter();
  const [failure, setFailure] = useState<AuthFailure | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [linkExpiresAt, setLinkExpiresAt] = useState<number | null>(null);
  const linkSeconds = useCountdown(linkExpiresAt);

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
    setLinkExpiresAt(linkExpiryFromNow());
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

  const isLinkExpired = linkSeconds === 0;

  if (sentTo) {
    return (
      <AuthShell>
        <AuthHeading
          badge={<IconBadge icon="/icons/ui/mail-28-brand.svg" size="md" tone="brand" />}
          title={t('Forgot.sentTitle')}
          subtitle={t('Forgot.sentBody', { email: sentTo, minutes: RESET_LINK_MINUTES })}
        />
        {/* A timer is not read out every second; the state is there when the reader reaches it. */}
        <p
          role="timer"
          className={cn(
            'flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-body-md font-medium',
            isLinkExpired ? 'bg-danger-bg text-danger-fg' : 'bg-subtle text-fg-secondary',
          )}
        >
          <ShellIcon name="clock" size={16} />
          {isLinkExpired ? (
            t('Forgot.linkExpired')
          ) : (
            <span>
              {t.rich('Forgot.linkExpiresIn', {
                time: formatMinutesSeconds(linkSeconds ?? RESET_LINK_TTL_MS / 1_000),
                strong: (chunks) => <strong className="text-fg tabular-nums">{chunks}</strong>,
              })}
            </span>
          )}
        </p>
        {failure ? <FailureAlert failure={failure} /> : null}
        <Button fullWidth onClick={() => router.push(ROUTES.login)}>
          {t('Common.backToLogIn')}
        </Button>
        <p className="flex justify-center gap-1 text-body-sm whitespace-nowrap">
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
      <AuthBackLink href={ROUTES.login}>{t('Common.backToLogIn')}</AuthBackLink>
      <AuthHeading
        badge={<IconBadge icon="/icons/ui/lock-28-brand.svg" size="md" tone="brand" />}
        title={t('Forgot.title')}
        subtitle={t('Forgot.subtitle')}
      />

      {failure?.kind === 'server' ? (
        <ServerAlert
          title={t('Forgot.failedTitle')}
          onRetry={retry}
          reference={failure.reference}
        />
      ) : failure ? (
        <FailureAlert failure={failure} onRetry={retry} />
      ) : null}

      <form
        method="post"
        noValidate
        onSubmit={(event) => void onSubmit(event)}
        className="flex flex-col gap-4"
      >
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

      <AuthNote>{t('Forgot.ssoNote')}</AuthNote>
    </AuthShell>
  );
}
