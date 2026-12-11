'use client';

import { useTranslations } from 'next-intl';

import { PLACEHOLDER_HREF } from '@/constants/routes';

import { AUTH_ERROR_CODES, SSO_FAILURE_REASONS, type SsoProvider } from '../api/contract';
import { metaString, type AuthFailure } from '../lib/errors';
import { AuthAlert, AuthAlertAction } from './auth-alert';
import { TextLink } from './auth-parts';

/**
 * Generic problems shared by the auth screens:
 * - no connection: "We can’t connect to StudiPod" with Try again;
 * - a provider window closed early: "Google sign-in didn’t finish";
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
    <AuthAlertAction icon="refresh" onClick={onRetry}>
      {t('Common.tryAgainLink')}
    </AuthAlertAction>
  ) : undefined;
  const support = (
    <AuthAlertAction icon="help" href={PLACEHOLDER_HREF}>
      {t('Common.contactSupport')}
    </AuthAlertAction>
  );

  if (failure.kind === 'network') {
    return (
      <AuthAlert tone="danger" icon="wifi-off" title={t('Common.networkTitle')} actions={retry}>
        {t('Common.networkBody')}
      </AuthAlert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountBlocked) {
    return (
      <AuthAlert tone="danger" title={t('LogIn.blockedTitle')} actions={support}>
        {t('LogIn.blockedBody')}
      </AuthAlert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountSuspended) {
    return (
      <AuthAlert tone="warning" icon="alert" title={t('LogIn.suspendedTitle')} actions={support}>
        {t('LogIn.suspendedBody')}
      </AuthAlert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoCancelled) {
    const provider = (metaString(failure.meta, 'provider') ?? 'google') as SsoProvider;
    const name = t(`Sso.${provider}`);
    return (
      <AuthAlert tone="info" title={t('Sso.closedTitle', { provider: name })}>
        {t('Sso.closedBody', { provider: name })}
      </AuthAlert>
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
      <AuthAlert tone="danger" title={t('Sso.failedTitle', { provider: name })} actions={retry}>
        {body}
      </AuthAlert>
    );
  }

  return <ServerAlert title={t('Common.serverTitle')} onRetry={onRetry} />;
}

/** "Something went wrong on our end": what happened, Try again, and where to get help. */
export function ServerAlert({ title, onRetry }: { title: string; onRetry?: () => void }) {
  const t = useTranslations('Auth');
  return (
    <AuthAlert
      tone="danger"
      title={title}
      actions={
        onRetry ? (
          <AuthAlertAction icon="refresh" onClick={onRetry}>
            {t('Common.tryAgainLink')}
          </AuthAlertAction>
        ) : undefined
      }
      footnote={t.rich('Common.supportNote', {
        link: (chunks) => (
          <TextLink href={PLACEHOLDER_HREF} className="font-medium">
            {chunks}
          </TextLink>
        ),
      })}
    >
      {t('Common.serverBody')}
    </AuthAlert>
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
