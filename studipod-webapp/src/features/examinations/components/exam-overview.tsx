'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { CARD, CardHeader, CardLink } from '@/features/dashboard/components/home-card';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { formatExamDate, formatTime, formatWeekday } from '@/features/dashboard/lib/format';
import { cn } from '@/lib/utilities/cn';

import {
  isWeakArea,
  practisedTime,
  subjectShare,
  type ExamSubject,
  type SampleExam,
  type UpcomingSession,
} from '../lib/sample-exams';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function daysFrom(now: Date, days: number, hour = 0): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour);
}

/** "Fri 20 Nov". */
function formatShortDay(date: Date): string {
  return `${formatWeekday(date)} ${date.getDate()} ${MONTHS[date.getMonth()]}`;
}

/** "Physics & clinical measurement" → "Physics", for the one-line weak-areas note. */
function shortName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

const WEAK_BADGE =
  'self-start rounded-full border border-brand-accent bg-brand-accent-soft px-2 py-0.5 text-caption font-medium whitespace-nowrap text-fg';

type ExamOverviewProps = {
  exam: SampleExam;
  now: Date;
  /** Phones: a subject row opens the Subjects tab. */
  onOpenSubjects: () => void;
};

/**
 * Overview tab (design "Exam detail — overview"). From 1000px: preparation and subjects on
 * the left, upcoming sessions and exam details in a 352px column. Tablet: those two sit side
 * by side under the subjects. Phones: one column. Counts only, never scores.
 */
export function ExamOverview({ exam, now, onOpenSubjects }: ExamOverviewProps) {
  return (
    <div className="flex enter-stagger flex-col gap-4 md:gap-6 @min-[1000px]/exam:flex-row @min-[1000px]/exam:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
        <Preparation exam={exam} />
        <YourSubjects exam={exam} now={now} onOpenSubjects={onOpenSubjects} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6 @min-[1000px]/exam:w-[352px] @min-[1000px]/exam:shrink-0 @min-[1000px]/exam:grid-cols-1">
        <Upcoming sessions={exam.upcoming} now={now} />
        <ExamFacts exam={exam} />
      </div>
    </div>
  );
}

