'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { cn } from '@/lib/utilities/cn';

import { SHELL_ROUTES } from '../lib/navigation';
import { ShellIcon } from './shell-icon';

/** Skeleton block: a soft grey bar that breathes gently (no pulse under reduced motion). */
export function Bone({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn('block rounded-md bg-subtle motion-safe:animate-pulse', className)}
    />
  );
}

const CARD = 'rounded-xl border border-line bg-surface';

/**
 * Empty, no results, couldn't load and not found states fill the space they replace
 * instead of sitting in a short box: they grow into their column (flex-1) and, where the
 * column has no height of its own, still cover the rest of the screen (phones) or at least
 * 480px (tablet and desktop). Put the content inside in a centred flex column.
 */
export const FULL_STATE =
  'min-h-[max(360px,calc(100dvh-300px))] flex-1 md:min-h-[min(480px,calc(100dvh-260px))]';

/**
 * Loading state (design "Desktop / Loading", "Mobile / Loading"): skeletons in the shape of
 * a page while the shell stays in place. Phones: four stacked cards. Tablet and desktop: a
 * hero with three tiles over two list cards.
 */
export function PageSkeleton() {
  const t = useTranslations('Common');
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex flex-1 animate-fade-in flex-col gap-4 md:gap-6"
    >
      <span className="sr-only">{t('loading')}</span>

      {/* Phones */}
      <div className={cn(CARD, 'flex flex-col gap-3 p-4 md:hidden')}>
        <Bone className="h-[22px] w-[220px] max-w-full" />
        <Bone className="h-3.5 w-40" />
        <div className="flex gap-2">
          <Bone className="h-9 flex-1" />
          <Bone className="h-9 flex-1" />
        </div>
      </div>
      {[0, 1, 2].map((index) => (
        <div key={index} className={cn(CARD, 'flex flex-col gap-3 p-4 md:hidden')}>
          <Bone className="h-4 w-[140px]" />
          <ListBone circle="size-10" />
        </div>
      ))}

      {/* Tablet and desktop */}
      <div className="hidden flex-col gap-5 rounded-2xl border border-line bg-surface p-6 md:flex">
        <div className="flex items-center justify-between gap-4">
          <div className="flex flex-col gap-2">
            <Bone className="h-7 w-[280px] max-w-full" />
            <Bone className="h-4 w-[200px]" />
          </div>
          <div className="hidden gap-2 lg:flex">
            <Bone className="h-10 w-[140px]" />
            <Bone className="h-10 w-[140px]" />
          </div>
        </div>
        <div className="flex gap-4">
          {[0, 1, 2].map((index) => (
            <div key={index} className={cn(CARD, 'flex flex-1 flex-col gap-4 p-5')}>
              <Bone className="h-4 w-[120px] max-w-full" />
              <Bone className="h-10 w-full" />
              <Bone className="h-7 w-full" />
            </div>
          ))}
        </div>
      </div>
      <div className="hidden flex-1 gap-6 md:flex">
        {[0, 1].map((index) => (
          <div key={index} className={cn(CARD, 'flex min-h-[260px] flex-1 flex-col gap-4 p-5')}>
            <Bone className="h-[18px] w-40" />
            {[0, 1, 2].map((row) => (
              <ListBone key={row} circle="size-9" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ListBone({ circle }: { circle: string }) {
  return (
    <div className="flex items-center gap-3">
      <Bone className={cn('shrink-0 rounded-full', circle)} />
      <div className="flex flex-1 flex-col gap-2">
        <Bone className="h-3 w-full" />
        <Bone className="h-2.5 w-[120px]" />
      </div>
    </div>
  );
}

type StateCardProps = {
  tone: 'danger' | 'brand';
  icon: 'alert' | 'search';
  title: string;
  body: string;
  actions: React.ReactNode;
  footnote?: string;
};

/** Centred message card for the error and not-found states; it pops in once. */
function StateCard({ tone, icon, title, body, actions, footnote }: StateCardProps) {
  const titleId = useId();
  return (
    <div className="flex flex-1 flex-col">
      <section
        aria-labelledby={titleId}
        className={cn(
          FULL_STATE,
          'flex w-full animate-pop flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-5 py-10 text-center md:gap-4 md:p-10',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'grid size-14 place-items-center rounded-full md:size-16',
            tone === 'danger' ? 'bg-danger-bg text-icon-danger' : 'bg-brand-soft text-icon-brand',
          )}
        >
          <ShellIcon name={icon} size={30} />
        </span>
        <h1 id={titleId} className="text-h3 font-semibold text-fg md:text-h2">
          {title}
        </h1>
        <p className="max-w-[440px] text-body-md text-fg-secondary">{body}</p>
        <div className="flex w-full max-w-[440px] flex-col gap-3 md:w-auto md:max-w-none md:flex-row md:justify-center">
          {actions}
        </div>
        {footnote ? <p className="text-caption text-fg-tertiary">{footnote}</p> : null}
      </section>
    </div>
  );
}

type PageErrorProps = {
  onRetry: () => void;
  /** Support reference for the failed request; the line hides without one. */
  reference?: string;
};

/** Error state (design "We couldn’t load this page"): Try again, Go to Home and a reference. */
export function PageError({ onRetry, reference }: PageErrorProps) {
  const t = useTranslations('Shell.States');
  return (
    <StateCard
      tone="danger"
      icon="alert"
      title={t('errorTitle')}
      body={t('errorBody')}
      footnote={reference ? t('errorReference', { reference }) : undefined}
      actions={
        <>
          <Button size="md" onClick={onRetry} className="h-12 md:h-10">
            <ShellIcon name="refresh" size={18} />
            {t('tryAgain')}
          </Button>
          <Link
            href={SHELL_ROUTES.home}
            className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'h-12 md:h-10')}
          >
            {t('goHome')}
          </Link>
        </>
      }
    />
  );
}

/** Not-found state inside the shell (design "Page not found"). */
export function PageNotFound() {
  const t = useTranslations('Shell.States');
  return (
    <StateCard
      tone="brand"
      icon="search"
      title={t('notFoundTitle')}
      body={t('notFoundBody')}
      actions={
        <>
          <Link
            href={SHELL_ROUTES.home}
            className={cn(buttonVariants({ size: 'md' }), 'h-12 md:h-10')}
          >
            {t('goHome')}
          </Link>
          <Link
            href={SHELL_ROUTES.help}
            className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'h-12 md:h-10')}
          >
            {t('contactSupport')}
          </Link>
        </>
      }
    />
  );
}
