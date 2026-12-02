'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { Avatar } from '@/features/app-shell/components/avatar';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { UsageBar } from '@/features/app-shell/components/upgrade-card';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useShellData } from '@/features/app-shell/lib/shell-data';
import { cn } from '@/lib/utilities/cn';

import {
  SAMPLE_NEXT_SESSION,
  SAMPLE_PARTNERS,
  SAMPLE_PLAN_RESET,
  SAMPLE_PROFILE_COMPLETION,
} from '../lib/sample-home';

/** Home cards: white, 1px border, radius 16, 16px padding on phones and 20 from tablet. */
const CARD = 'flex flex-col gap-4 rounded-xl border border-line bg-surface p-4 md:p-5';
const LINK =
  'rounded-sm text-body-md font-medium whitespace-nowrap text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none';
const PILL = 'rounded-full px-2 py-0.5 text-caption font-medium whitespace-nowrap';

function CardHeader({
  id,
  title,
  action,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-h4 font-semibold text-fg">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function NextSessionCard() {
  const t = useTranslations('HomePreview.nextSession');
  const { partner, opensAt } = SAMPLE_NEXT_SESSION;
  return (
    <section aria-labelledby="next-session" className={CARD}>
      <CardHeader
        id="next-session"
        title={t('title')}
        action={
          <Link href={SHELL_ROUTES.calendar} className={LINK}>
            <span className="md:hidden">{t('allSessions')}</span>
            <span className="hidden md:inline">{t('viewCalendar')}</span>
          </Link>
        }
      />
      <div className="flex flex-col gap-4 md:flex-row md:items-center">
        <div className="flex flex-1 items-start gap-3 md:items-center md:gap-4">
          <p className="flex h-14 w-[52px] shrink-0 flex-col items-center justify-center rounded-md bg-brand-soft">
            <span className="text-[11px] leading-4 font-semibold tracking-[0.88px] text-link uppercase">
              {t('day')}
            </span>
            <span className="text-h3 font-semibold text-info-fg">{t('date')}</span>
          </p>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="flex flex-wrap items-center gap-2">
              <span className="text-body-md font-medium text-fg">{t('topic')}</span>
              <span className={cn(PILL, 'bg-success-bg text-success-fg')}>{t('confirmed')}</span>
            </p>
            <p className="text-body-sm text-fg-secondary">{t('when')}</p>
            <p className="flex items-center gap-2">
              <Avatar initials={partner.initials} tone={partner.tone} size={24} />
              <span className="text-caption text-fg-secondary">
                {t('with', { name: partner.name })}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-col gap-2 md:items-end">
          <button
            type="button"
            disabled
            className={cn(
              buttonVariants({ variant: 'secondary', size: 'sm' }),
              'h-12 border-0 md:h-8',
            )}
          >
            <ShellIcon name="video" size={16} className="text-icon max-md:size-[18px]" />
            <span className="md:hidden">{t('joinOpensAt', { time: opensAt })}</span>
            <span className="hidden md:inline">{t('join')}</span>
          </button>
          <p className="hidden text-caption text-fg-tertiary md:block">
            {t('opensAt', { time: opensAt })}
          </p>
        </div>
      </div>
    </section>
  );
}

export function PartnersCard() {
  const t = useTranslations('HomePreview.partners');
  return (
    <section aria-labelledby="partners" className={CARD}>
      <CardHeader
        id="partners"
        title={t('title')}
        action={
          <Link href={SHELL_ROUTES.partners} className={LINK}>
            {t('seeAll')}
          </Link>
        }
      />
      {/* Phones: the cards scroll sideways and snap. */}
      <ul className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:snap-none md:grid-cols-3 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
        {SAMPLE_PARTNERS.map((partner) => (
          <li
            key={partner.id}
            className="flex w-[260px] shrink-0 snap-start flex-col gap-3 rounded-lg border border-line bg-surface p-4 md:w-auto"
          >
            <div className="flex items-center gap-3">
              <Avatar initials={partner.initials} tone={partner.tone} size={44} />
              <div className="flex min-w-0 flex-col">
                <p className="truncate text-body-md font-medium text-fg">{partner.name}</p>
                <p className="text-caption text-fg-secondary">{partner.meta}</p>
              </div>
            </div>
            <span className={cn(PILL, 'self-start bg-success-bg text-success-fg')}>
              {t('match', { percent: partner.match })}
            </span>
            <ul className="flex flex-1 flex-col gap-1">
              {partner.reasons.map((reason) => (
                <li key={reason} className="flex items-start gap-2 text-caption text-fg-secondary">
                  <ShellIcon name="check" size={14} className="mt-px text-icon-success" />
                  {reason}
                </li>
              ))}
            </ul>
            <Link
              href={SHELL_ROUTES.partners}
              aria-label={t('connectLabel', { name: partner.name })}
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'h-10 md:h-8')}
            >
              <ShellIcon name="plus" size={16} className="text-icon-strong" />
              {t('connect')}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** 64px ring: the arc draws itself once from 12 o'clock (stroke offset, reduced motion: none). */
function CompletionRing({ percent }: { percent: number }) {
  const radius = 29.12;
  const circumference = 2 * Math.PI * radius;
  return (
    <span className="relative grid size-16 shrink-0 place-items-center">
      <svg aria-hidden viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="5.76"
          className="stroke-subtle"
        />
        <circle
          cx="32"
          cy="32"
          r={radius}
          fill="none"
          strokeWidth="5.76"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - percent / 100)}
          className="stroke-action-primary motion-safe:animate-[ring-draw_700ms_var(--motion-ease-out)_backwards]"
          style={{ '--ring-from': circumference } as React.CSSProperties}
        />
      </svg>
      <span className="relative text-body-md font-medium text-fg">{percent}%</span>
    </span>
  );
}

export function ProfileCard() {
  const t = useTranslations('HomePreview.profile');
  const percent = SAMPLE_PROFILE_COMPLETION;
  return (
    <section aria-label={t('complete', { percent })} className={cn(CARD, 'hidden md:flex')}>
      <div className="flex items-center gap-4">
        <CompletionRing percent={percent} />
        <div className="flex flex-col gap-1">
          <p className="text-body-md font-medium text-fg">{t('complete', { percent })}</p>
          <p className="text-body-sm text-fg-secondary">{t('hint')}</p>
          <Link href={SHELL_ROUTES.profile} className={cn(LINK, 'self-start')}>
            {t('addPhoto')}
          </Link>
        </div>
      </div>
    </section>
  );
}

export function MyPlansCard() {
  const t = useTranslations('HomePreview.plans');
  const { videoMinutes, plan } = useShellData();
  if (plan !== 'free') return null;
  return (
    <section aria-labelledby="my-plans" className={CARD}>
      <CardHeader
        id="my-plans"
        title={t('title')}
        action={<span className={cn(PILL, 'bg-neutral-bg text-fg-secondary')}>{t('free')}</span>}
      />
      <div className="flex flex-col gap-2">
        <p className="flex justify-between gap-2 text-body-sm">
          <span className="text-fg-secondary">{t('videoMinutes')}</span>
          <span className="font-medium text-fg">
            {t('usage', { used: videoMinutes.used, limit: videoMinutes.limit })}
          </span>
        </p>
        <UsageBar
          used={videoMinutes.used}
          limit={videoMinutes.limit}
          label={t('videoMinutes')}
          className="h-2 bg-subtle"
          fillClassName="rounded-[4px]"
        />
        <p className="text-caption text-fg-tertiary">{t('resets', { date: SAMPLE_PLAN_RESET })}</p>
      </div>
      <Link href={SHELL_ROUTES.plans} className={cn(LINK, 'self-start')}>
        {t('compare')}
      </Link>
    </section>
  );
}
