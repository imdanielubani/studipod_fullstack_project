'use client';

import { useTranslations } from 'next-intl';

import { Alert, AlertAction } from '@/components/ui/alert';

/** The saved details couldn't be loaded: nothing to edit until Try again works. */
export function LoadFailed({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations('Settings.Common');
  return (
    <div className="animate-enter">
      <Alert
        tone="danger"
        title={t('loadFailedTitle')}
        actions={
          <AlertAction icon="refresh" onClick={onRetry}>
            {t('retry')}
          </AlertAction>
        }
      >
        {t('loadFailedBody')}
      </Alert>
    </div>
  );
}
