'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { ExamSitting } from './profile-data';
import { formatDatesInText } from '@/lib/utilities/date-text';

export type AboutRow = { id: string; label: string; value: string };

export type AboutContent = {
  exam: { name: string; sitting: ExamSitting } | null;
  subjects: readonly string[];
  weakAreas: readonly string[];
  details: readonly AboutRow[];
  /** "You and Chidi": how you are linked (other people's profiles only). */
  relation?: {
    title: string;
    rows: readonly { icon: 'users' | 'book'; line: string }[];
    /** Partners: Schedule a session under the rows. */
    scheduleHref?: Route;
  };
};

function AboutCard({
  title,
  children,
  className,
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'flex flex-col gap-2.5 rounded-lg border border-line bg-surface p-4 md:gap-3.5 md:rounded-xl md:p-5',
        className,
      )}
    >
      <h3 className="text-body-md font-medium text-fg md:text-body-lg md:font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function Chips({ items, tone }: { items: readonly string[]; tone: 'neutral' | 'danger' }) {
  return (
    <ul className="flex flex-wrap gap-1.5 md:gap-2">
      {items.map((item) => (
        <li
          key={item}
          className={cn(
            'rounded-full px-2.5 py-[5px] text-caption font-medium md:px-3 md:py-1.5',
            tone === 'neutral'
              ? 'bg-subtle text-fg'
              : 'bg-danger-bg text-danger-fg md:border md:border-danger-subtle',
          )}
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

function ExamCard({ exam }: { exam: NonNullable<AboutContent['exam']> }) {
  const t = useTranslations('Feed.PersonProfile.about');
  // Sample sittings are written out ("Wed 15 Sep 2027"); shown in the chosen date format.
  const sittingDate = formatDatesInText(exam.sitting.date);
  return (
    <AboutCard title={t('exam')}>
      <p className="text-body-sm text-fg md:hidden">
        {exam.sitting.time
          ? t('examLine', {
              name: exam.name,
              date: sittingDate,
              time: t(`timeLower.${exam.sitting.time}`),
            })
          : t('examLineOnly', { name: exam.name, date: sittingDate })}
      </p>
      <div className="flex items-center gap-3 max-md:hidden">
        <span
          aria-hidden
          className="flex size-14 shrink-0 flex-col items-center justify-center rounded-lg bg-danger-bg text-danger-fg"
        >
          <span className="text-[11px] leading-4 font-semibold tracking-[0.06em]">
            {exam.sitting.month}
          </span>
          <span className="text-h3 leading-7 font-semibold">{exam.sitting.day}</span>
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="text-body-md font-medium text-fg">{exam.name}</p>
          <p className="text-body-sm text-fg-secondary">
            {exam.sitting.time
              ? t('examDay', { date: sittingDate, time: t(exam.sitting.time) })
              : t('examDayOnly', { date: sittingDate })}
          </p>
        </div>
      </div>
    </AboutCard>
  );
}

/**
 * The About tab (design "Chidi Okafor (about)", "Your profile (about)"): Exam, Subjects and
 * Weak areas on the left, Details and how you're linked on the right; one column on phones.
 * It shows only what the person keeps in Settings, Profile.
 */
export function AboutCards({ content }: { content: AboutContent }) {
  const t = useTranslations('Feed.PersonProfile.about');
  return (
    <div className="grid animate-enter items-start gap-3 max-md:px-4 md:gap-5 md:pt-2 lg:grid-cols-2">
      <div className="flex flex-col gap-3 md:gap-5">
        {content.exam ? <ExamCard exam={content.exam} /> : null}
        {content.subjects.length > 0 ? (
          <AboutCard title={t('subjects')}>
            <Chips items={content.subjects} tone="neutral" />
          </AboutCard>
        ) : null}
        {content.weakAreas.length > 0 ? (
          <AboutCard title={t('weakAreas')}>
            <Chips items={content.weakAreas} tone="danger" />
          </AboutCard>
        ) : null}
      </div>
      <div className="flex flex-col gap-3 md:gap-5">
        <AboutCard title={t('details')}>
          <dl className="flex flex-col gap-2.5 md:gap-3.5">
            {content.details.map((row) => (
              <div key={row.id} className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-body-sm text-fg-secondary">{row.label}</dt>
                <dd className="text-right text-body-sm font-medium text-fg">{row.value}</dd>
              </div>
            ))}
          </dl>
        </AboutCard>
        {content.relation ? (
          <AboutCard title={content.relation.title} className="max-md:hidden">
            <ul className="flex flex-col gap-3.5">
              {content.relation.rows.map((row) => (
                <li key={row.line} className="flex items-center gap-2.5 text-body-sm text-fg">
                  <ShellIcon name={row.icon} size={18} className="shrink-0 text-icon-brand" />
                  {row.line}
                </li>
              ))}
            </ul>
            {content.relation.scheduleHref ? (
              <Link
                href={content.relation.scheduleHref}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 self-start rounded-md bg-action-primary px-4 text-body-md font-medium text-on-brand transition-colors duration-150 hover:bg-action-hover focus-visible:shadow-focus focus-visible:outline-none"
              >
                <ShellIcon name="calendar" size={18} />
                {t('schedule')}
              </Link>
            ) : null}
          </AboutCard>
        ) : null}
      </div>
    </div>
  );
}
