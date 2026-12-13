'use client';

import { useTranslations } from 'next-intl';
import { useId, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { CARD } from './group-bits';

/** The grid the group cards sit in: one column on phones, two on tablets, three on desktop. */
export const GROUP_GRID = 'grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-4 xl:grid-cols-3';

/** Bones in the shape of the group cards. */
export function GroupsLoading({ count = 6 }: { count?: number }) {
  const t = useTranslations('Groups.states');
  return (
    <div role="status" aria-label={t('loading')} className={GROUP_GRID}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={cn(CARD, 'flex flex-col gap-3 p-4 md:p-5')}>
          <div className="flex items-center gap-3">
            <Bone className="size-12 shrink-0 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Bone className="h-4 w-2/3" />
              <Bone className="h-3 w-1/2" />
            </div>
          </div>
          <Bone className="h-3 w-full" />
          <Bone className="h-3 w-1/3" />
        </div>
      ))}
      <span className="sr-only">{t('loading')}</span>
    </div>
  );
}

/** Empty, nothing found and error: a card with an icon, title, words and actions. */
export function GroupsStateCard({
  icon,
  tone = 'brand',
  title,
  body,
  footnote,
  children,
}: {
  icon: ShellIconName;
  tone?: 'brand' | 'danger';
  title: string;
  body: string;
  footnote?: string;
  children?: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        CARD,
        'flex min-h-[300px] w-full flex-1 animate-pop flex-col items-center justify-center gap-3 px-5 py-10 text-center md:gap-4 md:px-10',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-14 place-items-center rounded-full',
          tone === 'danger' ? 'bg-danger-bg text-icon-danger' : 'bg-brand-soft text-icon-brand',
        )}
      >
        <ShellIcon name={icon} size={28} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {title}
      </h2>
      <p className="max-w-[460px] text-body-md text-fg-secondary">{body}</p>
      {children ? (
        <div className="flex w-full max-w-[440px] flex-col gap-3 md:w-auto md:max-w-none md:flex-row md:justify-center">
          {children}
        </div>
      ) : null}
      {footnote ? <p className="text-caption text-fg-tertiary">{footnote}</p> : null}
    </section>
  );
}

/** Couldn't load: Try again (and a reference for support when the API gave one). */
export function GroupsError({
  onRetry,
  isRetrying = false,
  reference,
}: {
  onRetry: () => void;
  isRetrying?: boolean;
  reference?: string;
}) {
  const t = useTranslations('Groups.states');
  return (
    <GroupsStateCard
      icon="alert"
      tone="danger"
      title={t('errorTitle')}
      body={t('errorBody')}
      footnote={reference ? t('errorReference', { reference }) : undefined}
    >
      <Button size="md" onClick={onRetry} isLoading={isRetrying} className="h-12 md:h-10">
        <ShellIcon name="refresh" size={18} />
        {t('tryAgain')}
      </Button>
    </GroupsStateCard>
  );
}
