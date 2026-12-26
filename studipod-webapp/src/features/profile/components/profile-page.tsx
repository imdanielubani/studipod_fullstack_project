'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { ConnectionsDialog } from '@/features/feed/components/profile/connections';
import { PROFILE_COLUMN } from '@/features/feed/components/profile/person-profile-page';
import { AboutCards } from '@/features/feed/components/profile/profile-about';
import { LiveCollectionsRow } from '@/features/feed/components/profile/live-collections';
import {
  GridFooter,
  GridSkeleton,
  PostGrid,
  ProfileEmpty,
  postItems,
} from '@/features/feed/components/profile/profile-grid';
import { ProfileError, ProfileSkeleton } from '@/features/feed/components/profile/profile-states';
import type { ConnectionList } from '@/features/feed/components/profile/profile-stats';
import { ProfileTabs, type ProfileTab } from '@/features/feed/components/profile/profile-tabs';
import {
  useLivePersonPosts,
  useLiveProfile,
  useLiveSaved,
  type LivePosts,
} from '@/features/feed/components/profile/use-live-profile';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { feedPerson, ME_ID } from '@/features/feed/lib/feed-people';

import { ProfileHeader } from './profile-header';
import { useLiveOwnAbout, useLiveOwnHeader } from './use-live-own-about';
import { useOwnProfileView } from './use-own-profile-view';

type TabId = 'posts' | 'saved' | 'about';

function SettingsLink() {
  const t = useTranslations('Profile');
  return (
    <Link
      href={SHELL_ROUTES.settings}
      aria-label={t('openSettings')}
      className="grid size-11 place-items-center rounded-full text-fg transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:bg-subtle"
    >
      <ShellIcon name="settings" size={22} />
    </Link>
  );
}

/** Your posts: every one of yours (hidden and removed too). */
function useMyPosts(): Pick<LivePosts, 'posts' | 'isLoading'> & {
  footer: React.ComponentProps<typeof GridFooter> | null;
} {
  const live = useLivePersonPosts(ME_ID, true);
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

function OwnPosts() {
  const t = useTranslations('Profile');
  const open = useFeedUi((state) => state.open);
  const { posts, isLoading, footer } = useMyPosts();
  if (isLoading) return <GridSkeleton />;
  if (footer?.isError && posts.length === 0) return <GridFooter {...footer} />;
  if (posts.length === 0) {
    return (
      <ProfileEmpty
        icon="image"
        title={t('noPostsTitle')}
        body={t('noPostsBody')}
        action={
          <Button size="md" onClick={() => open({ kind: 'composer', mode: 'post' })}>
            <ShellIcon name="plus" size={16} />
            {t('writePost')}
          </Button>
        }
      />
    );
  }
  return (
    <>
      <PostGrid items={postItems(posts)} label={t('tabs.posts')} />
      {footer ? <GridFooter {...footer} /> : null}
    </>
  );
}

function OwnSaved() {
  const t = useTranslations('Profile');
  const live = useLiveSaved(true);
  const items = live.items;
  if (live.isLoading) return <GridSkeleton />;
  if (live.isError && items.length === 0) {
    return (
      <GridFooter
        hasMore={false}
        isLoadingMore={false}
        isError
        onMore={live.retry}
        onRetry={live.retry}
      />
    );
  }
  if (items.length === 0) {
    return <ProfileEmpty icon="bookmark" title={t('savedEmptyTitle')} body={t('savedEmptyBody')} />;
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-body-sm text-fg-secondary max-md:px-4">
        <ShellIcon name="eye-off" size={16} />
        {t('savedNote')}
      </p>
      <PostGrid items={items} label={t('tabs.saved')} />
      <GridFooter
        hasMore={live.hasMore}
        isLoadingMore={live.isLoadingMore}
        isError={live.isError}
        onMore={live.loadMore}
        onRetry={live.retry}
      />
    </div>
  );
}

/** Your About tab: what you saved, loading first. */
function OwnAbout() {
  const t = useTranslations('Feed.PersonProfile');
  const live = useLiveOwnAbout(true);
  if (live.content) return <AboutCards content={live.content} />;
  if (live.isError) {
    return (
      <GridFooter
        hasMore={false}
        isLoadingMore={false}
        isError
        onMore={live.retry}
        onRetry={live.retry}
      />
    );
  }
  return (
    <p role="status" className="py-10 text-center text-body-sm text-fg-secondary">
      {t('states.loading')}
    </p>
  );
}

function OwnTabs() {
  const t = useTranslations('Profile.tabs');
  const baseId = useId();
  const [tab, setTab] = useState<TabId>('posts');
  const tabs: readonly ProfileTab<TabId>[] = [
    { id: 'posts', label: t('posts'), icon: 'grid' },
    { id: 'saved', label: t('saved'), icon: 'bookmark' },
    { id: 'about', label: t('about'), icon: 'user' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-0">
      <ProfileTabs tabs={tabs} active={tab} onChange={setTab} baseId={baseId} label={t('label')} />
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'about' ? <OwnAbout /> : tab === 'saved' ? <OwnSaved /> : <OwnPosts />}
      </div>
    </div>
  );
}

/**
 * `/profile`, Account in the sidebar (design 20B · Feed, 10 · Profile, "Your profile"): your
 * profile as other candidates see it, with Edit profile (Settings › Profile), Share profile
 * and Settings, your collections, and Posts, Saved and About. Your posts are the ones you
 * share in the Feed. Phones: your name in the top bar with Back and a Settings gear.
 */
export function ProfilePage() {
  const sessionProfile = useOwnProfileView();
  // Your numbers from /feed/people/me (the header waits for them).
  const live = useLiveProfile(ME_ID, true);
  const liveHeader = useLiveOwnHeader(true);
  const status = live.status === 'notFound' ? 'error' : live.status;
  const retry = live.retry;
  const profile = useMemo(
    () =>
      live.person
        ? {
            ...sessionProfile,
            posts: live.person.postCount,
            followers: live.person.followerCount,
            following: live.person.followingCount,
            ...(liveHeader ?? { studyLine: null, bio: '', place: null }),
          }
        : sessionProfile,
    [live.person, liveHeader, sessionProfile],
  );
  const [list, setList] = useState<ConnectionList | null>(null);
  const me = feedPerson(ME_ID);
  const trailing = useMemo(() => <SettingsLink />, []);
  usePhonePageHeader({
    title: profile.name,
    backHref: SHELL_ROUTES.home,
    hasTabBar: true,
    trailing,
  });

  if (status !== 'ready') {
    return (
      <div className={PROFILE_COLUMN}>
        {status === 'loading' ? <ProfileSkeleton /> : <ProfileError onRetry={retry} />}
      </div>
    );
  }

  return (
    <div className={PROFILE_COLUMN}>
      <div className="flex flex-col gap-4 max-md:px-4 md:gap-8">
        <ProfileHeader profile={profile} onOpenList={setList} />
        {/* Your collections and New. */}
        <LiveCollectionsRow personId={ME_ID} />
      </div>
      <OwnTabs />
      <ConnectionsDialog
        person={{
          ...me,
          name: profile.name,
          followerCount: profile.followers,
          followingCount: profile.following,
        }}
        list={list}
        onListChange={setList}
        onClose={() => setList(null)}
      />
    </div>
  );
}
