'use client';

import { useTranslations } from 'next-intl';

import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';

import { isFeedLive } from '../../api';
import { profileHref } from '../../lib/feed-routes';
import { findFeedPerson } from '../../lib/sample-feed';
import { ConnectionsPanel } from './connections';
import type { ProfilePreview } from './profile-preview';
import { ProfileError, ProfileSkeleton, ProfileUnavailable } from './profile-states';
import type { ConnectionList } from './profile-stats';
import { useLiveProfile } from './use-live-profile';

type ConnectionsPageProps = { personId: string; list: ConnectionList; preview: ProfilePreview };

/**
 * Followers and Following as a page (design "Mobile / Profile — Followers", "Following"):
 * phones open the lists here; tablet and desktop open the same lists in a popup. The two
 * counts switch between the pages.
 */
export function ConnectionsPage({ personId, list, preview }: ConnectionsPageProps) {
  const t = useTranslations('Feed.PersonProfile');
  const isLive = isFeedLive();
  // With the API the person (and their two counts) comes from their profile.
  const live = useLiveProfile(personId, isLive);
  const person = isLive ? live.person : findFeedPerson(personId);
  const emptyList =
    preview === 'no-followers' ? 'followers' : preview === 'no-following' ? 'following' : null;
  usePhonePageHeader({
    title: person?.name ?? t('unavailableMeta'),
    backHref: profileHref(personId),
    hasTabBar: true,
  });
  if (isLive && live.status === 'loading') return <ProfileSkeleton />;
  if (isLive && live.status === 'error') return <ProfileError onRetry={live.retry} />;
  if (!person) return <ProfileUnavailable />;
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col max-md:-mx-4 max-md:w-auto md:rounded-2xl md:border md:border-line md:bg-surface md:p-6">
      <h1 className="mb-4 text-h3 font-semibold text-fg max-md:hidden">{person.name}</h1>
      <ConnectionsPanel
        person={person}
        list={list}
        onListChange={() => undefined}
        emptyList={emptyList}
        isPage
        bodyClassName="max-md:px-4"
      />
    </div>
  );
}
