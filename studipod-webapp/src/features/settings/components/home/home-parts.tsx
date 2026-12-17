'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';

import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { settingsHref, type MenuItem } from '../../lib/sections';
import { ToneBadge } from '../settings-panel';
import type { Chip, ChipTone, HomeSummary } from './home-data';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

const CHIP_TONES: Record<ChipTone, string> = {
  brand: 'bg-brand-soft text-link',
  success: 'bg-success-bg text-success-fg',
  warning: 'bg-warning-bg text-warning-fg',
  danger: 'bg-danger-bg text-danger-fg',
  neutral: 'bg-subtle text-fg-secondary',
};

/** The photo, or the initials on white (design "Account card" avatar). */
function HeroAvatar({ summary, className }: { summary: HomeSummary; className: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (summary.photoUrl && summary.photoUrl !== failedUrl) {
    return (
      // A photo from the public storage bucket, already sized by the backend.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={summary.photoUrl}
        alt=""
        aria-hidden
        onError={() => setFailedUrl(summary.photoUrl)}
        className={cn('shrink-0 rounded-full bg-white object-cover', className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        'grid shrink-0 place-items-center rounded-full bg-white font-semibold text-info-fg',
        className,
      )}
    >
      {summary.initials}
    </span>
  );
}

function HeroChip({ children }: { children: ReactNode }) {
  return (
    <span className="rounded-full bg-white/18 px-2.5 py-1 text-caption font-medium whitespace-nowrap text-white">
      {children}
    </span>
  );
}

/** A 72px ring filled to the completion, with the percentage inside. */
function CompletionRing({ percent }: { percent: number }) {
  const radius = 32;
  const length = 2 * Math.PI * radius;
  return (
    <span aria-hidden className="relative grid size-18 shrink-0 place-items-center">
      <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90">
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="white"
          strokeOpacity="0.25"
          strokeWidth="5"
        />
        <circle
          cx="36"
          cy="36"
          r={radius}
          fill="none"
          stroke="white"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - percent / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
        />
      </svg>
      <span className="text-h4 font-semibold text-white">{percent}%</span>
    </span>
  );
}

/**
 * Who is signed in (design "Account card"): a blue gradient card with the avatar, name,
 * email and chips, then how complete the profile is with Edit profile and Upgrade to Plus.
 * Phones: a smaller card with a progress bar and an Edit profile link.
 */
export function AccountHero({ summary }: { summary: HomeSummary }) {
  const t = useTranslations('Settings.Home');
  const tc = useTranslations('Settings.Home.chips');
  const percent = summary.completion;
  const chips = [
    summary.plan,
    summary.isEmailVerified ? tc('emailVerified') : tc('emailNotVerified'),
  ];
  const place = summary.place
    ? tc('place', { place: summary.place.name, offset: summary.place.offset })
    : null;
  const detail = [summary.email, summary.studyLine].filter(Boolean).join(' · ');

  return (
    <section
      aria-label={t('accountLabel')}
      className="relative isolate flex animate-enter flex-col gap-4 overflow-hidden rounded-2xl bg-[linear-gradient(164deg,var(--color-brand-primary)_0%,#1e3a8a_69%)] p-5 text-white shadow-sm md:flex-row md:flex-wrap md:items-center md:gap-7 md:rounded-3xl md:p-7"
    >
      <span
        aria-hidden
        className="absolute -top-30 right-[10%] -z-10 size-75 rounded-full bg-white/8"
      />
      <span
        aria-hidden
        className="absolute top-20 -right-10 -z-10 size-55 rounded-full bg-white/8 max-md:hidden"
      />

      <div className="flex min-w-0 items-center gap-4 md:flex-1 md:gap-7">
        <HeroAvatar summary={summary} className="size-14 text-h4 md:size-20 md:text-h2" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <p className="truncate text-h4 font-semibold md:text-h2">{summary.name}</p>
          <p className="truncate text-body-md text-white/90">
            <span className="md:hidden">{summary.email}</span>
            <span className="max-md:hidden">{detail}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {chips.map((chip) => (
              <HeroChip key={chip}>{chip}</HeroChip>
            ))}
            {place ? (
              <span className="max-md:hidden">
                <HeroChip>{place}</HeroChip>
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {percent === null ? null : (
        <>
          {/* Phones: a bar under the name, and Edit profile beside it. */}
          <div className="flex flex-col gap-2 md:hidden">
            <div className="flex items-center justify-between gap-3 text-body-sm">
              <span>{t('profileComplete', { percent })}</span>
              <Link
                href={settingsHref('profile')}
                className={cn('flex items-center gap-0.5 rounded-sm font-medium', FOCUS)}
              >
                {t('editProfile')}
                <ShellIcon name="chev-right" size={14} />
              </Link>
            </div>
            <span aria-hidden className="h-1.5 overflow-hidden rounded-full bg-white/25">
              <span
                className="block h-full rounded-full bg-white transition-[width] duration-700 ease-out motion-reduce:transition-none"
                style={{ width: `${percent}%` }}
              />
            </span>
          </div>

          <div className="flex items-center gap-4 max-md:hidden">
            <CompletionRing percent={percent} />
            <div className="flex flex-col gap-2">
              <p className="text-body-md font-medium">{t('profileComplete', { percent })}</p>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={settingsHref('profile')}
                  className={cn(
                    'flex h-9 items-center rounded-[10px] bg-white px-4 text-body-md font-medium text-info-fg transition-colors duration-150 ease-out hover:bg-brand-soft',
                    FOCUS,
                  )}
                >
                  {t('editProfile')}
                </Link>
                {summary.planId === 'plus' ? null : (
                  <Link
                    href={SHELL_ROUTES.plans}
                    className={cn(
                      'flex h-9 items-center gap-2 rounded-[10px] bg-white/18 px-4 text-body-md font-medium text-white transition-colors duration-150 ease-out hover:bg-white/25',
                      FOCUS,
                    )}
                  >
                    <ShellIcon name="sparkle" size={18} />
                    {t('upgrade')}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

const NOTICE_TONES = {
  warning: {
    box: 'border-warning-subtle bg-warning-bg',
    icon: 'text-icon-warning',
    button: 'bg-warning text-white hover:bg-[#b45309]',
  },
  brand: {
    box: 'border-info-subtle bg-brand-soft',
    icon: 'text-icon-brand',
    button: 'bg-brand-primary text-white hover:bg-action-hover',
  },
} as const;

/** One "Needs your attention" card: what's missing, why, and the way to fix it. */
export function AttentionCard({
  tone,
  icon,
  title,
  body,
  action,
  href,
}: {
  tone: keyof typeof NOTICE_TONES;
  icon: ShellIconName;
  title: string;
  body: string;
  action: string;
  href: Route;
}) {
  const styles = NOTICE_TONES[tone];
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-3.5 rounded-2xl border p-4 md:p-[18px]',
        styles.box,
      )}
    >
      <span
        aria-hidden
        className="grid size-11 shrink-0 place-items-center rounded-xl bg-white max-md:size-10"
      >
        <ShellIcon name={icon} size={22} className={styles.icon} />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{title}</p>
        <p className="text-body-sm text-fg-secondary">{body}</p>
      </div>
      <Link
        href={href}
        className={cn(
          'flex h-9 shrink-0 items-center rounded-[10px] px-4 text-body-md font-medium transition-colors duration-150 ease-out',
          styles.button,
          FOCUS,
        )}
      >
        {action}
      </Link>
    </div>
  );
}

function ChipBadge({ chip }: { chip: Chip }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-1 text-caption font-medium whitespace-nowrap',
        CHIP_TONES[chip.tone],
      )}
    >
      {chip.text}
    </span>
  );
}

/** Tablet and desktop: one setting as a tile (badge, name, what it covers, its state). */
export function SettingTile({ item, chip }: { item: MenuItem; chip?: Chip }) {
  const t = useTranslations('Settings');
  const label = t(`Nav.items.${item.id}`);
  return (
    <Link
      href={item.href}
      aria-label={item.isElsewhere ? t('Nav.elsewhere', { label }) : undefined}
      className={cn(
        'group flex w-full flex-col items-start gap-3.5 rounded-2xl border border-line bg-surface p-5 text-left shadow-xs',
        'transition-[border-color,box-shadow,translate] duration-200 ease-out hover:-translate-y-0.5 hover:border-line-strong hover:shadow-sm motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        FOCUS,
      )}
    >
      <span className="flex w-full items-start justify-between">
        <ToneBadge icon={item.icon} tone={item.tone} size="lg" />
        <ShellIcon
          name="chev-right"
          size={18}
          className="text-icon transition-transform duration-200 ease-out group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </span>
      <span className="flex flex-col gap-0.5">
        <span
          className={cn('text-body-md font-medium', item.isDanger ? 'text-danger-fg' : 'text-fg')}
        >
          {label}
        </span>
        <span className="text-body-sm text-fg-secondary">{t(`Home.descriptions.${item.id}`)}</span>
      </span>
      {chip ? <ChipBadge chip={chip} /> : null}
    </Link>
  );
}

/** Phones: one setting as a list row (badge, name, its state on the right, chevron). */
export function SettingRowLink({ item, value }: { item: MenuItem; value?: Chip }) {
  const t = useTranslations('Settings');
  const label = t(`Nav.items.${item.id}`);
  return (
    <Link
      href={item.href}
      aria-label={item.isElsewhere ? t('Nav.elsewhere', { label }) : undefined}
      className={cn(
        'flex min-h-14 items-center gap-3 px-4 py-2.5 text-left',
        'transition-colors duration-150 ease-out active:bg-subtle',
        'focus-visible:shadow-[inset_0_0_0_3px_rgb(37_99_235/0.35)] focus-visible:outline-none',
      )}
    >
      <ToneBadge icon={item.icon} tone={item.tone} size="md" />
      <span
        className={cn(
          'min-w-0 flex-1 truncate text-body-md',
          item.isDanger ? 'text-danger-fg' : 'text-fg',
        )}
      >
        {label}
      </span>
      {value ? (
        <span
          className={cn(
            'max-w-[40%] truncate text-body-sm',
            value.tone === 'warning' ? 'text-warning-fg' : 'text-fg-tertiary',
          )}
        >
          {value.text}
        </span>
      ) : null}
      <ShellIcon name="chev-right" size={18} className="text-icon" />
    </Link>
  );
}
