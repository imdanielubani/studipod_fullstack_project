'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utilities/cn';

import { FeedAvatar } from '../feed-avatar';
import { feedPerson } from '../../lib/sample-feed';
import { connectionsHref } from './profile-data';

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
  'flex items-baseline gap-1 max-md:flex-1 max-md:flex-col max-md:items-center max-md:gap-0';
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
  const lists = [
    {
      id: 'followers' as const,
      count: followers,
      word: t('followers', { count: followers }),
      label: t('openFollowers', { count: followers }),
    },
    {
      id: 'following' as const,
      count: following,
      word: t('following'),
      label: t('openFollowing', { count: following }),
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
              type="button"
              aria-label={list.label}
              onClick={() => onOpen(list.id)}
              className={cn(ITEM, PRESSABLE, 'max-md:hidden')}
            >
              {content}
            </button>
            <Link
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
  others: number;
};

/** "Followed by Sarah Kelly, Rahul Patel and 12 others you know", with their small avatars. */
export function FollowedBy({ ids, others }: FollowedByProps) {
  const t = useTranslations('Feed.PersonProfile');
  const people = ids.map(feedPerson);
  const [first, second] = people;
  if (!first) return null;
  const long = !second
    ? t('followedByOne', { first: first.name })
    : others > 0
      ? t('followedByMany', { first: first.name, second: second.name, count: others })
      : t('followedByTwo', { first: first.name, second: second.name });
  const short =
    second && others > 0
      ? t('followedByManyShort', { first: first.name, second: second.name, count: others })
      : long;
  return (
    <p className="flex items-center gap-2 text-caption text-fg-secondary">
      <span aria-hidden className="flex shrink-0">
        {people.slice(0, 3).map((person, index) => (
          <FeedAvatar
            key={person.id}
            person={person}
            size={24}
            className={cn('ring-2 ring-surface', index > 0 && '-ml-1.5')}
          />
        ))}
      </span>
      <span className="max-md:hidden">{long}</span>
      <span className="md:hidden">{short}</span>
    </p>
  );
}
