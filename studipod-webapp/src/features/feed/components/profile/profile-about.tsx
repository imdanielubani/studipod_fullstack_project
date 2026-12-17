'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import type { ExamSitting } from './profile-data';

export type AboutRow = { id: string; label: string; value: string };

export type AboutContent = {
  exam: { name: string; sitting: ExamSitting } | null;
  subjects: readonly string[];
  weakAreas: readonly string[];
  details: readonly AboutRow[];
  /** "You and Chidi": how you are linked (other people's profiles only). */
  relation?: { title: string; line: string; icon: 'users' | 'clock' | 'user' };
};

function AboutCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4 md:gap-4 md:p-5">
      <h3 className="text-body-lg font-semibold text-fg">{title}</h3>
      {children}
    </section>
  );
}

function Chips({ items, tone }: { items: readonly string[]; tone: 'neutral' | 'danger' }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((item) => (
        <li
          key={item}
          className={cn(
            'rounded-full px-3 py-1 text-body-sm font-medium',
            tone === 'neutral'
              ? 'bg-subtle text-fg'
              : 'border border-danger-subtle bg-danger-bg text-danger-fg',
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
  return (
    <AboutCard title={t('exam')}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="flex size-14 shrink-0 flex-col items-center justify-center rounded-lg bg-danger-bg text-danger-fg"
        >
          <span className="text-[11px] leading-3 font-semibold tracking-[0.06em]">
            {exam.sitting.month}
          </span>
          <span className="text-h3 leading-7 font-semibold">{exam.sitting.day}</span>
        </span>
        <div className="flex min-w-0 flex-col">
          <p className="text-body-md font-medium text-fg">{exam.name}</p>
          <p className="text-body-sm text-fg-secondary">
            {t('examDay', { date: exam.sitting.date, time: t(exam.sitting.time) })}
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
    <div className="grid animate-enter items-start gap-3 max-md:px-4 md:gap-5 lg:grid-cols-2">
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
          <dl className="flex flex-col gap-3">
            {content.details.map((row) => (
              <div key={row.id} className="flex items-baseline justify-between gap-4">
                <dt className="shrink-0 text-body-sm text-fg-secondary md:text-body-md">
                  {row.label}
                </dt>
                <dd className="text-right text-body-sm text-fg md:text-body-md">{row.value}</dd>
              </div>
            ))}
          </dl>
        </AboutCard>
        {content.relation ? (
          <AboutCard title={content.relation.title}>
            <p className="flex items-center gap-2.5 text-body-md text-fg">
              <ShellIcon name={content.relation.icon} size={18} className="text-icon-brand" />
              {content.relation.line}
            </p>
          </AboutCard>
        ) : null}
      </div>
    </div>
  );
}
