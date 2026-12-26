'use client';

import { useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';
import { formatClock } from '@/lib/utilities/clock';

import type { UpcomingSession } from '../../lib/session-model';
import { CARD } from '../session-bits';
import { useExamChoices } from './details-step';
import {
  chosenTime,
  inviteesOf,
  NEW_SESSION_STEPS,
  type NewSessionDraft,
  type NewSessionStep,
} from './new-session-data';
import { showDates } from '../../lib/session-dates';

/**
 * Tablet and desktop stepper: numbered circles joined by lines. The current step is brand
 * blue, finished steps turn green with a tick and their line fills in.
 */
export function Stepper({ step }: { step: NewSessionStep }) {
  const t = useTranslations('Sessions.newSession.steps');
  const current = NEW_SESSION_STEPS.indexOf(step);
  return (
    <ol aria-label={t('label')} className="hidden items-center gap-3 md:flex">
      {NEW_SESSION_STEPS.map((name, index) => {
        const isDone = index < current;
        const isCurrent = index === current;
        return (
          <Fragment key={name}>
            {index > 0 ? (
              <li aria-hidden className="relative h-0.5 min-w-6 flex-1 rounded-full bg-line">
                <span
                  className={cn(
                    'absolute inset-0 origin-left rounded-full bg-success transition-transform duration-300 ease-out',
                    index <= current ? 'scale-x-100' : 'scale-x-0',
                  )}
                />
              </li>
            ) : null}
            <li
              aria-current={isCurrent ? 'step' : undefined}
              className="flex shrink-0 items-center gap-2"
            >
              <span
                aria-hidden
                className={cn(
                  'grid size-7 place-items-center rounded-full text-caption font-medium transition-colors duration-200 ease-out',
                  isDone && 'bg-success text-on-brand',
                  isCurrent && 'bg-action-primary text-on-brand',
                  !isDone && !isCurrent && 'bg-subtle text-fg-secondary',
                )}
              >
                {isDone ? (
                  <span className="grid animate-pop place-items-center">
                    <ShellIcon name="check" size={14} />
                  </span>
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={cn(
                  'text-body-md whitespace-nowrap',
                  isCurrent ? 'font-medium text-fg' : 'text-fg-secondary',
                )}
              >
                {t(name)}
                {isDone ? <span className="sr-only">, {t('done')}</span> : null}
              </span>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}

/** First names for copy: "Ifeoma", "Ifeoma and Tom". */
export function namesOf(draft: NewSessionDraft, key: 'firstName' | 'name' = 'firstName') {
  const people = inviteesOf(draft);
  const names = new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(
    people.map((person) => person[key]),
  );
  return { people, names, count: Math.max(1, people.length) };
}

function SummaryRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-caption text-fg-tertiary">{label}</dt>
      <dd className="text-body-sm font-medium break-words text-fg">{children}</dd>
    </div>
  );
}

/**
 * "Your session": fills in as choices are made. Beside the form on desktop, under it on
 * tablet; phones leave it out (the Review step shows the same details).
 */
export function SessionSummary({
  draft,
  clash,
}: {
  draft: NewSessionDraft;
  clash: UpcomingSession | null;
}) {
  const t = useTranslations('Sessions.newSession.summary');
  const tDetails = useTranslations('Sessions.newSession.details');
  const { people } = namesOf(draft, 'name');
  const { group } = useExamChoices(draft.exam);
  const time = chosenTime(draft);
  const notChosen = <span className="font-normal text-fg-tertiary">{t('notChosen')}</span>;

  const visibility = {
    private: t('private'),
    group: t('group', { group }),
    open: t('open', { exam: draft.exam }),
  }[draft.visibility];

  let when: ReactNode = notChosen;
  if (draft.type === 'now') when = t('now');
  else if (clash && time) {
    when = (
      <span className="text-danger-fg">
        {t('clashes', {
          ...time,
          date: showDates(time.date),
          start: formatClock(time.start),
          end: formatClock(time.end),
        })}
      </span>
    );
  } else if (time)
    when = `${showDates(time.date)} · ${formatClock(time.start)}–${formatClock(time.end)}`;

  return (
    <aside
      aria-labelledby="new-session-summary"
      className={cn(CARD, 'hidden animate-enter flex-col gap-4 p-5 md:flex lg:sticky lg:top-6')}
    >
      <h2 id="new-session-summary" className="text-h4 font-semibold text-fg">
        {t('title')}
      </h2>
      <dl className="flex flex-col gap-3">
        <SummaryRow label={t('type')}>
          {draft.type === 'now' ? tDetails('now') : tDetails('scheduled')}
        </SummaryRow>
        <SummaryRow label={t('exam')}>{draft.exam}</SummaryRow>
        <SummaryRow label={t('subject')}>{draft.subject ?? notChosen}</SummaryRow>
        <SummaryRow label={t('length')}>{t('lengthValue', { minutes: draft.minutes })}</SummaryRow>
        <SummaryRow label={t('visibility')}>{visibility}</SummaryRow>
        <SummaryRow label={t('who')}>
          {people.length > 0 ? people.map((person) => person.name).join(', ') : notChosen}
        </SummaryRow>
        <SummaryRow label={t('when')}>{when}</SummaryRow>
      </dl>
      <p className="text-caption text-fg-tertiary">{t('footnote')}</p>
    </aside>
  );
}

/**
 * The step's actions: in the card on tablet and desktop (secondary left, primary right); a
 * bar fixed to the bottom on phones, primary filling the rest of the row.
 */
export function StepActions({ children }: { children: ReactNode }) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 md:justify-between md:pt-2',
        'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-20 max-md:border-t max-md:border-line max-md:bg-surface max-md:px-4 max-md:pt-3 max-md:pb-[max(12px,env(safe-area-inset-bottom))]',
        'max-md:[&>*:last-child]:flex-1',
      )}
    >
      {children}
    </div>
  );
}
