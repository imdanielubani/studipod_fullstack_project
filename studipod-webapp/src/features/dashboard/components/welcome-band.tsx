'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { formatExamDate, formatTime } from '../lib/format';
import {
  dayPart,
  daysUntil,
  GETTING_STARTED,
  SAMPLE_EXAM,
  SAMPLE_TILES,
  SAMPLE_UNREAD_CONVERSATIONS,
  SAMPLE_WEEKLY_GOAL,
  type HomeTile,
  type SessionTiming,
} from '../lib/sample-home';

type WelcomeBandProps = {
  firstName?: string;
  now: Date;
  session: SessionTiming;
  /** A new candidate sees the getting-started steps instead of this week's numbers. */
  isNewCandidate: boolean;
  /** Booking stays locked until the email address is verified. */
  canBook: boolean;
};

/**
 * Welcome band (design "Welcome band"): greeting and exam countdown, quick actions, then
 * this week's four tiles, or the three getting-started steps for a new candidate. Phones get
 * one full-width "Find a partner" and a 2×2 grid; the band lays out by its own width, so the
 * tiles sit four across once there is room (wide laptop and desktop).
 */
export function WelcomeBand({
  firstName,
  now,
  session,
  isNewCandidate,
  canBook,
}: WelcomeBandProps) {
  const t = useTranslations('Home');
  const lockedNoteId = useId();
  const days = daysUntil(SAMPLE_EXAM.date, now);

  let title = firstName
    ? t(`greeting.${dayPart(now.getHours())}`, { name: firstName })
    : t('greeting.noName');
  if (isNewCandidate) {
    title = firstName ? t('welcomeNew', { name: firstName }) : t('welcomeNewNoName');
  }

  return (
    <section
      aria-labelledby="home-greeting"
      className="flex flex-col gap-4 overflow-hidden rounded-xl border border-line-brand bg-linear-to-r from-[#dbebff] to-[#f0f7ff] p-4 md:gap-5 md:rounded-2xl md:p-6"
    >
      <div className="flex flex-col gap-4 md:gap-5 @min-[880px]/home:flex-row @min-[880px]/home:items-center">
        <div className="flex flex-1 flex-col gap-1">
          <h1
            id="home-greeting"
            className="text-h3 font-semibold text-heading-brand md:text-h2 md:font-semibold"
          >
            {title}
          </h1>
          <p className="text-body-sm text-fg-secondary md:text-body-md">
            {isNewCandidate ? (
              <>
                <span className="md:hidden">{t('welcomeNewBodyShort')}</span>
                <span className="hidden md:inline">{t('welcomeNewBody')}</span>
              </>
            ) : (
              <>
                <span className="md:hidden">
                  {t('examLineShort', { exam: SAMPLE_EXAM.name, days })}
                </span>
                <span className="hidden md:inline">
                  {t('examLine', {
                    exam: SAMPLE_EXAM.name,
                    date: formatExamDate(SAMPLE_EXAM.date),
                    days,
                  })}
                </span>
              </>
            )}
          </p>
        </div>
        <div role="group" aria-label={t('quickActions')} className="flex gap-2">
          <Link
            href={SHELL_ROUTES.partners}
            className={cn(buttonVariants({ size: 'md' }), 'flex-1 max-md:h-12 md:flex-none')}
          >
            <ShellIcon name="search-user" size={18} />
            {t('findPartner')}
          </Link>
          {canBook ? (
            <Link
              href={SHELL_ROUTES.calendar}
              className={cn(
                buttonVariants({ variant: 'secondary', size: 'md' }),
                'hidden md:inline-flex',
              )}
            >
              <ShellIcon name="calendar" size={18} className="text-icon-strong" />
              {t('bookSession')}
            </Link>
          ) : (
            <>
              <button
                type="button"
                disabled
                aria-describedby={lockedNoteId}
                className={cn(
                  buttonVariants({ variant: 'secondary', size: 'md' }),
                  'hidden border-0 md:inline-flex',
                )}
              >
                <ShellIcon name="calendar" size={18} />
                {t('bookSession')}
              </button>
              <span id={lockedNoteId} className="sr-only">
                {t('bookLocked')}
              </span>
            </>
          )}
        </div>
      </div>

      {isNewCandidate ? (
        <GettingStarted />
      ) : (
        <ul
          aria-label={t('tiles.label')}
          className="grid grid-cols-2 gap-2 md:gap-4 @min-[880px]/home:grid-cols-4"
        >
          {SAMPLE_TILES.map((tile) => (
            <Tile key={tile.id} tile={tile} session={session} />
          ))}
        </ul>
      )}
    </section>
  );
}

function Tile({ tile, session }: { tile: HomeTile; session: SessionTiming }) {
  const t = useTranslations('Home.tiles');
  const values = {
    goal: SAMPLE_WEEKLY_GOAL,
    count: SAMPLE_UNREAD_CONVERSATIONS,
    day: session.day,
    time: formatTime(session.start),
  };
  const value = tile.id === 'practice' ? t('practice.value', { hours: tile.value }) : tile.value;
  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong md:gap-2 md:p-4">
      <p className="flex items-center gap-2 text-caption font-medium text-fg-secondary">
        <ShellIcon name={tile.icon} size={16} className="text-icon-brand max-md:size-3.5" />
        <span className="md:hidden">{t(`${tile.id}.short`)}</span>
        <span className="hidden md:inline">{t(`${tile.id}.label`)}</span>
      </p>
      <p className="text-h3 font-semibold text-fg md:text-h2 md:font-bold">{value}</p>
      <p className="text-caption text-fg-tertiary">
        <span className="md:hidden">{t(`${tile.id}.helperShort`, values)}</span>
        <span className="hidden md:inline">{t(`${tile.id}.helper`, values)}</span>
      </p>
    </li>
  );
}

/**
 * Getting started (new candidate, tablet and desktop): three numbered steps, the current
 * one outlined in blue with a filled number. Phones skip it; the band's button is the step.
 */
function GettingStarted() {
  const t = useTranslations('Home.gettingStarted');
  return (
    <ol
      aria-label={t('label')}
      className="hidden flex-col gap-3 md:flex @min-[880px]/home:flex-row @min-[880px]/home:items-stretch"
    >
      {GETTING_STARTED.map((step, index) => {
        const isCurrent = index === 0;
        return (
          <li
            key={step}
            aria-current={isCurrent ? 'step' : undefined}
            className={cn(
              'flex flex-1 items-start gap-3 rounded-lg border bg-surface p-4',
              isCurrent ? 'border-focus' : 'border-line',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'grid size-7 shrink-0 place-items-center rounded-full text-caption font-medium',
                isCurrent ? 'bg-action-primary text-on-brand' : 'bg-subtle text-fg-secondary',
              )}
            >
              {index + 1}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <p className="text-body-md font-medium text-fg">
                {t(`${step}.title`)}
                {isCurrent ? <span className="sr-only"> ({t('current')})</span> : null}
              </p>
              <p className="text-body-sm text-fg-secondary">{t(`${step}.body`)}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
