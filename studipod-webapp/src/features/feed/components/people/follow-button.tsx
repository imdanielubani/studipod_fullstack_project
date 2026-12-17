'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { profileHref } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import type { FeedPerson } from '../../lib/types';
import { FeedAvatar } from '../feed-avatar';

const UNDO_TOAST_MS = 8000;

/** What the Follow button shows for someone: Follow, Requested, Following, or nothing (you). */
export type FollowState = 'follow' | 'requested' | 'following' | 'none';

export function followStateOf(
  person: FeedPerson,
  requested: Readonly<Record<string, true>>,
): FollowState {
  if (person.relationship === 'you') return 'none';
  if (person.relationship === 'partner') return 'following';
  if (person.relationship === 'requested' || requested[person.id]) return 'requested';
  return 'follow';
}

type FollowButtonProps = {
  person: FeedPerson;
  /** Cards stretch the button across their width. */
  isFullWidth?: boolean;
  className?: string;
};

/**
 * Follow button (design "Feed/Follow button"): Follow sends a study partner request and
 * turns into Requested; Requested cancels it again (with Undo). Partners show Following.
 */
export function FollowButton({ person, isFullWidth = false, className }: FollowButtonProps) {
  const t = useTranslations('Feed.Suggested');
  const requested = useFeedStore((state) => state.requested);
  const requestPartner = useFeedStore((state) => state.requestPartner);
  const cancelRequest = useFeedStore((state) => state.cancelRequest);
  const state = followStateOf(person, requested);
  if (state === 'none') return null;

  const base = cn(
    buttonVariants({ variant: state === 'follow' ? 'primary' : 'secondary', size: 'sm' }),
    'min-w-[84px] text-body-sm',
    isFullWidth && 'w-full',
    className,
  );

  if (state === 'following') {
    return (
      <span
        className={cn(
          base,
          'cursor-default border-transparent bg-subtle shadow-none hover:bg-subtle active:scale-100',
        )}
      >
        {t('following')}
      </span>
    );
  }

  const isRequested = state === 'requested';
  const onClick = () => {
    if (!isRequested) {
      requestPartner(person.id);
      return;
    }
    // Only requests sent during this visit can be taken back here.
    if (!requested[person.id]) return;
    cancelRequest(person.id);
    notify.info({
      id: `feed-request-${person.id}`,
      title: t('cancelledTitle', { name: person.name }),
      dismissLabel: t('dismiss'),
      durationMs: UNDO_TOAST_MS,
      action: { label: t('undo'), onClick: () => requestPartner(person.id) },
    });
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isRequested}
      aria-label={
        isRequested
          ? t('cancelName', { name: person.name })
          : t('followName', { name: person.name })
      }
      className={base}
    >
      <span key={state} className="animate-fade-in">
        {isRequested ? t('requested') : t('follow')}
      </span>
    </button>
  );
}

type PersonLineProps = { person: FeedPerson; detail: string };

/** Name and a grey line under it, the name linking to the profile. */
function PersonLine({ person, detail }: PersonLineProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <Link
        href={profileHref(person.id)}
        className="w-fit max-w-full truncate rounded-sm text-body-md font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {person.name}
      </Link>
      <p className="line-clamp-2 text-body-sm text-fg-secondary">{detail}</p>
    </div>
  );
}

type SuggestionRowProps = {
  person: FeedPerson;
  /** The grey line: why they are suggested, or what they study. */
  detail?: string;
  className?: string;
};

/** Suggestion row (design "Feed/Suggestion row"): avatar, name, reason and Follow. */
export function SuggestionRow({ person, detail, className }: SuggestionRowProps) {
  const t = useTranslations('Feed.Suggested');
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <Link
        href={profileHref(person.id)}
        aria-label={t('openProfile', { name: person.name })}
        tabIndex={-1}
        className="shrink-0 rounded-full"
      >
        <FeedAvatar person={person} size={40} />
      </Link>
      <PersonLine person={person} detail={detail ?? person.reason ?? person.exam} />
      <FollowButton person={person} />
    </div>
  );
}

/** A suggestion as a card (the Suggested for you grid and the swipeable strip). */
export function SuggestionCard({ person, className }: { person: FeedPerson; className?: string }) {
  const t = useTranslations('Feed.Suggested');
  return (
    <article
      aria-label={person.name}
      className={cn(
        'flex flex-col items-center gap-2 rounded-2xl border border-line bg-surface p-3 pt-5 text-center',
        'transition-[border-color,box-shadow] duration-200 ease-out hover:border-line-strong hover:shadow-elevation-sm',
        className,
      )}
    >
      <Link
        href={profileHref(person.id)}
        aria-label={t('openProfile', { name: person.name })}
        tabIndex={-1}
        className="rounded-full"
      >
        <FeedAvatar person={person} size={56} />
      </Link>
      <Link
        href={profileHref(person.id)}
        className="mt-1 max-w-full truncate rounded-sm text-body-md font-medium text-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {person.name}
      </Link>
      <p className="line-clamp-2 min-h-9 text-[13px] leading-[18px] text-fg-tertiary">
        {person.reason ?? person.exam}
      </p>
      <FollowButton person={person} isFullWidth className="mt-auto" />
    </article>
  );
}
