'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useLiveMessages } from '@/features/messaging/hooks/use-live-messages';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { cn } from '@/lib/utilities/cn';

import type { CandidateProfile } from '../../api/contract';
import { gmtLabel, toneFor } from '../../lib/discover-filters';
import { partnerPresence } from '../../lib/partner-presence';
import { PartnerExamList, PersonAvatar, Pill } from '../partner-bits';
import { CompatibilityPanel } from './compatibility-panel';
import { ExamDaysCalendar } from './exam-days-calendar';

type ProfileDialogProps = {
  open: boolean;
  /** The profile once loaded; the last one stays while the popup closes. */
  profile: CandidateProfile | undefined;
  status: 'loading' | 'error' | 'ready';
  onRetry?: () => void;
  onClose: () => void;
  onConnect: (profile: CandidateProfile) => void;
  /** They asked you first: the action opens Requests. */
  onRespond?: () => void;
  /** Opened from their conversation: Message is left out, Book a session stays. */
  isInConversation?: boolean;
};

/**
 * A candidate's profile (design "profile preview (popup)"): a centred 880px popup on
 * tablet and desktop, a tall centred card on phones (scrolling inside). Header with the
 * online and exam pills, their stats, about, subjects, weak areas and their exam days on
 * the left; compatibility and why you match on the right. Only what they share is shown.
 * Not connected: Connect is the action, with Message beside it when they take message
 * requests (one message, then they choose). Connected (design "profile,
 * connected partner"): Message and Book a session.
 */
export function ProfileDialog({
  open,
  profile,
  status,
  onRetry,
  onClose,
  onConnect,
  onRespond,
  isInConversation = false,
}: ProfileDialogProps) {
  const titleId = useId();
  // Keep the last profile while the closing animation plays.
  const [shown, setShown] = useState(profile);
  if (profile && profile !== shown) setShown(profile);
  const body = open ? (status === 'ready' ? profile : undefined) : shown;

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      onDismiss={onClose}
      className="md:max-h-[calc(100dvh-48px)] md:w-[min(880px,calc(100vw-48px))] md:overflow-y-auto"
      contentClassName="gap-5 pb-0 md:gap-6 md:pb-0"
    >
      {body ? (
        <ProfileBody
          profile={body}
          titleId={titleId}
          onClose={onClose}
          onConnect={() => onConnect(body)}
          onRespond={onRespond}
          isInConversation={isInConversation}
        />
      ) : open && status === 'error' ? (
        <ProfileError titleId={titleId} onRetry={onRetry} onClose={onClose} />
      ) : open ? (
        <ProfileLoading titleId={titleId} />
      ) : null}
    </Dialog>
  );
}

function ProfileLoading({ titleId }: { titleId: string }) {
  const t = useTranslations('Partners.profile');
  return (
    <div role="status" aria-busy="true" className="flex flex-col gap-5 pb-6">
      <h2 id={titleId} className="sr-only">
        {t('loading')}
      </h2>
      <div className="flex flex-col items-center gap-3 md:flex-row md:items-start md:gap-4">
        <Bone className="size-18 rounded-full" />
        <div className="flex flex-col items-center gap-2 md:items-start">
          <Bone className="h-6 w-48" />
          <Bone className="h-3.5 w-72 max-w-full" />
          <Bone className="h-5 w-32 rounded-full" />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Bone className="h-16 rounded-xl" />
        <Bone className="h-16 rounded-xl" />
        <Bone className="h-16 rounded-xl" />
      </div>
      <Bone className="h-3.5 w-full" />
      <Bone className="h-3.5 w-4/5" />
    </div>
  );
}

