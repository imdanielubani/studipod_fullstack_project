'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';
import { PLACEHOLDER_HREF } from '@/constants/routes';

import { AUTH_ERROR_CODES, SSO_FAILURE_REASONS, type SsoProvider } from '../api/contract';
import { metaString, type AuthFailure } from '../lib/errors';
import { TextLink } from './auth-parts';
import { ProblemToast } from './problem-toast';

/**
 * Generic problems shared by the auth screens:
 * - no connection: a toast, "We can’t connect to StudiPod", with Try again;
 * - a provider window closed early: a toast, "Google sign-in didn’t finish";
 * - a provider sign-in the API refused: why (no email shared, email not verified);
 * - a blocked or suspended account: why it can't log in, with Contact support (no retry);
 * - anything else (server error, unavailable): "Something went wrong on our end" with
 *   Try again and a line pointing to support.
 */
type FailureAlertProps = {
  failure: AuthFailure;
  onRetry?: () => void;
  /** Set when the failure came from Google / Apple sign-in. */
  provider?: SsoProvider;
};

export function FailureAlert({ failure, onRetry, provider }: FailureAlertProps) {
  const t = useTranslations('Auth');
  const retry = onRetry ? (
    <AlertAction icon="refresh" onClick={onRetry}>
      {t('Common.tryAgainLink')}
    </AlertAction>
  ) : undefined;
  const support = (
    <AlertAction icon="help" href={PLACEHOLDER_HREF}>
      {t('Common.contactSupport')}
    </AlertAction>
  );

  if (failure.kind === 'network') {
    return (
      <ProblemToast
        id="auth-no-connection"
        tone="danger"
        icon="wifi-off"
        title={t('Common.networkTitle')}
        description={t('Common.networkBody')}
        dismissLabel={t('Common.dismiss')}
        action={onRetry ? { label: t('Common.tryAgainLink'), onClick: onRetry } : undefined}
      />
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountBlocked) {
    return (
      <Alert isScrolledIntoView tone="danger" title={t('LogIn.blockedTitle')} actions={support}>
        {t('LogIn.blockedBody')}
      </Alert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountSuspended) {
    return (
      <Alert
        isScrolledIntoView
        tone="warning"
        icon="alert"
        title={t('LogIn.suspendedTitle')}
        actions={support}
      >
        {t('LogIn.suspendedBody')}
      </Alert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoCancelled) {
    const provider = (metaString(failure.meta, 'provider') ?? 'google') as SsoProvider;
    const name = t(`Sso.${provider}`);
    return (
      <ProblemToast
        id="auth-sso-closed"
        tone="info"
        title={t('Sso.closedTitle', { provider: name })}
        description={t('Sso.closedBody', { provider: name })}
        dismissLabel={t('Common.dismiss')}
      />
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoFailed) {
    const name = t(`Sso.${provider ?? 'google'}`);
    const reason = metaString(failure.meta, 'reason');
    const body =
      reason === SSO_FAILURE_REASONS.noEmail
        ? t('Sso.failedNoEmailBody', { provider: name })
        : reason === SSO_FAILURE_REASONS.emailNotVerified
          ? t('Sso.failedUnverifiedBody', { provider: name })
          : t('Sso.failedBody', { provider: name });
    return (
      <Alert
        isScrolledIntoView
        tone="danger"
        title={t('Sso.failedTitle', { provider: name })}
        actions={retry}
      >
        {body}
      </Alert>
    );
  }

  return (
    <ServerAlert
      title={t('Common.serverTitle')}
      onRetry={onRetry}
      reference={failure.kind === 'server' ? failure.reference : undefined}
    />
  );
}

/** "Something went wrong on our end": what happened, Try again, and where to get help. */
export function ServerAlert({
  title,
  onRetry,
  reference,
}: {
  title: string;
  onRetry?: () => void;
  /** Shown as "Error reference: …" so support can find the request. */
  reference?: string;
}) {
  const t = useTranslations('Auth');
  return (
    <Alert
      isScrolledIntoView
      tone="danger"
      title={title}
      actions={
        onRetry ? (
          <AlertAction icon="refresh" onClick={onRetry}>
            {t('Common.tryAgainLink')}
          </AlertAction>
        ) : undefined
      }
      footnote={
        <>
          <span>
            {t.rich('Common.supportNote', {
              link: (chunks) => (
                <TextLink href={PLACEHOLDER_HREF} className="font-medium">
                  {chunks}
                </TextLink>
              ),
            })}
          </span>
          {reference ? <span>{t('Common.errorReference', { reference })}</span> : null}
        </>
      }
    >
      {t('Common.serverBody')}
    </Alert>
  );
}

/**
 * Turns a schema message (a key under "Auth", e.g. "Common.emailInvalid") into copy.
 * "password-rules" has no message: the rules list under the field shows what is missing.
 */
export function useMessageKey() {
  const t = useTranslations('Auth');
  return (key: string | undefined): string | undefined => {
    if (!key || key === 'password-rules') return undefined;
    return t.has(key as Parameters<typeof t.has>[0])
      ? t(key as Parameters<typeof t>[0])
      : undefined;
  };
}
