'use client';

import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useState } from 'react';

import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { screenId } from '../../api/adapt';
import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { ME_ID } from '../../lib/feed-people';
import type { FeedPerson, FeedPost } from '../../lib/types';
import { ConnectionsDialog } from './connections';
import { LiveCollectionsRow } from './live-collections';
import { MoreMenu } from './person-actions';
import { PersonHeader } from './person-header';
import { AboutCards } from './profile-about';
import { GridFooter, GridSkeleton, PostGrid, postItems, ProfileEmpty } from './profile-grid';
import { BlockedNotice, ProfileError, ProfileSkeleton, ProfileUnavailable } from './profile-states';
import type { ConnectionList } from './profile-stats';
import { ProfileTabs, type ProfileTab } from './profile-tabs';
import { UnfollowDialog } from './unfollow-dialog';
import {
  useLiveAbout,
  useLivePersonPosts,
  useLiveProfile,
  type LiveProfile,
} from './use-live-profile';
import { useProfileActions } from './use-profile-actions';

/** Every profile page shares this column: 936px wide, edge to edge on phones. */
export const PROFILE_COLUMN =
  'mx-auto flex w-full max-w-[936px] flex-col gap-3 max-md:-mx-4 max-md:w-auto md:gap-8 lg:pt-4';

type TabId = 'posts' | 'about';

/** About from their Find partners profile, loading first. */
function LiveAbout({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.PersonProfile');
  const about = useLiveAbout(person, true);
  if (about.content) return <AboutCards content={about.content} />;
  if (about.isError) {
    return (
      <GridFooter
        hasMore={false}
        isLoadingMore={false}
        isError
        onMore={about.retry}
        onRetry={about.retry}
      />
    );
  }
  return (
    <p role="status" className="py-10 text-center text-body-sm text-fg-secondary">
      {t('states.loading')}
    </p>
  );
}

type GridState = {
  posts: readonly FeedPost[];
  isLoading: boolean;
  footer: React.ComponentProps<typeof GridFooter> | null;
};

/** The grid's posts, a page at a time. */
function useGridPosts(personId: string): GridState {
  const live = useLivePersonPosts(personId, true);
  return {
    posts: live.posts,
    isLoading: live.isLoading,
    footer: {
      hasMore: live.hasMore,
      isLoadingMore: live.isLoadingMore,
      isError: live.isError,
      onMore: live.loadMore,
      onRetry: live.retry,
    },
  };
}

function PersonTabs({ person }: { person: FeedPerson }) {
  const t = useTranslations('Feed.PersonProfile');
  const baseId = useId();
  const [tab, setTab] = useState<TabId>('posts');
  const { posts, isLoading, footer } = useGridPosts(person.id);
  const tabs: readonly ProfileTab<TabId>[] = [
    { id: 'posts', label: t('tabs.posts'), icon: 'grid' },
    { id: 'about', label: t('tabs.about'), icon: 'user' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-0">
      <ProfileTabs
        tabs={tabs}
        active={tab}
        onChange={setTab}
        baseId={baseId}
        label={t('tabs.label')}
      />
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'about' ? (
          <LiveAbout person={person} />
        ) : isLoading ? (
          <GridSkeleton />
        ) : posts.length === 0 && !footer?.isError ? (
          <ProfileEmpty
            icon="grid"
            title={t('noPostsTitle')}
            body={t('noPostsBody', { name: person.name })}
          />
        ) : (
          <>
            {posts.length > 0 ? (
              <PostGrid items={postItems(posts)} label={t('grid', { name: person.name })} />
            ) : null}
            {footer ? <GridFooter {...footer} /> : null}
          </>
        )}
      </div>
    </div>
  );
}

type PersonProfileProps = {
  person: FeedPerson;
  /** What the profile endpoint says beyond the person. */
  live: LiveProfile;
};

function PersonProfile({ person, live }: PersonProfileProps) {
  const [list, setList] = useState<ConnectionList | null>(null);
  const [unfollowing, setUnfollowing] = useState<FeedPerson | null>(null);
  const isBlocked = useFeedStore((state) => !!state.blocked[person.id]);
  const actions = useProfileActions(person);

  return (
    <>
      <div className="flex flex-col gap-4 max-md:px-4 md:gap-8">
        <PersonHeader
          person={person}
          isBlocked={isBlocked}
          onOpenList={setList}
          onUnfollow={() => setUnfollowing(person)}
          live={{
            hasNewReel: live.hasNewReel,
            followedBy: live.followedBy,
            othersYouKnow: live.othersYouKnow,
          }}
        />
        {isBlocked ? null : <LiveCollectionsRow personId={person.id} />}
      </div>
      {isBlocked ? <BlockedNotice person={person} /> : <PersonTabs person={person} />}
      <ConnectionsDialog
        person={person}
        list={list}
        onListChange={setList}
        onClose={() => setList(null)}
      />
      <UnfollowDialog
        person={unfollowing}
        onCancel={() => setUnfollowing(null)}
        onConfirm={() => {
          setUnfollowing(null);
          actions.unfollow();
        }}
      />
    </>
  );
}

type PersonProfilePageProps = { personId: string };

/**
 * `/people/[personId]` (design 20B · Feed, 10 · Profile): another candidate's profile, with
 * its loading, couldn't load, not available and blocked states. Phones: their name in the
 * top bar with Back and ⋯, and the tab bar. The Feed's popups open over it.
 */
export function PersonProfilePage({ personId }: PersonProfilePageProps) {
  const t = useTranslations('Feed.PersonProfile');
  const router = useRouter();
  // A link to your own profile by your id opens /profile.
  const isMe = screenId(personId) === ME_ID;
  const live = useLiveProfile(personId, !isMe);
  useEffect(() => {
    if (isMe) router.replace(FEED_ROUTES.myProfile);
  }, [isMe, router]);
  const isGone = live.status === 'notFound';
  const person = isGone || personId === ME_ID ? undefined : live.person;
  const status = isGone ? 'ready' : live.status;
  const retry = live.retry;

  const trailing = useMemo(
    () =>
      person && status === 'ready' ? (
        <MoreMenu
          person={person}
          triggerClassName="grid size-11 cursor-pointer place-items-center rounded-full text-fg focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle"
        />
      ) : undefined,
    [person, status],
  );
  usePhonePageHeader({
    // Loading, Couldn't load and Not available keep a plain "Profile" title (design).
    title: person && status === 'ready' ? person.name : t('phoneTitle'),
    backHref: FEED_ROUTES.feed,
    hasTabBar: true,
    trailing,
  });

  return (
    <div className={cn(PROFILE_COLUMN, status !== 'ready' && 'min-h-[60dvh]')}>
      {isMe ? (
        <ProfileSkeleton />
      ) : !isGone && status !== 'ready' ? (
        status === 'error' ? (
          <ProfileError onRetry={retry} />
        ) : (
          <ProfileSkeleton />
        )
      ) : !person ? (
        <ProfileUnavailable />
      ) : (
        <PersonProfile person={person} live={live} />
      )}
    </div>
  );
}