function ProfileError({
  titleId,
  onRetry,
  onClose,
}: {
  titleId: string;
  onRetry?: () => void;
  onClose: () => void;
}) {
  const t = useTranslations('Partners');
  return (
    <div role="alert" className="flex animate-pop flex-col items-center gap-3 pb-6 text-center">
      <span
        aria-hidden
        className="grid size-[52px] place-items-center rounded-full bg-danger-bg text-icon-danger"
      >
        <ShellIcon name="alert" size={22} />
      </span>
      <h2 id={titleId} className="text-h3 font-semibold text-fg">
        {t('profile.errorTitle')}
      </h2>
      <p className="max-w-[360px] text-body-md text-fg-secondary">{t('profile.errorBody')}</p>
      <div className="flex gap-3">
        <Button variant="secondary" size="md" onClick={onClose}>
          {t('close')}
        </Button>
        {onRetry ? (
          <Button size="md" onClick={onRetry}>
            <ShellIcon name="refresh" size={16} />
            {t('error.retry')}
          </Button>
        ) : null}
      </div>
    </div>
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
  profile: CandidateProfile;
  titleId: string;
  onClose: () => void;
  onConnect: () => void;
  onRespond?: () => void;
  isInConversation: boolean;
};

function ProfileBody({
  profile,
  titleId,
  onClose,
  onConnect,
  onRespond,
  isInConversation,
}: ProfileBodyProps) {
  const t = useTranslations('Partners');
  const format = useFormatter();
  const isConnected = profile.relation === 'connected';
  const monthYear = (iso: string, month: 'short' | 'long') =>
    format.dateTime(new Date(iso), { month, year: 'numeric' });

  const stats = [
    { value: String(profile.sessions), label: t('profile.sessions') },
    profile.attendance && profile.attendance.booked > 0
      ? {
          value: `${Math.round((profile.attendance.attended / profile.attendance.booked) * 100)}%`,
          label: t('profile.attendance', profile.attendance),
        }
      : null,
    profile.replyTime ? { value: profile.replyTime, label: t('profile.reply') } : null,
  ].filter((stat): stat is { value: string; label: string } => stat !== null);

  // Without a timezone there is no local time or GMT offset to show.
  const local = !profile.localTime
    ? null
    : profile.gmtOffset === null
      ? t('profile.localTimeShort', { time: profile.localTime })
      : t('profile.localTime', { time: profile.localTime, gmt: gmtLabel(profile.gmtOffset) });
  const place = [profile.city, profile.countryLabel].filter(Boolean).join(', ');
  const headline = [profile.profession, profile.specialty, place, local].filter(Boolean);
  const headlineShort = [
    profile.profession,
    profile.specialty,
    profile.city,
    profile.localTime ? t('profile.localTimeShort', { time: profile.localTime }) : null,
  ].filter(Boolean);
  // A partner's exams, all of them; anyone else's once there's more than the header's one
  // (shared and related exams).
  const hasRelated = profile.exams.some((exam) => exam.related);
  const showsExams =
    profile.exams.length > 0 && (isConnected || hasRelated || profile.exams.length > 1);
  const meta = [
    profile.educationLevel,
    profile.languages.length > 0
      ? t('profile.languages', { languages: profile.languages.join(', ') })
      : null,
    t('profile.memberSince', { since: monthYear(profile.memberSince, 'long') }),
  ].filter(Boolean);

  return (
    <>
      <header className="flex flex-col items-center gap-3 text-center md:flex-row md:items-start md:gap-4 md:text-left">
        <PersonAvatar
          initials={profile.initials}
          tone={toneFor(profile.id)}
          photoUrl={profile.photoUrl}
          size={72}
          status={partnerPresence(profile)}
          className="[&>span:last-child]:size-4"
        />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-1.5 md:items-start">
          <h2 id={titleId} className="text-h3 font-semibold text-fg md:text-h2">
            {profile.name}
          </h2>
          <p className="text-body-sm text-fg-secondary">
            <span className="md:hidden">{headlineShort.join(' · ')}</span>
            <span className="hidden md:inline">{headline.join(' · ')}</span>
          </p>
          <div className="flex flex-wrap justify-center gap-2 md:justify-start">
            <Pill tone="success" className="md:hidden">
              {t('card.match', { percent: profile.match })}
            </Pill>
            <PresenceStatusText
              status={partnerPresence(profile)}
              name={profile.name}
              withDot
              className="rounded-full bg-subtle px-2 py-0.5"
            />
            <Pill tone="neutral">
              {profile.exam.date
                ? t('profile.examBadge', { exam: profile.exam.name, date: profile.exam.date })
                : profile.exam.name}
            </Pill>
            {profile.matchKind === 'category' ? (
              <Pill tone="info" className="animate-fade-in">
                {t('profile.related')}
              </Pill>
            ) : null}
          </div>
          {isConnected && profile.connectedSince ? (
            <p className="flex items-center gap-1.5 text-caption font-medium text-success-fg">
              <ShellIcon name="check" size={14} />
              {t('profile.connectedSince', {
                since: monthYear(profile.connectedSince, 'short'),
                count: profile.sessionsTogether,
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
          <dl
            className={cn(
              'grid gap-2 md:gap-3',
              stats.length === 3
                ? 'grid-cols-3'
                : stats.length === 2
                  ? 'grid-cols-2'
                  : 'grid-cols-1',
            )}
          >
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

          {showsExams ? (
            <Section title={t('profile.exams', { firstName: profile.firstName })}>
              <PartnerExamList
                exams={profile.exams}
                label={t('profile.exams', { firstName: profile.firstName })}
                sharedLabel={t('profile.examShared')}
                labelOf={(exam) =>
                  exam.date
                    ? t('profile.examBadge', { exam: exam.name, date: exam.date })
                    : exam.name
                }
              />
              {hasRelated ? (
                <p className="text-caption text-fg-tertiary">{t('profile.examsNoteRelated')}</p>
              ) : profile.exams.some((exam) => exam.shared) ? (
                <p className="text-caption text-fg-tertiary">{t('profile.examsNote')}</p>
              ) : null}
            </Section>
          ) : null}

          {profile.about ? (
            <Section title={t('profile.about')}>
              <p className="text-body-md break-words whitespace-pre-line text-fg-secondary">
                {profile.about}
              </p>
            </Section>
          ) : null}

          {profile.subjects.length > 0 ? (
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
          ) : null}

          {profile.weakAreas.length > 0 ? (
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
          ) : null}

          {profile.examDays.length > 0 ? (
            <Section title={t('profile.examDays')}>
              <ExamDaysCalendar days={profile.examDays} firstName={profile.firstName} />
              <p className="text-caption text-fg-tertiary">
                {t('profile.examDaysNote', { firstName: profile.firstName })}
              </p>
            </Section>
          ) : null}

          <p className="text-caption text-fg-tertiary">{meta.join(' · ')}</p>
        </div>

        <div className="hidden w-[280px] shrink-0 md:block">
          <CompatibilityPanel profile={profile} />
        </div>
      </div>

      <ProfileActions
        profile={profile}
        onConnect={onConnect}
        onRespond={onRespond}
        isInConversation={isInConversation}
      />
    </>
  );
}

type ProfileActionsProps = {
  profile: CandidateProfile;
  onConnect: () => void;
  onRespond?: () => void;
  isInConversation: boolean;
};

/** Sticky footer: stays in reach while the profile scrolls. */
function ProfileActions({ profile, onConnect, onRespond, isInConversation }: ProfileActionsProps) {
  const t = useTranslations('Partners.profile');
  const relation = profile.relation;
  const isConnected = relation === 'connected';
  const canMessage = isConnected || profile.canMessage;
  const messageButton = isInConversation ? null : <MessageButton personId={profile.id} />;

  return (
    <footer className="sticky bottom-0 -mx-5 flex flex-col gap-2 border-t border-line bg-surface px-5 pt-3 pb-5 md:-mx-6 md:px-6 md:pb-6">
      <div className="flex gap-3 md:justify-end">
        {isConnected ? (
          <>
            {messageButton}
            <Link
              href={newSessionHref(profile.id)}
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
            {canMessage ? messageButton : null}
            {relation === 'received' && onRespond ? (
              <button
                type="button"
                onClick={onRespond}
                data-autofocus
                className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1 md:flex-none')}
              >
                <ShellIcon name="message" size={18} />
                {t('respond')}
              </button>
            ) : relation === 'requested' ? (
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
      {canMessage ? null : (
        <p className="text-center text-caption text-fg-tertiary md:text-left">
          {t('messageLocked', { firstName: profile.firstName })}
        </p>
      )}
    </footer>
  );
}

/**
 * Message: opens your conversation with them, starting it if there's none (a message request
 * when you aren't partners). Waits while the conversation is found.
 */
function MessageButton({ personId }: { personId: string }) {
  const t = useTranslations('Partners.profile');
  const tm = useTranslations('Messages');
  const live = useLiveMessages();
  const router = useRouter();
  const [isOpening, setIsOpening] = useState(false);
  const open = async () => {
    setIsOpening(true);
    try {
      const conversationId = await live.start(personId);
      router.push(`${SHELL_ROUTES.messages}/${conversationId}` as Route);
    } catch {
      setIsOpening(false);
      notify.error({
        id: 'profile-message',
        title: tm('toasts.startFailedTitle'),
        description: tm('toasts.startFailedBody'),
        dismissLabel: tm('toastDismiss'),
      });
    }
  };
  return (
    <button
      type="button"
      onClick={() => void open()}
      disabled={isOpening}
      aria-busy={isOpening}
      className={cn(buttonVariants({ variant: 'secondary' }), 'flex-1 md:flex-none')}
    >
      <ShellIcon name="message" size={18} className={cn(isOpening && 'animate-pulse')} />
      {t('message')}
    </button>
  );
}
