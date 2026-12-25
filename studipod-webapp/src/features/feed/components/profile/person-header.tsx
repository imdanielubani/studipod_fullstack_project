'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { ViewablePhoto } from '@/components/ui/photo-viewer';
import { cn } from '@/lib/utilities/cn';

import { FeedAvatar } from '../feed-avatar';
import { ProfileStoryRing } from '../stories/profile-story-ring';
import { partnerReelsHref } from '../../lib/feed-routes';
import { useStoryRing } from '../../hooks/use-story-queries';
import { useFeedStore } from '../../lib/feed-store';
import type { FeedPerson } from '../../lib/types';
import { BlockToggle, PersonActions } from './person-actions';
import { hasNewReel, placeOf, profileDetails } from './profile-data';
import { FollowedBy, ProfileStats, type ConnectionList } from './profile-stats';

/** Instagram's ring for unwatched reels, in the design's blue to rose. */
const NEW_REEL_RING = 'bg-[conic-gradient(from_200deg,#2563eb,#7c3aed,#e11d48,#f59e0b,#2563eb)]';

/** With the API: the profile endpoint's answers in place of the sample's. */
export type LiveHeader = {
  hasNewReel: boolean;
  followedBy: readonly string[];
  othersYouKnow: number;
};

function PersonAvatar({
  person,
  className,
  textClassName,
  live,
}: {
  person: FeedPerson;
  className: string;
  textClassName: string;
  live?: LiveHeader;
}) {
  const t = useTranslations('Feed.PersonProfile');
  const seenReels = useFeedStore((state) => state.seenReels);
  const isNew = live ? live.hasNewReel : hasNewReel(person.id, seenReels);
  const { hasStories } = useStoryRing(person.id, person.relationship);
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
  if (hasStories) {
    // Stories take the ring: it plays them (reels stay on the Reels tab of the profile).
    return (
      <ProfileStoryRing person={person} className={className}>
        <span className="grid size-full place-items-center rounded-full bg-surface p-[3px]">
          <FeedAvatar person={person} size={128} className={cn('size-full', textClassName)} />
        </span>
      </ProfileStoryRing>
    );
  }
  // Without stories or new reels, clicking their photo opens it large.
  if (!isNew) {
    return (
      <ViewablePhoto photoUrl={person.photoUrl} name={person.name}>
        {avatar}
      </ViewablePhoto>
    );
  }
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

function NameLine({
  person,
  as: Tag,
  isBlocked,
}: {
  person: FeedPerson;
  as: 'h1' | 'p';
  isBlocked: boolean;
}) {
  const t = useTranslations('Feed.PersonProfile');
  return (
    <div className="flex flex-wrap items-center gap-2 md:gap-3">
      <Tag className="text-body-md font-medium text-fg md:text-h3 md:font-semibold">
        {person.name}
      </Tag>
      {person.relationship === 'partner' && !isBlocked ? (
        <span className="flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-caption font-medium text-link md:py-[3px]">
          <ShellIcon name="users" size={12} />
          {t('studyPartner')}
        </span>
      ) : null}
    </div>
  );
}

function Details({
  person,
  isBlocked,
  live,
}: {
  person: FeedPerson;
  isBlocked: boolean;
  live?: LiveHeader;
}) {
  const details = profileDetails(person);
  const studyLine = [person.profession, person.exam].filter(Boolean).join(' · ');
  return (
    <div className="flex flex-col gap-[3px] md:gap-1">
      {studyLine ? (
        <p className="text-body-sm text-fg-secondary md:text-body-md md:font-medium md:text-fg">
          {studyLine}
        </p>
      ) : null}
      {person.bio ? (
        <p className="max-w-[480px] text-body-sm text-fg md:text-body-md">{person.bio}</p>
      ) : null}
      {person.location ? (
        <p className="flex items-center gap-1 text-caption text-fg-secondary md:text-body-sm">
          <ShellIcon name="globe" size={14} className="max-md:size-3" />
          {placeOf(person)}
        </p>
      ) : null}
      {isBlocked ? null : (
        <div className="md:mt-3">
          {live ? (
            <FollowedBy
              ids={live.followedBy}
              others={live.othersYouKnow}
              othersFollowing={live.othersYouKnow}
            />
          ) : (
            <FollowedBy
              ids={details.followedBy}
              others={details.othersYouKnow}
              othersFollowing={details.othersFollowing}
              isNew={details.isNew}
            />
          )}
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
  live?: LiveHeader;
};

/**
 * Someone else's profile header (design "Profile — Chidi Okafor"): photo or initials (with
 * the coloured ring when they have reels you haven't watched), name and Study partner,
 * buttons, numbers, profession and exam, bio, place and who you know that follows them.
 * Blocked: one Unblock button in place of the buttons.
 */
export function PersonHeader({
  person,
  isBlocked,
  onOpenList,
  onUnfollow,
  live,
}: PersonHeaderProps) {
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
      <div className="flex items-start max-md:hidden">
        <div className="flex w-[200px] shrink-0 justify-center lg:w-[290px]">
          <PersonAvatar
            person={person}
            className="size-40"
            textClassName="text-[52px] font-semibold"
            live={live}
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4 pt-2">
          <NameLine person={person} as="h1" isBlocked={isBlocked} />
          {actions}
          <ProfileStats {...stats} />
          <Details person={person} isBlocked={isBlocked} live={live} />
        </div>
      </div>

      {/* Phones */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className="flex items-center gap-5">
          <PersonAvatar
            person={person}
            className="size-[88px]"
            textClassName="text-h3 font-semibold"
            live={live}
          />
          <ProfileStats {...stats} className="flex-1" />
        </div>
        <div className="flex flex-col gap-[3px]">
          <NameLine person={person} as="p" isBlocked={isBlocked} />
          <Details person={person} isBlocked={isBlocked} live={live} />
        </div>
        {actions}
      </div>
    </header>
  );
}
