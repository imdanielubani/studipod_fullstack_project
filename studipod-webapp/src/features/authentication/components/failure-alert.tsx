'use client';

import { useTranslations } from 'next-intl';

import { Alert } from '@/components/ui/alert';

import { AUTH_ERROR_CODES, type SsoProvider } from '../api/contract';
import { metaString, type AuthFailure } from '../lib/errors';
import { TextAction } from './auth-parts';

/**
 * Generic problems shared by the auth screens:
 * - no connection: "Can’t reach StudiPod" with "Try again →";
 * - a provider window closed early: "Google sign-in didn’t finish";
 * - a blocked or suspended account: why it can't log in (no retry);
 * - anything else (server error, unavailable): "Something went wrong" with "Try again →".
 */
export function FailureAlert({ failure, onRetry }: { failure: AuthFailure; onRetry?: () => void }) {
  const t = useTranslations('Auth');
  const retry = onRetry ? (
    <TextAction onClick={onRetry}>{t('Common.tryAgainLink')}</TextAction>
  ) : undefined;

  if (failure.kind === 'network') {
    return (
      <Alert tone="danger" title={t('Common.networkTitle')} action={retry}>
        {t('Common.networkBody')}
      </Alert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountBlocked) {
    return (
      <Alert tone="danger" title={t('LogIn.blockedTitle')}>
        {t('LogIn.blockedBody')}
      </Alert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.accountSuspended) {
    return (
      <Alert tone="danger" title={t('LogIn.suspendedTitle')}>
        {t('LogIn.suspendedBody')}
      </Alert>
    );
  }

  if (failure.kind === 'code' && failure.code === AUTH_ERROR_CODES.ssoCancelled) {
    const provider = (metaString(failure.meta, 'provider') ?? 'google') as SsoProvider;
    const name = t(`Sso.${provider}`);
    return (
      <Alert tone="danger" title={t('Sso.closedTitle', { provider: name })}>
        {t('Sso.closedBody', { provider: name })}
      </Alert>
    );
  }

  return (
    <Alert tone="danger" title={t('Common.serverTitle')} action={retry}>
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
