'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { CARD, CardHeader, CardLink } from '@/features/dashboard/components/home-card';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import type { MyExam } from '../api';
import { isWeakArea } from '../lib/exam-detail-tabs';
import { useScheduleLabel } from './exam-dates';

/** "Physics & clinical measurement" → "Physics", for the one-line weak-areas note. */
function shortName(name: string): string {
  return name.split(/\s+/)[0] ?? name;
}

const WEAK_BADGE =
  'self-start rounded-full border border-brand-accent bg-brand-accent-soft px-2 py-0.5 text-caption font-medium whitespace-nowrap text-fg';

type ExamOverviewProps = {
  exam: MyExam;
  now: Date;
  /** Phones: a subject row opens the Subjects tab. */
  onOpenSubjects: () => void;
};

/**
 * Overview tab (design "Exam detail — overview"). From 1000px: preparation and subjects on
 * the left, upcoming sessions and exam details in a 352px column. Tablet: those two sit side
 * by side under the subjects. Phones: one column. Counts only, never scores. Partners and
 * sessions aren't connected yet, so they read 0 and nothing is booked.
 */
export function ExamOverview({ exam, now, onOpenSubjects }: ExamOverviewProps) {
  return (
    <div className="flex enter-stagger flex-col gap-4 md:gap-6 @min-[1000px]/exam:flex-row @min-[1000px]/exam:items-start">
      <div className="flex min-w-0 flex-1 flex-col gap-4 md:gap-6">
        <Preparation exam={exam} />
        <YourSubjects exam={exam} now={now} onOpenSubjects={onOpenSubjects} />
      </div>
      <div className="grid gap-4 md:grid-cols-2 md:gap-6 @min-[1000px]/exam:w-[352px] @min-[1000px]/exam:shrink-0 @min-[1000px]/exam:grid-cols-1">
        <Upcoming />
        <ExamFacts exam={exam} now={now} />
      </div>
    </div>
  );
}

function Preparation({ exam }: { exam: MyExam }) {
  const t = useTranslations('Exams.detail');
  const tStats = useTranslations('Exams.stats');
  const id = useId();
  const tiles = [
    { id: 'partners', value: 0, note: t('noPartners'), isGood: false },
    { id: 'sessions', value: 0, note: t('notPractised'), isGood: false },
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

function YourSubjects({ exam, onOpenSubjects }: ExamOverviewProps) {
  const t = useTranslations('Exams.detail');
  const id = useId();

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
                <tr key={subject}>
                  <th scope="row" className="py-3 pr-4 text-left font-normal">
                    <span className="flex flex-col gap-1">
                      <span className="text-body-md text-fg">{subject}</span>
                      {isWeakArea(exam.weakAreas, subject) ? (
                        <span className={WEAK_BADGE}>{t('weakArea')}</span>
                      ) : null}
                    </span>
                  </th>
                  <td className="py-3 text-center text-body-sm text-fg-secondary tabular-nums">
                    0
                  </td>
                  <td className="py-3 text-center text-body-sm whitespace-nowrap text-fg-secondary">
                    {t('notYet')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {/* Phones: each subject with a bar for its share of the sessions; opens the editor. */}
          <ul className="flex flex-col gap-3 md:hidden">
            {exam.subjects.map((subject) => {
              const isWeak = isWeakArea(exam.weakAreas, subject);
              return (
                <li key={subject}>
                  <button
                    type="button"
                    onClick={onOpenSubjects}
                    aria-label={t('subjectSessions', {
                      subject,
                      count: 0,
                    })}
                    className="flex w-full cursor-pointer flex-col gap-1 rounded-sm text-left focus-visible:shadow-focus focus-visible:outline-none"
                  >
                    <span className="flex w-full items-center gap-2">
                      <span className="min-w-0 flex-1 text-body-sm text-fg">{subject}</span>
                      <ShellIcon name="chev-right" size={16} className="text-icon" />
                    </span>
                    <span
                      aria-hidden
                      className="h-1.5 w-full overflow-hidden rounded-full bg-subtle"
                    >
                      <span
                        className={cn(
                          // Its share of the exam's sessions: none are recorded yet.
                          'block h-full w-[2%] origin-left rounded-full motion-safe:animate-[usage-grow_600ms_var(--motion-ease-out)_backwards]',
                          isWeak ? 'bg-brand-accent' : 'bg-action-primary',
                        )}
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

function Upcoming() {
  const t = useTranslations('Exams.detail');
  const id = useId();
  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader
        id={id}
        title={t('upcoming')}
        action={<CardLink href={SHELL_ROUTES.calendar}>{t('calendar')}</CardLink>}
      />
      <p className="text-body-sm text-fg-secondary">{t('noUpcoming')}</p>
    </section>
  );
}

function ExamFacts({ exam, now }: { exam: MyExam; now: Date }) {
  const t = useTranslations('Exams.detail');
  const tExams = useTranslations('Exams');
  const scheduleLabel = useScheduleLabel();
  const id = useId();
  const rows = [
    { label: t('country'), value: exam.countryName },
    ...(exam.organisation ? [{ label: t('examBody'), value: exam.organisation }] : []),
    { label: t('examDay'), value: scheduleLabel(exam, now, tExams('noExamDate')) },
  ];
  return (
    <section aria-labelledby={id} className={CARD}>
      <CardHeader id={id} title={t('details')} />
      <dl className="flex flex-col gap-4">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3 text-body-sm">
            <dt className="text-fg-secondary">{row.label}</dt>
            <dd className="text-right font-medium text-fg">{row.value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-caption text-fg-tertiary">{t('officialNote')}</p>
    </section>
  );
}
