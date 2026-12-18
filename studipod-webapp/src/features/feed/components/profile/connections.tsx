'use client';

import { Deferred } from '@/components/ui/deferred';
import { PrefetchLink } from '@/features/app-shell/components/prefetch-link';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { isFeedLive } from '../../api';
import { useConnectionsPagesQuery } from '../../hooks/use-feed-queries';
import { FeedAvatar } from '../feed-avatar';
import { profileHref } from '../../lib/feed-routes';
import type { FeedPerson } from '../../lib/types';
import { ProfileEmpty } from './profile-grid';
import {
  CONNECTIONS_PAGE_SIZE,
  connectionsHref,
  followersOf,
  followingOf,
  matchesName,
} from './profile-data';
import type { ConnectionList } from './profile-stats';
import { useFollowState, type FollowState } from './use-profile-actions';

const FOCUS = 'focus-visible:shadow-focus focus-visible:outline-none';

const BUTTON_LOOK: Readonly<Record<FollowState, string>> = {
  follow: 'bg-action-primary text-on-brand hover:bg-action-hover',
  following: 'bg-subtle text-fg hover:bg-line',
  requested: 'border border-line bg-surface text-fg-secondary hover:bg-subtle',
};

/** Follow, Following or Requested beside someone in a list (design "Follow button"). */
function RowFollowButton({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.PersonProfile');
  const { state, press } = useFollowState(person);
  const labels = {
    follow: t('followName', { name: person.name }),
    following: t('followingOptions', { name: person.name }),
    requested: t('cancelRequestName', { name: person.name }),
  };
  return (
    <button
      type="button"
      aria-label={labels[state]}
      onClick={press}
      className={cn(
        'h-8 min-w-20 shrink-0 cursor-pointer rounded-lg px-3.5 text-[13px] leading-[18px] font-medium transition-colors duration-150 ease-out',
        BUTTON_LOOK[state],
        FOCUS,
      )}
    >
      <span key={state} className="inline-block animate-fade-in">
        {state === 'follow' ? t('follow') : state === 'following' ? t('following') : t('requested')}
      </span>
    </button>
  );
}

/** A row: a 40px avatar with 6px above and below. */
const ROW_HEIGHT = 52;

function ConnectionRow({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.Connections');
  const line =
    person.relationship === 'partner' ? t('yourPartner') : `${person.profession} · ${person.exam}`;
  return (
    <li className="flex items-center gap-3 py-1.5">
      <PrefetchLink
        href={profileHref(person.id)}
        className={cn('flex min-w-0 flex-1 items-center gap-3 rounded-lg', FOCUS)}
      >
        <FeedAvatar person={person} size={40} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-body-md font-medium text-fg">{person.name}</span>
          <span className="truncate text-caption text-fg-secondary">{line}</span>
        </span>
      </PrefetchLink>
      <RowFollowButton person={person} />
    </li>
  );
}

type ConnectionsPanelProps = {
  person: FeedPerson;
  list: ConnectionList;
  onListChange: (list: ConnectionList) => void;
  /** Sample lists are never empty; `?preview=no-followers` and `no-following` empty them. */
  emptyList?: ConnectionList | null;
  /** Phones switch lists by page (links); the popup switches in place (tabs). */
  isPage?: boolean;
  /** Padding for the search and list (the page's tabs run edge to edge on phones). */
  bodyClassName?: string;
};

function ListTabs({ person, list, onListChange, emptyList, isPage }: ConnectionsPanelProps) {
  const t = useTranslations('Feed.Connections');
  const counts = {
    followers: emptyList === 'followers' ? 0 : person.followerCount,
    following: emptyList === 'following' ? 0 : person.followingCount,
  };
  const lists = [
    { id: 'followers' as const, label: t('followers', { count: counts.followers }) },
    { id: 'following' as const, label: t('following', { count: counts.following }) },
  ];
  const index = list === 'followers' ? 0 : 1;
  const tabClass = (isActive: boolean) =>
    cn(
      'flex h-11 cursor-pointer items-center justify-center text-body-md font-medium transition-colors duration-150 ease-out',
      isActive ? 'text-fg' : 'text-fg-secondary hover:text-fg',
      FOCUS,
    );
  return (
    <div className="relative grid grid-cols-2 border-b border-line">
      <span
        aria-hidden
        style={{ transform: `translateX(${index * 100}%)` }}
        className="absolute bottom-[-1px] left-0 h-0.5 w-1/2 bg-action-primary transition-transform duration-200 ease-out motion-reduce:transition-none"
      />
      {lists.map((entry) =>
        isPage ? (
          <PrefetchLink
            key={entry.id}
            href={connectionsHref(person.id, entry.id)}
            replace
            aria-current={entry.id === list ? 'page' : undefined}
            className={tabClass(entry.id === list)}
          >
            {entry.label}
          </PrefetchLink>
        ) : (
          <button
            key={entry.id}
            type="button"
            aria-pressed={entry.id === list}
            onClick={() => onListChange(entry.id)}
            className={tabClass(entry.id === list)}
          >
            {entry.label}
          </button>
        ),
      )}
    </div>
  );
}

type ListPeople = {
  everyone: readonly FeedPerson[];
  isLoading: boolean;
  isError: boolean;
  /** More people on the server (the API's pages). */
  hasMorePages: boolean;
  isLoadingMore: boolean;
  loadMore: () => void;
  retry: () => void;
};

/** The list's people: from the API a page at a time, or the sample's. */
function useListPeople(person: FeedPerson, list: ConnectionList, isEmpty: boolean): ListPeople {
  const isLive = isFeedLive();
  const query = useConnectionsPagesQuery(person.id, list, isLive && !isEmpty);
  if (!isLive || isEmpty) {
    return {
      everyone: isEmpty ? [] : list === 'followers' ? followersOf(person) : followingOf(person),
      isLoading: false,
      isError: false,
      hasMorePages: false,
      isLoadingMore: false,
      loadMore: () => undefined,
      retry: () => undefined,
    };
  }
  return {
    everyone: query.data?.pages.flatMap((page) => page.people) ?? [],
    isLoading: query.isPending,
    isError: query.isError,
    hasMorePages: query.hasNextPage,
    isLoadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
    retry: () => void query.refetch(),
  };
}

/**
 * Followers and Following (design "Followers (popup)", "Followers" on phones): the two lists
 * with their counts, a search, six people at first and Show more, or an empty state.
 */
export function ConnectionsPanel(props: ConnectionsPanelProps) {
  const { person, list, emptyList } = props;
  const t = useTranslations('Feed.Connections');
  const tStates = useTranslations('Feed.PersonProfile');
  const [query, setQuery] = useState('');
  const [isAll, setIsAll] = useState(false);
  // Each list starts fresh: no search and only the first six.
  const [shownList, setShownList] = useState(list);
  if (shownList !== list) {
    setShownList(list);
    setQuery('');
    setIsAll(false);
  }
  const people = useListPeople(person, list, emptyList === list);
  const everyone = people.everyone;
  const matches = everyone.filter((entry) => matchesName(entry, query));
  const shown = isAll || query ? matches : matches.slice(0, CONNECTIONS_PAGE_SIZE);
  const hasMore = shown.length < matches.length || (isAll && people.hasMorePages);
  const showMore = () => {
    if (shown.length < matches.length) setIsAll(true);
    else people.loadMore();
  };
  const isFollowers = list === 'followers';

  if (people.isLoading || people.isError) {
    return (
      <div className="flex flex-col gap-4">
        <ListTabs {...props} />
        {people.isError ? (
          <div
            role="alert"
            className={cn('flex flex-col items-center gap-2 py-8 text-center', props.bodyClassName)}
          >
            <p className="text-body-md font-semibold text-fg">{tStates('states.errorTitle')}</p>
            <button
              type="button"
              onClick={people.retry}
              className={cn(
                'cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline',
                FOCUS,
              )}
            >
              {tStates('tryAgain')}
            </button>
          </div>
        ) : (
          <p
            role="status"
            className={cn('py-8 text-center text-body-sm text-fg-secondary', props.bodyClassName)}
          >
            {tStates('states.loading')}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <ListTabs {...props} />
      {everyone.length === 0 ? (
        <ProfileEmpty
          icon="users"
          title={isFollowers ? t('emptyFollowersTitle') : t('emptyFollowingTitle')}
          body={isFollowers ? t('emptyFollowersBody') : t('emptyFollowingBody')}
          className={cn('py-8 md:py-10', props.bodyClassName)}
        />
      ) : (
        <div key={list} className={cn('flex animate-fade-in flex-col gap-3', props.bodyClassName)}>
          <label className="relative flex items-center">
            <span className="sr-only">
              {isFollowers ? t('searchFollowers') : t('searchFollowing')}
            </span>
            <ShellIcon name="search" size={16} className="absolute left-3 text-icon" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={isFollowers ? t('searchFollowers') : t('searchFollowing')}
              className="h-10 w-full rounded-lg bg-subtle pr-3 pl-9 text-body-md text-fg placeholder:text-fg-tertiary focus-visible:shadow-focus focus-visible:outline-none"
            />
          </label>
          {/* The rows follow a frame after the popup (in a space as tall), so it opens at once. */}
          <Deferred
            fallback={
              <div aria-hidden className="shrink-0" style={{ height: shown.length * ROW_HEIGHT }} />
            }
          >
            {shown.length === 0 ? (
              <p role="status" className="py-6 text-center text-body-sm text-fg-secondary">
                {t('noResults', { query: query.trim() })}
              </p>
            ) : (
              <ul className="flex flex-col">
                {shown.map((entry) => (
                  <ConnectionRow key={entry.id} person={entry} />
                ))}
              </ul>
            )}
          </Deferred>
          {hasMore ? (
            <button
              type="button"
              onClick={showMore}
              disabled={people.isLoadingMore}
              className={cn(
                'w-fit cursor-pointer rounded-sm text-body-md font-medium text-link hover:underline',
                FOCUS,
              )}
            >
              {t('showMore')}
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}

type ConnectionsDialogProps = {
  person: FeedPerson;
  list: ConnectionList | null;
  onListChange: (list: ConnectionList) => void;
  onClose: () => void;
  emptyList?: ConnectionList | null;
};

/** The Followers and Following popup on tablet and desktop, titled with the person's name. */
export function ConnectionsDialog({
  person,
  list,
  onListChange,
  onClose,
  emptyList,
}: ConnectionsDialogProps) {
  const t = useTranslations('Feed.Connections');
  const titleId = useId();
  return (
    <Dialog open={list !== null} labelledBy={titleId} onDismiss={onClose} className="md:w-[400px]">
      <div className="flex items-center justify-between gap-4">
        <h2 id={titleId} className="text-h4 font-semibold text-fg md:text-h3">
          {person.name}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('close')}
          className={cn(
            '-m-1 grid size-8 cursor-pointer place-items-center rounded-full text-icon transition-colors duration-150 ease-out hover:bg-subtle',
            FOCUS,
          )}
        >
          <ShellIcon name="x" size={18} />
        </button>
      </div>
      {list ? (
        <ConnectionsPanel
          key={person.id}
          person={person}
          list={list}
          onListChange={onListChange}
          emptyList={emptyList}
        />
      ) : null}
    </Dialog>
  );
}
