'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { cn } from '@/lib/utilities/cn';

import { gmtLabel, MY_EXAMS, type Candidate } from '../../lib/sample-partners';
import { PersonAvatar, Pill } from '../partner-bits';
import { CompatibilityPanel } from './compatibility-panel';
import { ExamDaysCalendar } from './exam-days-calendar';

export type ProfileRelation =
  { kind: 'none' } | { kind: 'requested' } | { kind: 'connected'; since: string; sessions: number };

type ProfileDialogProps = {
  profile: Candidate | null;
  relation: ProfileRelation;
  onClose: () => void;
  onConnect: (profile: Candidate) => void;
  /** Opened from their conversation: Message is left out, Book a session stays. */
  isInConversation?: boolean;
};

/**
 * A candidate's profile (design "profile preview (popup)"): a centred 880px popup on
 * tablet and desktop, a tall centred card on phones (scrolling inside). Header with the online and exam pills, three
 * stats, about, subjects, weak areas and their exam days on the left; compatibility and
 * why you match on the right. Not connected: Message is locked and Connect is the action.
 * Connected (design "profile, connected partner"): Message and Book a session.
 */
export function ProfileDialog({
  profile,
  relation,
  onClose,
  onConnect,
  isInConversation = false,
}: ProfileDialogProps) {
  const titleId = useId();
  // Keep the last profile while the closing animation plays.
  const [shown, setShown] = useState(profile);
  if (profile && profile !== shown) setShown(profile);

  return (
    <Dialog
      open={profile !== null}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[min(880px,calc(100vw-48px))] md:overflow-y-auto"
      contentClassName="gap-5 pb-0 md:gap-6 md:pb-0"
    >
      {shown ? (
        <ProfileBody
          profile={shown}
          relation={relation}
          titleId={titleId}
          onClose={onClose}
          onConnect={() => onConnect(shown)}
          isInConversation={isInConversation}
        />
      ) : null}
    </Dialog>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-body-md font-semibold text-fg">{title}</h3>
      {children}
    </section>
  );
}

type ProfileBodyProps = {
  profile: Candidate;
  relation: ProfileRelation;
  titleId: string;
  onClose: () => void;
  onConnect: () => void;
  isInConversation: boolean;
};

