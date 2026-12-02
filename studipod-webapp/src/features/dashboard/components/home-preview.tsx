'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import { dayPart, daysUntil, SAMPLE_EXAM, SAMPLE_TILES, type DayPart } from '../lib/sample-home';
import { MyPlansCard, NextSessionCard, PartnersCard, ProfileCard } from './home-cards';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-09-15" → "15 Sep 2027" (by hand: en-GB formatting writes "Sept"). */
function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  return `${day} ${MONTHS[(month ?? 1) - 1]} ${year}`;
}

const noop = () => () => undefined;

/** Time of day on the device; the server renders the afternoon greeting and the client corrects it. */
function useDayPart(): DayPart {
  return useSyncExternalStore(
    noop,
    () => dayPart(new Date().getHours()),
    () => 'afternoon',
  );
}

function useDaysToGo(): number {
  return useSyncExternalStore(
    noop,
    () => daysUntil(SAMPLE_EXAM.date),
    () => daysUntil(SAMPLE_EXAM.date, new Date(Date.parse('2026-12-02T12:00:00Z'))),
  );
}

/**
 * Example Home inside the shell (layout patterns: welcome band, four tiles, next session,
 * recommended partners, profile completion, plan usage). The real Home is design 12.
 *
 * Motion: the band and cards rise in one after another the first time the page opens.
 */
export function HomePreview() {
  const t = useTranslations('HomePreview');
  const firstName = useSessionStore((state) => state.session?.candidate.firstName);
  const part = useDayPart();
  const days = useDaysToGo();
  const greeting = firstName ? t(`greeting.${part}`, { name: firstName }) : t('greeting.noName');

  return (
    <div className="flex enter-stagger flex-col gap-4 md:gap-6">
      <section
        aria-labelledby="home-greeting"
        className="flex flex-col gap-4 overflow-hidden rounded-xl border border-line-brand bg-linear-to-r from-[#dbebff] to-[#f0f7ff] p-4 md:gap-5 md:rounded-2xl md:p-6"
      >
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
          <div className="flex flex-1 flex-col gap-1">
            <h1
              id="home-greeting"
              className="text-h3 font-semibold text-heading-brand md:text-h2 md:font-semibold"
            >
              {greeting}
            </h1>
            <p className="text-body-sm text-fg-secondary md:text-body-md">
              <span className="md:hidden">
                {t('examLineShort', { exam: SAMPLE_EXAM.name, days })}
              </span>
              <span className="hidden md:inline">
                {t('examLine', {
                  exam: SAMPLE_EXAM.name,
                  date: formatDate(SAMPLE_EXAM.date),
                  days,
                })}
              </span>
            </p>
          </div>
          <div role="group" aria-label={t('quickActions')} className="flex gap-2">
            <QuickAction href={SHELL_ROUTES.partners} icon="search-user" primary>
              {t('findPartner')}
            </QuickAction>
            <QuickAction href={SHELL_ROUTES.sessions} icon="video">
              {t('practiseNow')}
            </QuickAction>
            <QuickAction
              href={SHELL_ROUTES.calendar}
              icon="calendar"
              className="hidden md:inline-flex"
            >
              {t('bookSession')}
            </QuickAction>
          </div>
        </div>
        <ul className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
          {SAMPLE_TILES.map((tile) => (
            <li
              key={tile.id}
              className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-3 md:gap-2 md:p-4"
            >
              <p className="flex items-center gap-2 text-caption font-medium text-fg-secondary">
                <ShellIcon name={tile.icon} size={14} className="text-icon-brand md:size-4" />
                <span className="md:hidden">{t(`tiles.${tile.id}.short`)}</span>
                <span className="hidden md:inline">{t(`tiles.${tile.id}.label`)}</span>
              </p>
              <p className="text-h3 font-semibold text-fg md:text-h2 md:font-bold">
                {tile.id === 'practice' ? t('tiles.practice.value', tile.values) : tile.value}
              </p>
              <p className="text-caption text-fg-tertiary">
                <span className="md:hidden">{t(`tiles.${tile.id}.helperShort`, tile.values)}</span>
                <span className="hidden md:inline">
                  {t(`tiles.${tile.id}.helper`, tile.values)}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <div className="flex flex-col gap-4 md:gap-6 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
          <NextSessionCard />
          <PartnersCard />
        </div>
        <div className="flex flex-col gap-4 md:gap-6 lg:w-[352px] lg:shrink-0">
          <ProfileCard />
          <MyPlansCard />
        </div>
      </div>
    </div>
  );
}

type QuickActionProps = {
  href: typeof SHELL_ROUTES.home;
  icon: 'search-user' | 'video' | 'calendar';
  primary?: boolean;
  className?: string;
  children: React.ReactNode;
};

function QuickAction({ href, icon, primary = false, className, children }: QuickActionProps) {
  return (
    <Link
      href={href}
      className={cn(
        buttonVariants({ variant: primary ? 'primary' : 'secondary', size: 'md' }),
        'flex-1 px-3 md:flex-none md:px-4',
        className,
      )}
    >
      <ShellIcon
        name={icon}
        size={18}
        className={cn('max-md:size-4', primary ? 'text-on-brand' : 'text-icon-strong')}
      />
      {children}
    </Link>
  );
}
