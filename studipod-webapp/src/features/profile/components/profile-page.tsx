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
import { CollectionsRow } from '@/features/feed/components/profile/profile-collections';
import { profileCollections } from '@/features/feed/components/profile/profile-data';
import { PostGrid, ProfileEmpty, postItems } from '@/features/feed/components/profile/profile-grid';
import type { ProfilePreview } from '@/features/feed/components/profile/profile-preview';
import { ProfileError, ProfileSkeleton } from '@/features/feed/components/profile/profile-states';
import type { ConnectionList } from '@/features/feed/components/profile/profile-stats';
import { ProfileTabs, type ProfileTab } from '@/features/feed/components/profile/profile-tabs';
import { useProfileStatus } from '@/features/feed/components/profile/use-profile-status';
import { useFeedUi } from '@/features/feed/lib/feed-ui-store';
import { feedPerson, ME_ID } from '@/features/feed/lib/sample-feed';

import { ProfileHeader } from './profile-header';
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

function OwnPosts({ preview }: { preview: ProfilePreview }) {
  const t = useTranslations('Profile');
  const open = useFeedUi((state) => state.open);
  const posts = useOwnPosts();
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
  return <PostGrid items={postItems(posts)} label={t('tabs.posts')} />;
}

function OwnSaved() {
  const t = useTranslations('Profile');
  const items = useSavedItems();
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
    </div>
  );
}

function OwnTabs({ preview }: { preview: ProfilePreview }) {
  const t = useTranslations('Profile.tabs');
  const baseId = useId();
  const [tab, setTab] = useState<TabId>(preview === 'saved' ? 'saved' : 'posts');
  const about = useOwnAbout();
  const tabs: readonly ProfileTab<TabId>[] = [
    { id: 'posts', label: t('posts'), icon: 'grid' },
    { id: 'saved', label: t('saved'), icon: 'bookmark' },
    { id: 'about', label: t('about'), icon: 'user' },
  ];
  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <ProfileTabs tabs={tabs} active={tab} onChange={setTab} baseId={baseId} label={t('label')} />
      <div role="tabpanel" id={`${baseId}-panel`} aria-labelledby={`${baseId}-tab-${tab}`}>
        {tab === 'about' ? (
          <AboutCards content={about} />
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
  const profile = useOwnProfileView();
  const posts = useOwnPosts();
  const { status, retry } = useProfileStatus(preview);
  const [list, setList] = useState<ConnectionList | null>(null);
  const me = feedPerson(ME_ID);
  const collections = useMemo(() => profileCollections(me), [me]);
  const isEmpty = preview === 'no-posts' || posts.length === 0;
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

  const counts = { ...profile, posts: isEmpty ? 0 : posts.length };
  return (
    <div className={PROFILE_COLUMN}>
      <div className="flex flex-col gap-5 max-md:px-4 md:gap-8">
        <ProfileHeader profile={counts} onOpenList={setList} />
        {isEmpty ? null : <CollectionsRow personId={ME_ID} collections={collections} canAdd />}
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
