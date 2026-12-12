'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Bone, FULL_STATE } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { CARD } from './partner-bits';

const ROWS = 4;

/** My partners and Requests while they load: rows in the list's shape. */
export function PartnerListSkeleton() {
  const t = useTranslations('Partners');
  return (
    <div role="status" aria-busy="true" className={cn(CARD, 'flex flex-col divide-y divide-line')}>
      <span className="sr-only">{t('loadingList')}</span>
      {Array.from({ length: ROWS }, (_, index) => (
        <div key={index} className="flex items-center gap-3 px-4 py-4">
          <Bone className="size-11 rounded-full" />
          <div className="flex flex-1 flex-col gap-2">
            <Bone className="h-3.5 w-36" />
            <Bone className="h-2.5 w-56 max-w-full" />
          </div>
          <Bone className="h-8 w-8 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

type PartnersPanelErrorProps = { onRetry: () => void; isRetrying: boolean };

/** My partners or Requests couldn't load: announced, with Try again. */
export function PartnersPanelError({ onRetry, isRetrying }: PartnersPanelErrorProps) {
  const t = useTranslations('Partners');
  const titleId = useId();
  return (
    <section
      role="alert"
      aria-labelledby={titleId}
      className={cn(
        CARD,
        FULL_STATE,
        'flex animate-pop flex-col items-center justify-center gap-3 px-5 py-10 text-center',
      )}
    >
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="alert" size={22} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('listError.title')}
      </h2>
      <p className="max-w-[420px] text-body-md text-fg-secondary">{t('listError.body')}</p>
      <Button
        size="md"
        onClick={onRetry}
        isLoading={isRetrying}
        loadingLabel={t('error.retrying')}
        className="h-11 md:h-10"
      >
        <ShellIcon name="refresh" size={16} />
        {t('error.retry')}
      </Button>
    </section>
  );
}
