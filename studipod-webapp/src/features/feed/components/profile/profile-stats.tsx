'use client';

import { useConnectionsPrefetch } from '../../hooks/use-feed-prefetch';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { FeedAvatar } from '../feed-avatar';
import { feedPerson } from '../../lib/feed-people';
import { connectionsHref } from './profile-links';

export type ConnectionList = 'followers' | 'following';

type ProfileStatsProps = {
  personId: string;
  posts: number;
  followers: number;
  following: number;
  /** Tablet and desktop: opens the Followers or Following popup. Phones open the page. */
  onOpen: (list: ConnectionList) => void;
  className?: string;
};

const ITEM =
  'flex items-baseline gap-1 max-md:flex-1 max-md:flex-col max-md:items-center max-md:gap-0.5';
const COUNT = 'text-body-md font-medium text-fg max-md:text-h4 max-md:font-semibold';
const WORD = 'text-body-md text-fg max-md:text-caption';
const PRESSABLE =
  'cursor-pointer rounded-md transition-opacity duration-150 ease-out hover:opacity-70 focus-visible:shadow-focus focus-visible:outline-none';

/**
 * "38 posts · 214 followers · 180 following" (design "Profile header"). Followers and
 * following open their lists: a popup on tablet and desktop, a page on phones.
 */
export function ProfileStats({
  personId,
  posts,
  followers,
  following,
  onOpen,
  className,
}: ProfileStatsProps) {
  const t = useTranslations('Feed.PersonProfile.stats');
  // The popup (or the phone page) loads its first page as soon as it is touched.
  const followersIntent = useConnectionsPrefetch(personId, 'followers');
  const followingIntent = useConnectionsPrefetch(personId, 'following');
  const lists = [
    {
      id: 'followers' as const,
      count: followers,
      word: t('followers', { count: followers }),
      label: t('openFollowers', { count: followers }),
      intent: followersIntent,
    },
    {
      id: 'following' as const,
      count: following,
      word: t('following'),
      label: t('openFollowing', { count: following }),
      intent: followingIntent,
    },
  ];
  return (
    <ul aria-label={t('label')} className={cn('flex md:gap-9', className)}>
      <li className={ITEM}>
        <span className={COUNT}>{posts}</span>
        <span className={WORD}>{t('posts', { count: posts })}</span>
      </li>
      {lists.map((list) => {
        const content = (
          <>
            <span className={COUNT}>{list.count}</span>
            <span className={WORD}>{list.word}</span>
          </>
        );
        return (
          <li key={list.id} className="contents">
            <button
              {...list.intent}
              type="button"
              aria-label={list.label}
              onClick={() => onOpen(list.id)}
              className={cn(ITEM, PRESSABLE, 'max-md:hidden')}
            >
              {content}
            </button>
            <Link
              {...list.intent}
              href={connectionsHref(personId, list.id)}
              aria-label={list.label}
              className={cn(ITEM, PRESSABLE, 'md:hidden')}
            >
              {content}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

type FollowedByProps = {
  ids: readonly string[];
  /** More people you know who follow them. */
  others: number;
  /** More people who follow them that you don't know. */
  othersFollowing?: number;
  /** Nobody you know follows them yet: "New to StudiPod" in place of the names. */
  isNew?: boolean;
};

type FollowedByCopy = { long: string; short: string };

function useFollowedByCopy(
  names: readonly string[],
  others: number,
  othersFollowing: number,
): FollowedByCopy | null {
  const t = useTranslations('Feed.PersonProfile');
  const [first, second, third] = names;
  if (!first) return null;
  if (!second) {
    const one =
      othersFollowing > 0
        ? t('followedByOneAndOthers', { first, count: othersFollowing })
        : t('followedByOne', { first });
    return { long: one, short: one };
  }
  if (others > 0) {
    return {
      long: t('followedByMany', { first, second, count: others }),
      short: t('followedByManyShort', { first, second, count: others }),
    };
  }
  const named = third
    ? t('followedByThree', { first, second, third })
    : t('followedByTwo', { first, second });
  return { long: named, short: named };
}

/**
 * "Followed by Sarah Kelly, Rahul Patel and 12 others you know" with up to three small
 * avatars, or "New to StudiPod" for someone nobody you know follows yet.
 */
export function FollowedBy({ ids, others, othersFollowing = 0, isNew = false }: FollowedByProps) {
  const t = useTranslations('Feed.PersonProfile');
  const people = ids.map(feedPerson);
  const copy = useFollowedByCopy(
    people.map((person) => person.name),
    others,
    othersFollowing,
  );
  if (!copy) {
    if (!isNew) return null;
    return <p className="text-caption text-fg-secondary">{t('newToStudiPod')}</p>;
  }
  const { long, short } = copy;
  return (
    <p className="flex items-center gap-1.5 text-caption text-fg-secondary md:gap-2">
      <span aria-hidden className="flex shrink-0">
        {people.slice(0, 3).map((person, index) => (
          <FeedAvatar
            key={person.id}
            person={person}
            size={24}
            className={cn('ring-2 ring-surface max-md:size-5', index > 0 && '-ml-1.5 md:-ml-2')}
          />
        ))}
      </span>
      <span className="max-lg:hidden">{long}</span>
      <span className="lg:hidden">{short}</span>
    </p>
  );
}
