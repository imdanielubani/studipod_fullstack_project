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
import { CollectionsRow } from '@/features/feed/components/profile/profile-collections';
import { profileCollections } from '@/features/feed/components/profile/profile-data';
import {
  GridFooter,
  GridSkeleton,
  PostGrid,
  ProfileEmpty,
  postItems,
} from '@/features/feed/components/profile/profile-grid';
import type { ProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { ProfileError, ProfileSkeleton } from '@/features/feed/components/profile/profile-states';
import type { ConnectionList } from '@/features/feed/components/profile/profile-stats';
import { ProfileTabs, type ProfileTab } from '@/features/feed/components/profile/profile-tabs';
import {
  useLivePersonPosts,
  useLiveProfile,
  useLiveSaved,
  type LivePosts,
} from '@/features/feed/components/profile/use-live-profile';
import { useProfileStatus } from '@/features/feed/components/profile/use-profile-status';
import { isFeedLive } from '@/features/feed/api';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { feedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

import { ProfileHeader } from './profile-header';
import { useLiveOwnAbout, useLiveOwnHeader } from './use-live-own-about';
import { useOwnAbout } from './use-own-about';
import { useOwnPosts, useSavedItems, useSeedSavedPreview } from './use-own-posts';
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

/** Your posts: with the API, every one of yours (in review, hidden and removed too). */
function useMyPosts(): Pick<LivePosts, 'posts' | 'isLoading'> & {
  footer: React.ComponentProps<typeof GridFooter> | null;
} {
  const isLive = isFeedLive();
  const sample = useOwnPosts();
  const live = useLivePersonPosts(ME_ID, isLive);
  if (!isLive) return { posts: sample, isLoading: false, footer: null };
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

function OwnPosts({ preview }: { preview: ProfilePreview }) {
  const t = useTranslations('Profile');
  const open = useFeedUi((state) => state.open);
  const { posts, isLoading, footer } = useMyPosts();
  if (isLoading) return <GridSkeleton />;
  if (footer?.isError && posts.length === 0) return <GridFooter {...footer} />;
  if (posts.length === 0 || preview === 'no-posts') {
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
  const isLive = isFeedLive();
  const sample = useSavedItems();
  const live = useLiveSaved(isLive);
  const items = isLive ? live.items : sample;
  if (isLive && live.isLoading) return <GridSkeleton />;
  if (isLive && live.isError && items.length === 0) {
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
      {isLive ? (
        <GridFooter
          hasMore={live.hasMore}
          isLoadingMore={live.isLoadingMore}
          isError={live.isError}
          onMore={live.loadMore}
          onRetry={live.retry}
        />
      ) : null}
    </div>
  );
}

/** Your About tab: the sample's details, or with the API what you saved, loading first. */
function OwnAbout() {
  const t = useTranslations('Feed.PersonProfile');
  const isLive = isFeedLive();
  const sample = useOwnAbout();
  const live = useLiveOwnAbout(isLive);
  if (!isLive) return <AboutCards content={sample} />;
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

function OwnTabs({ preview }: { preview: ProfilePreview }) {
  const t = useTranslations('Profile.tabs');
  const baseId = useId();
  const [tab, setTab] = useState<TabId>(preview === 'saved' ? 'saved' : 'posts');
  const tabs: readonly ProfileTab<TabId>[] = [
    { id: 'posts', label: t('posts'), icon: 'grid' },
    { id: 'saved', label: t('saved'), icon: 'bookmark' },
    { id: 'about', label: t('about'), icon: 'user' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-0">
      <ProfileTabs tabs={tabs} active={tab} onChange={setTab} baseId={baseId} label={t('label')} />
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'about' ? (
          <OwnAbout />
        ) : tab === 'saved' ? (
          <OwnSaved />
        ) : (
          <OwnPosts preview={preview} />
        )}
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
export function ProfilePage({ preview = 'none' }: { preview?: ProfilePreview }) {
  const isLive = isFeedLive();
  const sampleProfile = useOwnProfileView();
  const { posts } = useMyPosts();
  const sample = useProfileStatus(preview);
  // With the API: your numbers from /feed/people/me (the header waits for them).
  const live = useLiveProfile(ME_ID, isLive);
  const liveHeader = useLiveOwnHeader(isLive);
  const status = isLive && live.status !== 'notFound' ? live.status : sample.status;
  const retry = isLive ? live.retry : sample.retry;
  const profile = useMemo(
    () =>
      isLive && live.person
        ? {
            ...sampleProfile,
            posts: live.person.postCount,
            followers: live.person.followerCount,
            following: live.person.followingCount,
            ...(liveHeader ?? { studyLine: null, bio: '', place: null }),
          }
        : sampleProfile,
    [isLive, live.person, liveHeader, sampleProfile],
  );
  const [list, setList] = useState<ConnectionList | null>(null);
  const me = feedPerson(ME_ID);
  // The sample builds collections from your subjects; with the API they are your own.
  const collections = useMemo(() => (isLive ? [] : profileCollections(me)), [isLive, me]);
  const isEmpty = preview === 'no-posts' || (isLive ? profile.posts === 0 : posts.length === 0);
  useSeedSavedPreview(preview === 'saved');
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

  const counts = { ...profile, posts: isEmpty ? 0 : isLive ? profile.posts : posts.length };
  return (
    <div className={PROFILE_COLUMN}>
      <div className="flex flex-col gap-4 max-md:px-4 md:gap-8">
        <ProfileHeader profile={counts} onOpenList={setList} />
        {isLive ? (
          <LiveCollectionsRow personId={ME_ID} />
        ) : isEmpty ? null : (
          <CollectionsRow personId={ME_ID} collections={collections} />
        )}
      </div>
      <OwnTabs preview={preview} />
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
        emptyList={
          preview === 'no-followers' ? 'followers' : preview === 'no-following' ? 'following' : null
        }
      />
    </div>
  );
}