function Preparation({ exam }: { exam: SampleExam }) {
  const t = useTranslations('Exams.detail');
  const tStats = useTranslations('Exams.stats');
  const id = useId();
  const time = practisedTime(exam.practisedMinutes);
  const tiles = [
    {
      id: 'partners',
      value: exam.partners.length,
      note: exam.partners.length > 0 ? exam.partners.join(', ') : t('noPartners'),
      isGood: exam.partners.length > 0,
    },
    {
      id: 'sessions',
      value: exam.sessions,
      note: exam.sessions > 0 ? t('practised', time) : t('notPractised'),
      isGood: false,
    },
    {
      id: 'weakAreas',
      value: exam.weakAreas.length,
      note: exam.weakAreas.length > 0 ? exam.weakAreas.map(shortName).join(', ') : t('noWeakAreas'),
      isGood: false,
    },
  ] as const;

  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader id={id} title={t('preparation')} />
      <dl className="grid grid-cols-2 gap-2 md:grid-cols-3 md:gap-4">
        {tiles.map((tile) => (
          <div
            key={tile.id}
            className="flex min-w-0 flex-col gap-1 rounded-lg bg-canvas p-3 md:p-4"
          >
            <dt className="text-caption text-fg-secondary">
              {tStats(tile.id, { count: tile.value })}
            </dt>
            <dd className="order-first text-h4 font-semibold text-fg tabular-nums md:order-none md:text-h3">
              {tile.value}
            </dd>
            <dd
              className={cn(
                'hidden truncate text-caption md:block',
                tile.isGood ? 'text-success-fg' : 'text-fg-tertiary',
              )}
            >
              {tile.note}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function YourSubjects({ exam, now, onOpenSubjects }: ExamOverviewProps) {
  const t = useTranslations('Exams.detail');
  const id = useId();
  const lastPractised = (subject: ExamSubject) =>
    subject.lastPractisedDaysAgo === null
      ? t('notYet')
      : formatShortDay(daysFrom(now, -subject.lastPractisedDaysAgo));

  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader
        id={id}
        title={t('yourSubjects')}
        action={
          <button
            type="button"
            onClick={onOpenSubjects}
            className="hidden cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:inline"
          >
            {t('subjectsTab')}
          </button>
        }
      />
      {exam.subjects.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">{t('noSubjects')}</p>
      ) : (
        <>
          {/* Tablet and desktop: a table. */}
          <table className="hidden w-full text-left md:table">
            <thead>
              <tr className="border-b border-line text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase">
                <th scope="col" className="pb-3 font-semibold">
                  {t('subjectColumn')}
                </th>
                <th scope="col" className="w-20 pb-3 text-center font-semibold">
                  {t('sessionsColumn')}
                </th>
                <th scope="col" className="w-[120px] pb-3 text-center font-semibold">
                  {t('lastPractisedColumn')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {exam.subjects.map((subject) => (
                <tr key={subject.name}>
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span className="flex flex-col gap-1">
                      <span className="text-body-md text-fg">{subject.name}</span>
                      {isWeakArea(exam, subject.name) ? (
                        <span className={WEAK_BADGE}>{t('weakArea')}</span>
                      ) : null}
                    </span>
                  </th>
                  <td className="py-3 text-center text-body-sm text-fg-secondary tabular-nums">
                    {subject.sessions}
                  </td>
                  <td className="py-3 text-center text-body-sm whitespace-nowrap text-fg-secondary">
                    {lastPractised(subject)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phones: each subject with a bar for its share of the sessions; opens the editor. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {exam.subjects.map((subject) => {
              const isWeak = isWeakArea(exam, subject.name);
              return (
                <li key={subject.name}>
                  <button
                    type="button"
                    onClick={onOpenSubjects}
                    aria-label={t('subjectSessions', {
                      subject: subject.name,
                      count: subject.sessions,
                    })}
                    className="flex w-full cursor-pointer flex-col gap-1 rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    <span className="flex w-full items-center gap-2">
                      <span className="min-w-0 flex-1 text-body-sm text-fg">{subject.name}</span>
                      <ShellIcon name="chev-right" size={16} className="text-icon" />
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                    >
                      <span
                        className={cn(
                          'block h-full origin-left rounded-full motion-safe:animate-[usage-grow_600ms_var(--motion-ease-out)_backwards]',
                          isWeak ? 'bg-brand-accent' : 'bg-action-primary',
                        )}
                        style={{
                          width: `${Math.max(subjectShare(subject, exam.subjects) * 100, 2)}%`,
                        }}
                      />
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Upcoming({ sessions, now }: { sessions: readonly UpcomingSession[]; now: Date }) {
  const t = useTranslations('Exams.detail');
  const id = useId();
  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader
        id={id}
        title={t('upcoming')}
        action={<CardLink href={SHELL_ROUTES.calendar}>{t('calendar')}</CardLink>}
      />
      {sessions.length === 0 ? (
        <p className="text-body-sm text-fg-secondary">{t('noUpcoming')}</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {sessions.map((session) => {
            const start = daysFrom(now, session.inDays, session.hour);
            const isToday = session.inDays === 0;
            const day = isToday ? t('today') : formatShortDay(start);
            return (
              <li key={session.id} className="flex items-center gap-3">
                <span
                  aria-hidden
                  className={cn(
                    'flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-md font-semibold',
                    isToday ? 'bg-brand-soft' : 'bg-subtle',
                  )}
                >
                  <span
                    className={cn(
                      'text-[11px] leading-4 tracking-[0.88px] uppercase',
                      isToday ? 'text-link' : 'text-fg-tertiary',
                    )}
                  >
                    {formatWeekday(start)}
                  </span>
                  <span className={cn('text-h4', isToday ? 'text-info-fg' : 'text-fg')}>
                    {start.getDate()}
                  </span>
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <p className="truncate text-body-sm font-medium text-fg">{session.topic}</p>
                  <p className="truncate text-caption text-fg-secondary">
                    {day} · {formatTime(start)} · {session.partner}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function ExamFacts({ exam }: { exam: SampleExam }) {
  const t = useTranslations('Exams.detail');
  const id = useId();
  const rows = [
    { label: t('country'), value: exam.country },
    { label: t('examDay'), value: formatExamDate(exam.date) },
  ];
  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader id={id} title={t('details')} />
      <dl className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3 text-body-sm">
            <dt className="text-fg-secondary">{row.label}</dt>
            <dd className="font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-fg-tertiary">{t('officialNote')}</p>
    </section>
  );
}
