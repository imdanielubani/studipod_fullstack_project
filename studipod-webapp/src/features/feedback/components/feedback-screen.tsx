'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { PageIntro } from '@/components/layout/page-intro';
import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { Avatar } from '@/features/app-shell/components/avatar';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { useSessionsToday } from '@/features/sessions/components/use-sessions-today';
import { SESSIONS_ROUTES } from '@/features/sessions/lib/sample-sessions';
import { toneFor, zoned } from '@/features/sessions/lib/session-mapper';
import { formatClock } from '@/lib/utilities/clock';

import type { FeedbackState } from '../api/contract';
import { useFeedbackQuery } from '../hooks/use-feedback';
import { dayAndTime, namesOf } from '../lib/feedback-format';
import { feedbackProblemOf, referenceOf } from '../lib/feedback-problems';
import { FeedbackForm } from './feedback-form';
import { BackToSessions, FeedbackLoading, FeedbackMessage } from './feedback-states';
import { FeedbackSummary } from './feedback-summary';
import { showDates } from '@/features/sessions/lib/session-dates';

type Sent = { isEdit: boolean; didReport: boolean };

/**
 * Rate your session (`/sessions/[sessionId]/feedback`): who and what the session was, then
 * the feedback form, the feedback already given (with Edit for 24 hours), or why it can't
 * be given. On phones it opens full-screen with Back to Sessions; on tablet and desktop a
 * breadcrumb leads back.
 */
export function FeedbackScreen({ sessionId }: { sessionId: string }) {
  // Moves the sample History onto today, so its dates (and the feedback window) are right.
  useSessionsToday();
  const t = useTranslations('Feedback');
  const query = useFeedbackQuery(sessionId);
  const [isEditing, setIsEditing] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);

  usePhonePageHeader({
    title: t('phoneTitle'),
    backHref: SESSIONS_ROUTES.list,
    hasTabBar: false,
  });

  return (
    <div className="flex min-h-full w-full min-w-0 flex-col gap-4 md:max-w-[720px] md:gap-5">
      <nav aria-label={t('breadcrumb')} className="hidden md:block">
        <ol className="flex items-center gap-2 text-body-md">
          <li>
            <Link
              href={SESSIONS_ROUTES.list}
              className="rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('breadcrumb')}
            </Link>
          </li>
          <li aria-hidden>
            <ShellIcon name="chev-right" size={16} className="text-icon" />
          </li>
          <li aria-current="page" className="truncate text-fg">
            {t('title')}
          </li>
        </ol>
      </nav>

      <PageIntro
        title={t('title')}
        description={t('intro')}
        keepsDescriptionOnPhone
        icon="sparkle"
      />

      {query.isPending ? (
        <FeedbackLoading />
      ) : query.isError ? (
        <LoadProblem error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="flex animate-enter flex-col gap-4 md:gap-5">
          <SessionCard state={query.data} />
          <FeedbackBody
            state={query.data}
            sent={sent}
            isEditing={isEditing}
            onEdit={() => {
              setSent(null);
              setIsEditing(true);
            }}
            onCancelEdit={() => setIsEditing(false)}
            onSaved={(didReport) => {
              setSent({ isEdit: isEditing, didReport });
              setIsEditing(false);
            }}
            onShowSummary={() => setSent(null)}
          />
        </div>
      )}
    </div>
  );
}

type FeedbackBodyProps = {
  state: FeedbackState;
  sent: Sent | null;
  isEditing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onSaved: (didReport: boolean) => void;
  /** From the thank-you card to the feedback as given. */
  onShowSummary: () => void;
};

function FeedbackBody({
  state,
  sent,
  isEditing,
  onEdit,
  onCancelEdit,
  onSaved,
  onShowSummary,
}: FeedbackBodyProps) {
  const t = useTranslations('Feedback');

  if (sent) {
    return (
      <FeedbackMessage
        icon="check-circle"
        tone="success"
        title={sent.isEdit ? t('sent.editedTitle') : t('sent.title')}
        body={sent.didReport ? `${t('sent.body')} ${t('sent.reported')}` : t('sent.body')}
        takesFocus
      >
        <BackToSessions />
        {state.feedback ? (
          <Button
            variant="secondary"
            size="md"
            onClick={onShowSummary}
            className="h-12 w-full md:h-10 md:w-auto"
          >
            {t('sent.view')}
          </Button>
        ) : null}
      </FeedbackMessage>
    );
  }

  switch (state.status) {
    case 'open':
      return (
        <FeedbackForm
          state={state}
          mode="give"
          onSaved={(_saved, didReport) => onSaved(didReport)}
        />
      );
    case 'given':
      return isEditing && state.canEdit ? (
        <FeedbackForm
          state={state}
          mode="edit"
          onSaved={(_saved, didReport) => onSaved(didReport)}
          onCancel={onCancelEdit}
        />
      ) : (
        <FeedbackSummary state={state} onEdit={onEdit} />
      );
    case 'closed': {
      const closed = state.closesAt ? dayAndTime(state.closesAt).date : '';
      return (
        <FeedbackMessage
          icon="clock"
          title={t('closed.title')}
          body={t('closed.body', { date: closed })}
        >
          <BackToSessions />
        </FeedbackMessage>
      );
    }
    case 'unavailable':
      return (
        <FeedbackMessage icon="info" title={t('unavailable.title')} body={t('unavailable.body')}>
          <BackToSessions />
        </FeedbackMessage>
      );
  }
}

/** Who and what: everyone else who took part, the session's title, date and time. */
function SessionCard({ state }: { state: FeedbackState }) {
  const t = useTranslations('Feedback');
  const { session, partners } = state;
  const start = zoned(session.startsAt);
  const end = zoned(session.endsAt);
  const shown = partners.slice(0, 3);
  return (
    <section
      aria-label={session.title}
      className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 md:p-6"
    >
      <span aria-hidden className="flex shrink-0 -space-x-3">
        {shown.map((partner) => (
          <Avatar
            key={partner.id}
            initials={partner.initials}
            photoUrl={partner.avatarUrl}
            tone={toneFor(partner.id)}
            size={48}
            className="ring-2 ring-surface"
          />
        ))}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-lg font-semibold break-words text-fg">{session.title}</p>
        {partners.length > 0 ? (
          <p className="text-body-md break-words text-fg-secondary">
            {t('with', { names: namesOf(partners) })}
          </p>
        ) : null}
        <p className="text-body-sm text-fg-tertiary">
          {t('when', {
            date: showDates(start.label),
            start: formatClock(start.clock),
            end: formatClock(end.clock),
            minutes: session.minutes,
          })}
        </p>
      </div>
    </section>
  );
}

function LoadProblem({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useTranslations('Feedback');
  const problem = feedbackProblemOf(error);
  if (problem === 'notFound') {
    return (
      <FeedbackMessage icon="calendar" title={t('notFound.title')} body={t('notFound.body')}>
        <BackToSessions />
      </FeedbackMessage>
    );
  }
  const reference = referenceOf(error);
  return (
    <FeedbackMessage
      icon={problem === 'offline' ? 'wifi-off' : 'alert'}
      tone="danger"
      title={t('error.title')}
      body={problem === 'offline' ? t('problems.offline') : t('error.body')}
      {...(reference ? { footnote: t('reference', { reference }) } : {})}
    >
      <Button size="md" onClick={onRetry} className="h-12 w-full md:h-10 md:w-auto">
        {t('error.retry')}
      </Button>
      <BackToSessions variant="secondary" />
    </FeedbackMessage>
  );
}
