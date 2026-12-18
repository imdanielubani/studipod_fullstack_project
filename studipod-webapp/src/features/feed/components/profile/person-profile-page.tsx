'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';
import { cn } from '@/lib/utilities/cn';

import { FEED_ROUTES } from '../../lib/feed-routes';
import { useFeedStore } from '../../lib/feed-store';
import { findFeedPerson, ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';
import { useSafetyToasts } from '../safety/use-safety-toasts';
import { ConnectionsDialog } from './connections';
import { MoreMenu } from './person-actions';
import { PersonHeader } from './person-header';
import { AboutCards } from './profile-about';
import { CollectionsRow } from './profile-collections';
import { profileCollections, profilePosts } from './profile-data';
import { PostGrid, postItems, ProfileEmpty } from './profile-grid';
import type { ProfilePreview } from './profile-preview';
import { BlockedNotice, ProfileError, ProfileSkeleton, ProfileUnavailable } from './profile-states';
import type { ConnectionList } from './profile-stats';
import { ProfileTabs, type ProfileTab } from './profile-tabs';
import { UnfollowDialog } from './unfollow-dialog';
import { usePersonAbout } from './use-person-about';
import { useProfileActions } from './use-profile-actions';
import { usePreviewToast, useProfileStatus } from './use-profile-status';

/** Every profile page shares this column: 936px wide, edge to edge on phones. */
export const PROFILE_COLUMN =
  'mx-auto flex w-full max-w-[936px] flex-col gap-3 max-md:-mx-4 max-md:w-auto md:gap-8 lg:pt-4';

type TabId = 'posts' | 'about';

function PersonTabs({ person, preview }: { person: FeedPerson; preview: ProfilePreview }) {
  const t = useTranslations('Feed.PersonProfile');
  const baseId = useId();
  const [tab, setTab] = useState<TabId>('posts');
  const deleted = useFeedStore((state) => state.deleted);
  const about = usePersonAbout(person);
  const posts = preview === 'no-posts' ? [] : profilePosts(person.id, deleted);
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
          <AboutCards content={about} />
        ) : posts.length === 0 ? (
          <ProfileEmpty
            icon="grid"
            title={t('noPostsTitle')}
            body={t('noPostsBody', { name: person.name })}
          />
        ) : (
          <PostGrid items={postItems(posts)} label={t('grid', { name: person.name })} />
        )}
      </div>
    </div>
  );
}

function PersonProfile({ person, preview }: { person: FeedPerson; preview: ProfilePreview }) {
  const [list, setList] = useState<ConnectionList | null>(null);
  const [unfollowing, setUnfollowing] = useState<FeedPerson | null>(null);
  const isBlocked = useFeedStore((state) => !!state.blocked[person.id]);
  const actions = useProfileActions(person);
  const collections = useMemo(() => profileCollections(person), [person]);
  const emptyList =
    preview === 'no-followers' ? 'followers' : preview === 'no-following' ? 'following' : null;

  return (
    <>
      <div className="flex flex-col gap-4 max-md:px-4 md:gap-8">
        <PersonHeader
          person={person}
          isBlocked={isBlocked}
          onOpenList={setList}
          onUnfollow={() => setUnfollowing(person)}
        />
        {isBlocked || preview === 'no-posts' ? null : (
          <CollectionsRow personId={person.id} collections={collections} />
        )}
      </div>
      {isBlocked ? (
        <BlockedNotice person={person} />
      ) : (
        <PersonTabs person={person} preview={preview} />
      )}
      <ConnectionsDialog
        person={person}
        list={list}
        onListChange={setList}
        onClose={() => setList(null)}
        emptyList={emptyList}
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

type PersonProfilePageProps = { personId: string; preview: ProfilePreview };

/**
 * `/people/[personId]` (design 20B · Feed, 10 · Profile): another candidate's profile, with
 * its loading, couldn't load, not available and blocked states. Phones: their name in the
 * top bar with Back and ⋯, and the tab bar. The Feed's popups open over it.
 */
export function PersonProfilePage({ personId, preview }: PersonProfilePageProps) {
  const t = useTranslations('Feed.PersonProfile');
  const found = personId === ME_ID ? undefined : findFeedPerson(personId);
  const person = preview === 'unavailable' ? undefined : found;
  const { status, retry } = useProfileStatus(preview);
  usePreviewToast(preview);

  // `?preview=blocked` starts the visit just after Block, with its toast, so Unblock works
  // as it would.
  const toasts = useSafetyToasts();
  const hasBlocked = useRef(false);
  useEffect(() => {
    if (preview !== 'blocked' || !person || hasBlocked.current) return;
    hasBlocked.current = true;
    useFeedStore.getState().block(person.id);
    toasts.blocked(person, { isOnProfile: true });
  }, [preview, person, toasts]);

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
      {!person ? (
        <ProfileUnavailable />
      ) : status === 'loading' ? (
        <ProfileSkeleton />
      ) : status === 'error' ? (
        <ProfileError onRetry={retry} />
      ) : (
        <PersonProfile person={person} preview={preview} />
      )}
    </div>
  );
}
