'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { formatExamDate, formatExamMonth, formatTime } from '../lib/format';
import { practiceAmount, type ExamLine } from '../lib/home-view';
import { dayPart, type HomeTileId, type SessionTiming } from '../lib/sample-home';

/** A tile's figure: still loading, failed (with Try again), or known. */
export type TileValue =
  | { status: 'loading' }
  | { status: 'error'; retry: () => void }
  | { status: 'ready'; value: number };

export type HomeTiles = Readonly<Record<HomeTileId, TileValue>>;

const TILE_ORDER: readonly { id: HomeTileId; icon: ShellIconName }[] = [
  { id: 'sessions', icon: 'video' },
  { id: 'practice', icon: 'clock' },
  { id: 'unread', icon: 'message' },
  { id: 'upcoming', icon: 'calendar' },
];

type WelcomeBandProps = {
  firstName?: string;
  now: Date;
  /** The main exam; null while it loads (`isExamLoading`) or when it can't be shown. */
  exam: ExamLine | null;
  isExamLoading?: boolean;
  /** The next booked session, or null when nothing is booked. */
  session: SessionTiming | null;
  /** This week's figures; `practice` is in minutes, `unread` counts conversations. */
  tiles: HomeTiles;
  /** A new candidate gets the welcome, and the tiles read zero with "None booked yet" etc. */
  isNewCandidate: boolean;
  /** Booking stays locked until the email address is verified. */
  canBook: boolean;
};

/**
 * Welcome band (design "Welcome band"): greeting and exam countdown, quick actions, then
 * this week's four tiles (zero, with what's missing, for a new candidate). Phones get one
 * full-width "Find a partner" and a 2×2 grid; the band lays out by its own width, so the
 * tiles sit four across once there is room (wide laptop and desktop).
 */
export function WelcomeBand({
  firstName,
  now,
  exam,
  isExamLoading = false,
  session,
  tiles,
  isNewCandidate,
  canBook,
}: WelcomeBandProps) {
  const t = useTranslations('Home');
  const lockedNoteId = useId();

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
              <ExamText exam={exam} isLoading={isExamLoading} />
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

      <ul
        aria-label={t('tiles.label')}
        className="grid grid-cols-2 gap-2 md:gap-4 @min-[880px]/home:grid-cols-4"
      >
        {TILE_ORDER.map((tile) => (
          <Tile
            key={tile.id}
            id={tile.id}
            icon={tile.icon}
            figure={tiles[tile.id]}
            session={session}
          />
        ))}
      </ul>
    </section>
  );
}

/** "Final FRCA · 15 Sep 2027 · 276 days to go", or as much of it as is known. */
function ExamText({ exam, isLoading }: { exam: ExamLine | null; isLoading: boolean }) {
  const t = useTranslations('Home');
  if (isLoading) {
    return (
      <span role="status" className="block py-1">
        <span className="sr-only">{t('examLoading')}</span>
        <Bone className="h-3.5 w-48 md:w-64" />
      </span>
    );
  }
  if (!exam) return <span className="animate-fade-in">{t('examLineFallback')}</span>;
  if (exam.kind === 'none') {
    return <span className="animate-fade-in">{t('examLineName', { exam: exam.name })}</span>;
  }
  if (exam.kind === 'month') {
    return (
      <span className="animate-fade-in">
        {t('examLineMonth', { exam: exam.name, month: formatExamMonth(exam.month) })}
      </span>
    );
  }
  return (
    <span className="animate-fade-in">
      <span className="md:hidden">{t('examLineShort', { exam: exam.name, days: exam.days })}</span>
      <span className="hidden md:inline">
        {t('examLine', { exam: exam.name, date: formatExamDate(exam.date), days: exam.days })}
      </span>
    </span>
  );
}

type TileProps = {
  id: HomeTileId;
  icon: ShellIconName;
  figure: TileValue;
  session: SessionTiming | null;
};

/**
 * One of this week's tiles. A figure of zero says what's missing instead ("None booked
 * yet"); Upcoming does too while nothing is booked. Loading shows bones; an error keeps
 * the tile with Try again.
 */
function Tile({ id, icon, figure, session }: TileProps) {
  const t = useTranslations('Home.tiles');
  const values = {
    day: session?.day ?? 'later',
    date: session?.date ?? '',
    time: session ? formatTime(session.start) : '',
  };
  const shown = figure.status === 'ready' ? figure.value : 0;
  const isEmpty = shown === 0 || (id === 'upcoming' && !session);

  let value: string | number = shown;
  if (id === 'practice') {
    const amount = practiceAmount(shown);
    value =
      amount.unit === 'minutes'
        ? t('practice.valueMinutes', { minutes: amount.minutes })
        : t('practice.value', { hours: amount.hours });
  }
  const helper = isEmpty ? t(`${id}.empty`) : t(`${id}.helper`, values);
  const helperShort = isEmpty ? t(`${id}.emptyShort`) : t(`${id}.helperShort`, values);

  return (
    <li className="flex flex-col gap-1 rounded-lg border border-line bg-surface p-3 transition-[border-color,box-shadow] duration-150 ease-out hover:border-line-strong md:gap-2 md:p-4">
      <p className="flex items-center gap-2 text-caption font-medium text-fg-secondary">
        <ShellIcon name={icon} size={16} className="text-icon-brand max-md:size-3.5" />
        <span className="md:hidden">{t(`${id}.short`)}</span>
        <span className="hidden md:inline">{t(`${id}.label`)}</span>
      </p>
      {figure.status === 'loading' ? (
        <span role="status" className="flex flex-col gap-2 py-1">
          <span className="sr-only">{t('loading')}</span>
          <Bone className="h-6 w-10 md:h-7" />
          <Bone className="h-2.5 w-20" />
        </span>
      ) : null}
      {figure.status === 'error' ? (
        <p className="flex animate-fade-in flex-col items-start gap-1 text-caption text-fg-secondary">
          {t('failed')}
          <button
            type="button"
            onClick={figure.retry}
            className="rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('retry')}
          </button>
        </p>
      ) : null}
      {figure.status === 'ready' ? (
        <>
          <p className="animate-fade-in text-h3 font-semibold text-fg md:text-h2 md:font-bold">
            {value}
          </p>
          <p className="text-caption text-fg-tertiary">
            <span className="md:hidden">{helperShort}</span>
            <span className="hidden md:inline">{helper}</span>
          </p>
        </>
      ) : null}
    </li>
  );
}
