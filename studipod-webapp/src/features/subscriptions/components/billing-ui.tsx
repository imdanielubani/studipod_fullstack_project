'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { PhoneTitle } from '@/features/settings/components/settings-frame';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';

import type { BillingInterval } from '../api/contract';

export const PLAN_BILLING_HREF = settingsHref('plan');

export const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

/** `/settings/plan-and-billing/checkout?plan=plus&interval=year`. */
export function checkoutHref(planKey: string, interval: BillingInterval = 'month'): Route {
  const query = new URLSearchParams({ plan: planKey, interval });
  return `${SHELL_ROUTES.checkout}?${query.toString()}` as Route;
}

export function invoiceHref(id: string): Route {
  return `${PLAN_BILLING_HREF}/invoices/${encodeURIComponent(id)}` as Route;
}

/** Plan & billing card (design): white, 1px border, radius 16, 20px padding. */
export function BillingCard({
  title,
  titleId,
  aside,
  subtitle,
  tone = 'default',
  className,
  children,
}: {
  title?: ReactNode;
  titleId?: string;
  aside?: ReactNode;
  subtitle?: ReactNode;
  tone?: 'default' | 'brand' | 'plan' | 'danger';
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={cn(
        'flex flex-col gap-4 rounded-2xl border p-4 md:p-5',
        tone === 'default' && 'border-line bg-surface',
        tone === 'plan' && 'border-line-brand bg-surface',
        tone === 'brand' && 'border-line-brand bg-brand-soft',
        tone === 'danger' && 'border-danger-subtle bg-surface',
        className,
      )}
    >
      {title || aside ? (
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            {title ? (
              <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-body-lg">
                {title}
              </h2>
            ) : null}
            {subtitle ? <p className="text-caption text-fg-secondary">{subtitle}</p> : null}
          </div>
          {aside}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A usage meter: amber once most of the allowance has gone, blue before that. */
export function Meter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const share = Math.min(1, limit <= 0 ? 1 : used / limit);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={Math.min(used, limit)}
      className="h-2 w-full overflow-hidden rounded-full bg-subtle"
    >
      <span
        className={cn(
          'block h-full origin-left rounded-full motion-safe:animate-[usage-grow_200ms_var(--motion-ease-out)_backwards]',
          share >= 0.8 ? 'bg-warning' : 'bg-action-primary',
        )}
        style={{ width: `${share * 100}%` }}
      />
    </div>
  );
}

/** A tick, sparkle or other icon before a feature line. */
export function FeatureLine({
  icon = 'check',
  children,
  className,
}: {
  icon?: ShellIconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <li className={cn('flex items-start gap-2.5 text-body-sm text-fg md:text-body-md', className)}>
      <ShellIcon
        name={icon}
        size={16}
        className={cn(
          'mt-0.5 shrink-0',
          icon === 'check' ? 'text-icon-success' : 'text-icon-brand',
        )}
      />
      <span className="min-w-0">{children}</span>
    </li>
  );
}

/** "Prices are in US dollars": under prices and totals, wherever someone lives. */
export function UsdNote({ className }: { className?: string }) {
  const t = useTranslations('Billing');
  return (
    <p className={cn('flex items-start gap-2 text-caption text-fg-secondary', className)}>
      <ShellIcon name="globe" size={14} className="mt-px shrink-0 text-icon" />
      <span>{t('usdNote')}</span>
    </p>
  );
}

/**
 * The full-width Plan & billing pages (compare plans, checkout, an invoice): "‹ Plan &
 * billing" over the page's name and a line under it. Phones: the top bar has Back instead.
 */
export function SubpageHeader({
  title,
  phoneTitle = title,
  subtitle,
  backHref = PLAN_BILLING_HREF,
}: {
  title: string;
  /** A shorter name for the phone's top bar ("Invoice"). */
  phoneTitle?: string;
  subtitle?: string;
  backHref?: Route;
}) {
  const t = useTranslations('Billing');
  return (
    <>
      <PhoneTitle title={phoneTitle} backHref={backHref} />
      <PageIntro
        title={title}
        description={subtitle}
        eyebrow={
          <Link
            href={backHref}
            className={cn(
              'flex items-center gap-1.5 rounded-sm text-body-md font-medium text-link transition-colors duration-150 ease-out hover:underline',
              FOCUS,
            )}
          >
            <ShellIcon name="chev-left" size={16} />
            {t('back')}
          </Link>
        }
      />
    </>
  );
}
