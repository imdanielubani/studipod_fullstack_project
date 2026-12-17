'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { FeedAvatar } from '../feed-avatar';
import { partnerReelsHref } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import type { FeedPerson } from '../../lib/types';
import { BlockToggle, PersonActions } from './person-actions';
import { hasNewReel, placeOf, profileDetails } from './profile-data';
import { FollowedBy, ProfileStats, type ConnectionList } from './profile-stats';

/** Instagram's ring for unwatched reels, in the design's blue to rose. */
const NEW_REEL_RING = 'bg-[conic-gradient(from_200deg,#2563eb,#7c3aed,#e11d48,#f59e0b,#2563eb)]';

function PersonAvatar({
  person,
  className,
  textClassName,
}: {
  person: FeedPerson;
  className: string;
  textClassName: string;
}) {
  const t = useTranslations('Feed.PersonProfile');
  const seenReels = useFeedStore((state) => state.seenReels);
  const isNew = hasNewReel(person.id, seenReels);
  const avatar = (
    <span
      className={cn(
        'grid animate-pop place-items-center rounded-full p-[3px]',
        isNew ? NEW_REEL_RING : 'border border-line',
        className,
      )}
    >
      <span className="grid size-full place-items-center rounded-full bg-surface p-[3px]">
        <FeedAvatar person={person} size={128} className={cn('size-full', textClassName)} />
      </span>
    </span>
  );
  if (!isNew) return avatar;
  return (
    <Link
      href={partnerReelsHref(person.id)}
      aria-label={t('watchReels', { name: person.name })}
      className="rounded-full focus-visible:shadow-focus focus-visible:outline-none"
    >
      {avatar}
    </Link>
  );
}

function NameLine({ person, as: Tag }: { person: FeedPerson; as: 'h1' | 'p' }) {
  const t = useTranslations('Feed.PersonProfile');
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <Tag className="text-body-md font-semibold text-fg md:text-h3">{person.name}</Tag>
      {person.relationship === 'partner' ? (
        <span className="flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-link">
          <ShellIcon name="users" size={12} />
          {t('studyPartner')}
        </span>
      ) : null}
    </div>
  );
}

function Details({ person, isBlocked }: { person: FeedPerson; isBlocked: boolean }) {
  const details = profileDetails(person);
  return (
    <div className="flex flex-col gap-1">
      <p className="text-body-md text-fg-secondary md:font-semibold md:text-fg">
        {person.profession} · {person.exam}
      </p>
      <p className="max-w-[480px] text-body-md text-fg">{person.bio}</p>
      <p className="flex items-center gap-1.5 text-body-sm text-fg-secondary">
        <ShellIcon name="globe" size={14} />
        {placeOf(person)}
      </p>
      {isBlocked ? null : (
        <div className="mt-1.5">
          <FollowedBy ids={details.followedBy} others={details.othersYouKnow} />
        </div>
      )}
    </div>
  );
}

type PersonHeaderProps = {
  person: FeedPerson;
  isBlocked: boolean;
  onOpenList: (list: ConnectionList) => void;
  onUnfollow: () => void;
};

/**
 * Someone else's profile header (design "Profile — Chidi Okafor"): photo or initials (with
 * the coloured ring when they have reels you haven't watched), name and Study partner,
 * buttons, numbers, profession and exam, bio, place and who you know that follows them.
 * Blocked: one Unblock button in place of the buttons.
 */
export function PersonHeader({ person, isBlocked, onOpenList, onUnfollow }: PersonHeaderProps) {
  const stats = {
    personId: person.id,
    posts: person.postCount,
    followers: person.followerCount,
    following: person.followingCount,
    onOpen: onOpenList,
  };
  const actions = isBlocked ? (
    <BlockToggle person={person} isBlocked />
  ) : (
    <PersonActions person={person} onUnfollow={onUnfollow} />
  );
  return (
    <header className="flex flex-col gap-4">
      {/* Tablet and desktop */}
      <div className="flex items-start gap-6 max-md:hidden lg:gap-16">
        <div className="flex w-40 shrink-0 justify-center lg:w-[290px]">
          <PersonAvatar
            person={person}
            className="size-40"
            textClassName="text-[52px] font-semibold"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 pt-1">
          <NameLine person={person} as="h1" />
          {actions}
          <ProfileStats {...stats} />
          <Details person={person} isBlocked={isBlocked} />
        </div>
      </div>

      {/* Phones */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center gap-4">
          <PersonAvatar
            person={person}
            className="size-[88px]"
            textClassName="text-h3 font-semibold"
          />
          <ProfileStats {...stats} className="flex-1" />
        </div>
        <div className="flex flex-col gap-0.5">
          <NameLine person={person} as="p" />
          <Details person={person} isBlocked={isBlocked} />
        </div>
        {actions}
      </div>
    </header>
  );
}
