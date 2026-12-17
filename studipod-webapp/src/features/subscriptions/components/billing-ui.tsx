'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, type ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { PhoneTitle, useAccountSummary } from '@/features/settings/components/settings-frame';
import { settingsHref } from '@/features/settings/lib/sections';
import { useSettingsStore } from '@/features/settings/lib/settings-store';
import { cn } from '@/lib/utilities/cn';

import { CARD_BRAND_MARKS, CARD_BRAND_NAMES, formatCardExpiry } from '../lib/billing';
import { useBillingStore, type BillingDetails, type SavedCard } from '../lib/billing-store';

export const PLAN_BILLING_HREF = settingsHref('plan');

export const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

/**
 * Who the sample billing belongs to, started from their plan: Free, or Plus given by the
 * StudiPod team. Also the details a checkout starts with (their name, country and email).
 */
export function useBillingAccount() {
  const summary = useAccountSummary();
  const countryCode = useSettingsStore((state) => state.location.countryCode);
  const startFor = useBillingStore((state) => state.startFor);
  const owner = summary.email || 'guest';
  useEffect(() => {
    startFor(owner, summary.planId === 'plus' ? 'plus' : 'free');
  }, [owner, summary.planId, startFor]);
  const startingDetails: BillingDetails = {
    name: summary.name,
    countryCode,
    postcode: '',
    address: '',
    vatNumber: '',
    email: summary.email,
  };
  return { owner, summary, startingDetails };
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

/** The grey brand mark beside a card: VISA, MC, AMEX. */
export function CardMark({ card }: { card: Pick<SavedCard, 'brand'> }) {
  return (
    <span
      aria-hidden
      className="grid h-8 w-11 shrink-0 place-items-center rounded-md border border-line bg-subtle text-[11px] font-semibold tracking-[0.3px] text-fg-secondary"
    >
      {CARD_BRAND_MARKS[card.brand]}
    </span>
  );
}

/** "Visa •••• 4242". */
export function useCardName() {
  const t = useTranslations('Billing.Methods');
  return (card: Pick<SavedCard, 'brand' | 'last4'>) =>
    t('card', { brand: CARD_BRAND_NAMES[card.brand], last4: card.last4 });
}

/** A saved card's line: its mark, its name and "Expires 08/29". */
export function CardLine({ card, aside }: { card: SavedCard; aside?: ReactNode }) {
  const t = useTranslations('Billing.Methods');
  const cardName = useCardName();
  return (
    <div className="flex items-center gap-3">
      <CardMark card={card} />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-body-md font-medium text-fg">{cardName(card)}</p>
        <p className="text-caption text-fg-secondary">
          {t('expires', { date: formatCardExpiry(card.expMonth, card.expYear) })}
        </p>
      </div>
      {aside}
    </div>
  );
}

/** A usage meter: amber once most of the allowance has gone, blue before that. */
export function Meter({ used, limit, label }: { used: number; limit: number; label: string }) {
  const share = Math.min(1, limit === 0 ? 1 : used / limit);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={limit}
      aria-valuenow={used}
      className="h-2 w-full overflow-hidden rounded-full bg-subtle"
    >
      <span
        className={cn(
          'block h-full origin-left rounded-full motion-safe:animate-[usage-grow_600ms_var(--motion-ease-out)_backwards]',
          share >= 0.6 ? 'bg-warning' : 'bg-action-primary',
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
      <header className="hidden flex-col items-start gap-1.5 md:flex">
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
        <h1 className="text-h1 font-bold tracking-[-0.45px] text-fg">{title}</h1>
        {subtitle ? <p className="text-body-md text-fg-secondary">{subtitle}</p> : null}
      </header>
      <h1 className="sr-only md:hidden">{title}</h1>
    </>
  );
}
