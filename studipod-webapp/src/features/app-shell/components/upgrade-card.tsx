'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import type { ShellBilling } from '@/features/subscriptions/lib/billing-summary';
import { cn } from '@/lib/utilities/cn';

import { SHELL_ROUTES } from '../lib/navigation';
import { ShellIcon } from './shell-icon';

type UsageBarProps = {
  used: number;
  limit: number;
  label: string;
  className?: string;
  fillClassName?: string;
};

/** Video-minute usage track; the fill grows in from the left once (transform only). */
export function UsageBar({ used, limit, label, className, fillClassName }: UsageBarProps) {
  const ratio = limit > 0 ? Math.min(used / limit, 1) : 0;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={used}
      className={cn('w-full overflow-hidden rounded-full', className)}
    >
      <div
        className={cn(
          'h-full origin-left bg-action-primary motion-safe:animate-[usage-grow_200ms_var(--motion-ease-out)_backwards]',
          fillClassName,
        )}
        style={{ width: `${ratio * 100}%` }}
      />
    </div>
  );
}

type UpgradeCardProps = {
  /** The plan's usage from the billing API; only the copy shows until it answers. */
  billing: ShellBilling | null;
};

/** Free-plan upsell at the foot of the full sidebar (design "Upgrade Card"). */
export function UpgradeCard({ billing }: UpgradeCardProps) {
  const t = useTranslations('Shell.Upgrade');
  const titleId = useId();
  const requests = billing?.partnerRequests;
  const video = billing?.videoMinutes;
  return (
    <section
      aria-labelledby={titleId}
      className="flex w-full animate-enter flex-col items-start gap-3 rounded-xl border border-line-brand bg-brand-soft p-4"
    >
      <span className="grid size-9 place-items-center rounded-full bg-surface text-icon-brand shadow-elevation-xs">
        <ShellIcon name="sparkle" size={18} />
      </span>
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-h4 font-semibold text-fg">
          {t('title')}
        </h2>
        <p className="text-body-sm text-fg-secondary">{t('body')}</p>
      </div>
      {requests && requests.limit !== null ? (
        <div className="flex w-full flex-col gap-1">
          <p className="flex justify-between gap-2 text-caption whitespace-nowrap">
            <span className="text-fg-secondary">{t('partnerRequests')}</span>
            <span className="text-fg">
              {t('requestsUsage', { used: requests.used, limit: requests.limit })}
            </span>
          </p>
          <UsageBar
            used={requests.used}
            limit={requests.limit}
            label={t('partnerRequests')}
            className="h-1.5 bg-surface"
            fillClassName="rounded-[3px]"
          />
        </div>
      ) : null}
      {video ? (
        video.used !== null && video.limit !== null ? (
          <div className="flex w-full flex-col gap-1">
            <p className="flex justify-between gap-2 text-caption whitespace-nowrap">
              <span className="text-fg-secondary">{t('videoMinutes')}</span>
              <span className="text-fg">
                {t('videoUsage', { used: video.used, limit: video.limit })}
              </span>
            </p>
            <UsageBar
              used={video.used}
              limit={video.limit}
              label={t('videoMinutes')}
              className="h-1.5 bg-surface"
              fillClassName="rounded-[3px]"
            />
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-caption text-fg-secondary">
            <ShellIcon name="video" size={14} className="shrink-0" />
            {t('videoComing')}
          </p>
        )
      ) : null}
      <Link
        href={SHELL_ROUTES.plans}
        className={cn(
          'flex h-9 w-full items-center justify-center rounded-md bg-action-primary text-body-md font-medium text-on-brand shadow-elevation-sm',
          'transition-[background-color,transform] duration-150 ease-out hover:bg-action-hover active:scale-[0.97]',
          'focus-visible:shadow-focus focus-visible:outline-none motion-reduce:active:scale-100',
        )}
      >
        {t('seePlans')}
      </Link>
    </section>
  );
}

/** The rail's stand-in for the card: a 40px sparkle button to the plans. */
export function UpgradeButton() {
  const t = useTranslations('Shell.Upgrade');
  return (
    <Link
      href={SHELL_ROUTES.plans}
      aria-label={t('title')}
      className={cn(
        'group/nav relative grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-icon-brand',
        'transition-colors duration-150 ease-out hover:bg-info-bg focus-visible:shadow-focus focus-visible:outline-none',
      )}
    >
      <ShellIcon name="sparkle" size={20} />
      <span
        aria-hidden
        className="pointer-events-none absolute top-2 left-[calc(100%+9px)] z-30 rounded-sm bg-brand-dark px-2 py-1 text-caption font-medium whitespace-nowrap text-on-brand opacity-0 shadow-elevation-md transition-opacity duration-150 ease-out group-hover/nav:opacity-100 group-focus-visible/nav:opacity-100"
      >
        {t('title')}
      </span>
    </Link>
  );
}
