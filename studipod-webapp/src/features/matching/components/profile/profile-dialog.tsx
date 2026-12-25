'use client';

import type { Route } from 'next';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { Deferred } from '@/components/ui/deferred';
import { Dialog } from '@/components/ui/dialog';
import { ViewablePhoto } from '@/components/ui/photo-viewer';
import { notify } from '@/components/ui/toast';
import { Bone } from '@/features/app-shell/components/page-states';
import { ShellIcon, type ShellIconName } from '@/features/app-shell/components/shell-icon';
import { newSessionHref, SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { useLiveMessages } from '@/features/messaging/hooks/use-live-messages';
import { PresenceStatusText } from '@/lib/presence/presence-status-text';
import { formatClock } from '@/lib/utilities/clock';
import { cn } from '@/lib/utilities/cn';

import type { CandidateProfile } from '../../api/contract';
import { gmtLabel, toneFor } from '../../lib/discover-filters';
import { partnerPresence } from '../../lib/partner-presence';
import { PartnerExamList, PersonAvatar, Pill } from '../partner-bits';
import { AvailabilityBody } from './availability-section';
import { CompatibilityRing, WhyYouMatch } from './compatibility-panel';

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

/** The brand band across the top of the popup, behind the close button. */
const BAND = 'h-24 bg-brand-glow md:h-28';

/**
 * A candidate's profile popup. A brand band with their large avatar and online or last seen
 * status, then their name, profession and city, the compatibility ring and the exams you
 * both prepare for as highlighted pills. Below, sections as cards with icons: About, Exams,
 * "I'm available to study" (their week, next times and the month, in your time), Subjects
 * and Weak areas; Why you match and Stats beside them from 768px (one wide two-column popup,
 * up to 960px), under them on phones (a tall popup that scrolls). The footer stays pinned
 * with the one main action: Connect, Request sent or Reply to request for anyone you aren't
 * connected with (they connect before they can message); Message and Book a session for a
 * partner. Only what they share is shown.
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
      className="md:max-h-[calc(100dvh-48px)] md:w-[min(960px,calc(100vw-48px))] md:overflow-y-auto"
      contentClassName="gap-0 p-0 md:gap-0 md:p-0"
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

/** The section cards while they load (or for the frame before they are drawn). */
function SectionBones() {
  return (
    <div aria-hidden className="grid gap-4 px-5 pt-6 md:grid-cols-[minmax(0,1fr)_300px] md:px-8">
      <Bone className="h-28 rounded-xl" />
      <Bone className="h-28 rounded-xl" />
      <Bone className="h-40 rounded-xl" />
    </div>
  );
}

function ProfileLoading({ titleId }: { titleId: string }) {
  const t = useTranslations('Partners.profile');
  return (
    <div role="status" aria-busy="true" className="flex flex-col pb-6">
      <h2 id={titleId} className="sr-only">
        {t('loading')}
      </h2>
      <div aria-hidden className={cn(BAND, 'opacity-60')} />
      <div className="-mt-12 flex flex-col items-center gap-3 px-5 md:flex-row md:items-start md:gap-5 md:px-8">
        <Bone className="size-24 rounded-full ring-4 ring-surface" />
        <div className="flex flex-col items-center gap-2 md:items-start md:pt-14">
          <Bone className="h-7 w-52" />
          <Bone className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <SectionBones />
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
    <div
      role="alert"
      className="flex animate-pop flex-col items-center gap-3 p-5 pb-6 text-center md:p-6"
    >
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

/** One section of the profile: a white card with an icon chip and a title. */
function SectionCard({
  icon,
  title,
  children,
  className,
}: {
  icon: ShellIconName;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex flex-col gap-3 rounded-xl border border-line bg-surface p-4', className)}
    >
      <h3 id={titleId} className="flex items-center gap-2.5 text-body-md font-semibold text-fg">
        <span
          aria-hidden
          className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-icon-brand"
        >
          <ShellIcon name={icon} size={16} />
        </span>
        {title}
      </h3>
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
  const isConnected = profile.relation === 'connected';
  const presence = partnerPresence(profile);
  const place = [profile.city, profile.countryLabel].filter(Boolean).join(', ');
  const headline = [profile.profession, profile.specialty, place].filter(Boolean);
  const local = !profile.localTime
    ? null
    : profile.gmtOffset === null
      ? t('profile.localTimeShort', { time: formatClock(profile.localTime) })
      : t('profile.localTime', {
          time: formatClock(profile.localTime),
          gmt: gmtLabel(profile.gmtOffset),
        });
  // A partner's exams, all of them; anyone else's once there's more than the shared ones.
  const hasRelated = profile.exams.some((exam) => exam.related);
  const showsExams =
    profile.exams.length > 0 && (isConnected || hasRelated || profile.exams.length > 1);

  return (
    <>
      <header className="relative flex flex-col">
        <div aria-hidden className={cn(BAND, 'animate-fade-in')} />
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className="absolute top-3 right-3 grid size-11 cursor-pointer place-items-center rounded-lg text-on-brand transition-colors duration-150 ease-out hover:bg-white/15 focus-visible:shadow-focus focus-visible:outline-none"
        >
          <ShellIcon name="x" size={20} />
        </button>

        {/* Only the avatar overlaps the band; the name and the ring start below it, on the surface, so they always read. */}
        <div className="-mt-12 flex flex-col items-center gap-3 px-5 text-center md:flex-row md:items-start md:gap-5 md:px-8 md:text-left">
          <ViewablePhoto photoUrl={profile.photoUrl} name={profile.name}>
            <PersonAvatar
              initials={profile.initials}
              tone={toneFor(profile.id)}
              photoUrl={profile.photoUrl}
              size={96}
              status={presence}
              className="animate-pop rounded-full ring-4 ring-surface [&>span:last-child]:right-1 [&>span:last-child]:bottom-1 [&>span:last-child]:size-5 [&>span:last-child]:border-[3px]"
            />
          </ViewablePhoto>
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 md:items-start md:pt-14">
            <h2 id={titleId} className="text-h2 font-bold break-words text-fg">
              {profile.name}
            </h2>
            {headline.length > 0 ? (
              <p className="text-body-md text-fg-secondary">{headline.join(' · ')}</p>
            ) : null}
            <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-caption md:justify-start">
              <PresenceStatusText status={presence} name={profile.name} withDot />
              {local ? (
                <span className="inline-flex items-center gap-1 text-fg-secondary">
                  <ShellIcon name="clock" size={12} className="text-icon" />
                  {local}
                </span>
              ) : null}
            </p>
          </div>
          <CompatibilityRing profile={profile} className="md:pt-14" />
        </div>

        <div className="flex flex-col items-center gap-2 px-5 pt-4 md:items-start md:px-8">
          <SharedExams profile={profile} />
          {isConnected && profile.connectedSince ? (
            <ConnectedSince since={profile.connectedSince} count={profile.sessionsTogether} />
          ) : null}
        </div>
      </header>

      {/* The cards (their week and month above all) follow a frame after the popup, so it
          opens at once; they stagger in as before. */}
      <Deferred fallback={<SectionBones />}>
        <div className="grid gap-4 px-5 pt-5 pb-5 md:grid-cols-[minmax(0,1fr)_300px] md:gap-5 md:px-8 md:pb-6">
          <div className="flex min-w-0 enter-stagger flex-col gap-4">
            {profile.about ? (
              <SectionCard icon="user" title={t('profile.about')}>
                <p className="text-body-md break-words whitespace-pre-line text-fg-secondary">
                  {profile.about}
                </p>
              </SectionCard>
            ) : null}

            {showsExams ? (
              <SectionCard icon="book" title={t('profile.exams', { firstName: profile.firstName })}>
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
                <p className="text-caption text-fg-tertiary">
                  {hasRelated ? t('profile.examsNoteRelated') : t('profile.examsNote')}
                </p>
              </SectionCard>
            ) : null}

            <SectionCard icon="calendar" title={t('profile.available')}>
              <AvailabilityBody profile={profile} />
            </SectionCard>

            {profile.subjects.length > 0 ? (
              <SectionCard icon="file" title={t('profile.subjects')}>
                <ul className="flex flex-wrap gap-2">
                  {profile.subjects.map((subject) => (
                    <li key={subject}>
                      <Pill tone="neutral" className="text-fg">
                        {subject}
                      </Pill>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ) : null}

            {profile.weakAreas.length > 0 ? (
              <SectionCard icon="alert" title={t('profile.weakAreas')}>
                <ul className="flex flex-wrap gap-2">
                  {profile.weakAreas.map((area) => (
                    <li key={area}>
                      <span className="inline-flex rounded-full border border-danger-subtle bg-danger-bg px-2 py-0.5 text-caption font-medium text-danger-fg">
                        {area}
                      </span>
                    </li>
                  ))}
                </ul>
              </SectionCard>
            ) : null}
          </div>

          <div className="flex min-w-0 enter-stagger flex-col gap-4">
            <SectionCard icon="sparkle" title={t('profile.whyMatch')}>
              <WhyYouMatch profile={profile} />
            </SectionCard>
            <SectionCard icon="check-circle" title={t('profile.stats')}>
              <ProfileStats profile={profile} />
            </SectionCard>
          </div>
        </div>
      </Deferred>

      <ProfileActions
        profile={profile}
        onConnect={onConnect}
        onRespond={onRespond}
        isInConversation={isInConversation}
      />
    </>
  );
}

/**
 * The exams you both prepare for, highlighted (brand pills with a tick, your primary first);
 * a related match's exam in blue instead.
 */
function SharedExams({ profile }: { profile: CandidateProfile }) {
  const t = useTranslations('Partners.profile');
  const labelId = useId();
  const shared =
    profile.sharedExams.length > 0
      ? profile.sharedExams.map((exam) => ({ id: exam.id, name: exam.name }))
      : profile.matchKind === 'exact'
        ? [{ id: profile.exam.id, name: profile.exam.name }]
        : [];
  if (shared.length === 0) {
    return (
      <p className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
        <Pill tone="info" className="animate-fade-in">
          {t('related')}
        </Pill>
        <Pill tone="neutral">{profile.theirExamName || profile.exam.name}</Pill>
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1.5 md:flex-row md:flex-wrap md:items-center">
      <span id={labelId} className="text-caption font-medium text-fg-secondary">
        {t('sharedExams')}
      </span>
      <ul
        aria-labelledby={labelId}
        className="flex enter-stagger flex-wrap justify-center gap-1.5 md:justify-start"
      >
        {shared.map((exam) => (
          <li key={exam.id}>
            <span className="inline-flex items-center gap-1 rounded-full border border-line-brand bg-brand-soft px-2.5 py-1 text-caption font-semibold text-link">
              <ShellIcon name="check" size={12} className="shrink-0" />
              {exam.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConnectedSince({ since, count }: { since: string; count: number }) {
  const t = useTranslations('Partners.profile');
  const format = useFormatter();
  return (
    <p className="flex animate-fade-in items-center gap-1.5 text-caption font-medium text-success-fg">
      <ShellIcon name="check" size={14} />
      {t('connectedSince', {
        since: format.dateTime(new Date(since), { month: 'short', year: 'numeric' }),
        count,
      })}
    </p>
  );
}

/** Sessions, attendance and reply time when known, then languages, education and since when. */
function ProfileStats({ profile }: { profile: CandidateProfile }) {
  const t = useTranslations('Partners.profile');
  const format = useFormatter();
  const numbers = [
    { value: String(profile.sessions), label: t('sessions') },
    profile.attendance && profile.attendance.booked > 0
      ? {
          value: `${Math.round((profile.attendance.attended / profile.attendance.booked) * 100)}%`,
          label: t('attendance', profile.attendance),
        }
      : null,
    profile.replyTime ? { value: profile.replyTime, label: t('reply') } : null,
    {
      value: format.dateTime(new Date(profile.memberSince), { month: 'short', year: 'numeric' }),
      label: t('statsMemberSince'),
    },
  ].filter((stat): stat is { value: string; label: string } => stat !== null);
  const facts = [
    profile.languages.length > 0
      ? { label: t('statsLanguages'), value: profile.languages.join(', ') }
      : null,
    profile.educationLevel ? { label: t('statsEducation'), value: profile.educationLevel } : null,
  ].filter((fact): fact is { label: string; value: string } => fact !== null);

  return (
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-2 gap-2">
        {numbers.map((stat) => (
          <div key={stat.label} className="flex flex-col-reverse gap-0.5 rounded-lg bg-canvas p-3">
            <dt className="text-caption text-fg-secondary">{stat.label}</dt>
            <dd className="text-h4 font-semibold text-fg">{stat.value}</dd>
          </div>
        ))}
      </dl>
      {facts.length > 0 ? (
        <dl className="flex flex-col gap-1.5 text-body-sm">
          {facts.map((fact) => (
            <div key={fact.label} className="flex gap-2">
              <dt className="shrink-0 text-fg-secondary">{fact.label}</dt>
              <dd className="min-w-0 font-medium text-fg">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

type ProfileActionsProps = {
  profile: CandidateProfile;
  onConnect: () => void;
  onRespond?: () => void;
  isInConversation: boolean;
};

/**
 * Sticky footer: stays in reach while the profile scrolls. Partners: Message and Book a
 * session. Anyone else connects first (no Message): Connect, Request sent, or Reply to
 * request when they asked you.
 */
function ProfileActions({ profile, onConnect, onRespond, isInConversation }: ProfileActionsProps) {
  const t = useTranslations('Partners.profile');
  const relation = profile.relation;
  const action = 'h-12 flex-1 md:h-10 md:flex-none';

  return (
    <footer className="sticky bottom-0 z-10 flex gap-3 border-t border-line bg-surface/95 px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] backdrop-blur-sm md:justify-end md:px-8 md:pb-5">
      {relation === 'connected' ? (
        <>
          {isInConversation ? null : <MessageButton personId={profile.id} className={action} />}
          <Link
            href={newSessionHref(profile.id)}
            className={cn(
              buttonVariants({ variant: isInConversation ? 'secondary' : 'primary' }),
              action,
            )}
          >
            <ShellIcon name="calendar" size={18} />
            {t('book')}
          </Link>
        </>
      ) : relation === 'received' && onRespond ? (
        <button
          type="button"
          onClick={onRespond}
          data-autofocus
          className={cn(buttonVariants({ variant: 'primary' }), action)}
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
            action,
            'animate-fade-in cursor-default border-0 bg-success-bg text-success-fg hover:bg-success-bg',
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
          className={cn(buttonVariants({ variant: 'primary' }), action)}
        >
          <ShellIcon name="plus" size={18} />
          {t('connect')}
        </button>
      )}
    </footer>
  );
}

/** Message: opens your conversation with your partner, starting it if there's none. */
function MessageButton({ personId, className }: { personId: string; className?: string }) {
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
      className={cn(buttonVariants({ variant: 'secondary' }), className)}
    >
      <ShellIcon name="message" size={18} className={cn(isOpening && 'animate-pulse')} />
      {t('message')}
    </button>
  );
}