function ProfileBody({
  profile,
  relation,
  titleId,
  onClose,
  onConnect,
  isInConversation,
}: ProfileBodyProps) {
  const t = useTranslations('Partners');
  const examName = MY_EXAMS.find((exam) => exam.id === profile.exam)?.name ?? '';
  const isConnected = relation.kind === 'connected';

  const stats = [
    { value: String(profile.sessions), label: t('profile.sessions') },
    {
      value: `${Math.round((profile.attendance.attended / profile.attendance.booked) * 100)}%`,
      label: t('profile.attendance', profile.attendance),
    },
    { value: profile.replyTime, label: t('profile.reply') },
  ];

  return (
    <>
      <header className="flex flex-col items-center gap-3 text-center md:flex-row md:items-start md:gap-4 md:text-left">
        <PersonAvatar
          initials={profile.initials}
          tone={profile.tone}
          size={72}
          isOnline={profile.isOnline}
          className="[&>span:last-child]:size-4"
        />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 md:items-start">
          <h2 id={titleId} className="text-h3 font-semibold text-fg md:text-h2">
            {profile.name}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            <span className="md:hidden">
              {t('profile.headlineShort', {
                profession: profile.profession,
                specialty: profile.specialty,
                city: profile.city,
                time: profile.localTime,
              })}
            </span>
            <span className="hidden md:inline">
              {t('profile.headline', {
                profession: profile.profession,
                specialty: profile.specialty,
                city: profile.city,
                country: profile.countryLabel,
                time: profile.localTime,
                gmt: gmtLabel(profile.gmtOffset),
              })}
            </span>
          </p>
          <div className="flex flex-wrap justify-center gap-2 md:justify-start">
            <Pill tone="success" className="md:hidden">
              {t('card.match', { percent: profile.match })}
            </Pill>
            {profile.isOnline ? <Pill tone="success">{t('card.online')}</Pill> : null}
            <Pill tone="neutral">
              {t('profile.examBadge', { exam: examName, date: profile.examDate })}
            </Pill>
          </div>
          {isConnected ? (
            <p className="flex items-center gap-1.5 text-caption font-medium text-success-fg">
              <ShellIcon name="check" size={14} />
              {t('profile.connectedSince', {
                since: relation.since,
                count: relation.sessions,
              })}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="absolute top-3 right-3 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-icon-strong transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none md:static md:-mt-1 md:-mr-2 md:size-9"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </header>

      <div className="flex flex-col gap-5 md:flex-row md:items-start md:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <dl className="grid grid-cols-3 gap-2 md:gap-3">
            {stats.map((stat) => (
              <div
                key={stat.label}
                className="flex flex-col-reverse gap-0.5 rounded-xl bg-canvas p-3"
              >
                <dt className="text-caption text-fg-secondary">{stat.label}</dt>
                <dd className="text-h4 font-semibold text-fg">{stat.value}</dd>
              </div>
            ))}
          </dl>

          <div className="md:hidden">
            <CompatibilityPanel profile={profile} />
          </div>

          <Section title={t('profile.about')}>
            <p className="text-body-md text-fg-secondary">{profile.about}</p>
          </Section>

          <Section title={t('profile.subjects')}>
            <ul className="flex flex-wrap gap-2">
              {profile.subjects.map((subject) => (
                <li key={subject}>
                  <Pill tone="neutral" className="text-fg">
                    {subject}
                  </Pill>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('profile.weakAreas')}>
            <ul className="flex flex-wrap gap-2">
              {profile.weakAreas.map((area) => (
                <li key={area}>
                  <span className="inline-flex rounded-full border border-danger bg-danger-bg px-2 py-0.5 text-caption font-medium text-danger-fg">
                    {area}
                  </span>
                </li>
              ))}
            </ul>
          </Section>

          <Section title={t('profile.examDays')}>
            <ExamDaysCalendar days={profile.examDays} firstName={profile.firstName} />
            <p className="text-caption text-fg-tertiary">
              {t('profile.examDaysNote', { firstName: profile.firstName })}
            </p>
          </Section>

          <p className="text-caption text-fg-tertiary">
            {t('profile.meta', { languages: profile.languageLabels, since: profile.memberSince })}
          </p>
        </div>

        <div className="hidden w-[280px] shrink-0 md:block">
          <CompatibilityPanel profile={profile} />
        </div>
      </div>

      <ProfileActions
        profile={profile}
        relation={relation}
        onConnect={onConnect}
        isInConversation={isInConversation}
      />
    </>
  );
}

type ProfileActionsProps = {
  profile: Candidate;
  relation: ProfileRelation;
  onConnect: () => void;
  isInConversation: boolean;
};

/** Sticky footer: stays in reach while the profile scrolls. */
function ProfileActions({ profile, relation, onConnect, isInConversation }: ProfileActionsProps) {
  const t = useTranslations('Partners.profile');
  const isConnected = relation.kind === 'connected';
  const noteId = useId();

  return (
    <footer className="sticky bottom-0 -mx-5 flex flex-col gap-2 border-t border-line bg-surface px-5 pt-3 pb-5 md:-mx-6 md:px-6 md:pb-6">
      <div className="flex gap-3 md:justify-end">
        {isConnected ? (
          <>
            {isInConversation ? null : (
              <Link
                href={SHELL_ROUTES.messages}
                className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1 md:flex-none')}
              >
                <ShellIcon name="message" size={18} />
                {t('message')}
              </Link>
            )}
            <Link
              href={SHELL_ROUTES.sessions}
              className={cn(
                buttonVariants({ variant: isInConversation ? 'secondary' : 'primary' }),
                'flex-1 md:flex-none',
              )}
            >
              <ShellIcon name="calendar" size={18} />
              {t('book')}
            </Link>
          </>
        ) : (
          <>
            <button
              type="button"
              aria-disabled
              aria-describedby={noteId}
              className={cn(
                buttonVariants({ variant: 'secondary' }),
                'flex-1 cursor-not-allowed border-0 bg-action-disabled text-fg-disabled hover:bg-action-disabled md:flex-none',
              )}
            >
              <ShellIcon name="message" size={18} />
              {t('message')}
            </button>
            {relation.kind === 'requested' ? (
              <button
                type="button"
                aria-disabled
                className={cn(
                  buttonVariants({ variant: 'secondary' }),
                  'flex-1 animate-fade-in cursor-default border-0 bg-success-bg text-success-fg hover:bg-success-bg md:flex-none',
                )}
              >
                <ShellIcon name="check" size={18} />
                {t('requested')}
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnect}
                data-autofocus
                className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1 md:flex-none')}
              >
                <ShellIcon name="plus" size={18} />
                {t('connect')}
              </button>
            )}
          </>
        )}
      </div>
      {isConnected ? null : (
        <p id={noteId} className="text-center text-caption text-fg-tertiary md:text-left">
          {t('messageLocked', { firstName: profile.firstName })}
        </p>
      )}
    </footer>
  );
}
