'use client';

import { useTranslations } from 'next-intl';

import { usePhonePageHeader } from '@/features/app-shell/lib/page-header';

import { profileHref } from '../../lib/feed-routes';
import { ConnectionsPanel } from './connections';
import { ProfileError, ProfileSkeleton, ProfileUnavailable } from './profile-states';
import type { ConnectionList } from './profile-stats';
import { useLiveProfile } from './use-live-profile';

type ConnectionsPageProps = { personId: string; list: ConnectionList };

/**
 * Followers and Following as a page (design "Mobile / Profile — Followers", "Following"):
 * phones open the lists here; tablet and desktop open the same lists in a popup. The two
 * counts switch between the pages.
 */
export function ConnectionsPage({ personId, list }: ConnectionsPageProps) {
  const t = useTranslations('Feed.PersonProfile');
  // The person (and their two counts) comes from their profile.
  const live = useLiveProfile(personId, true);
  const person = live.person;
  usePhonePageHeader({
    title: person?.name ?? t('unavailableMeta'),
    backHref: profileHref(personId),
    hasTabBar: true,
  });
  if (live.status === 'loading') return <ProfileSkeleton />;
  if (live.status === 'error') return <ProfileError onRetry={live.retry} />;
  if (!person) return <ProfileUnavailable />;
  return (
    <div className="mx-auto flex w-full max-w-[520px] flex-col max-md:-mx-4 max-md:w-auto md:rounded-2xl md:border md:border-line md:bg-surface md:p-6">
      <h1 className="mb-4 text-h3 font-semibold text-fg max-md:hidden">{person.name}</h1>
      <ConnectionsPanel
        person={person}
        list={list}
        onListChange={() => undefined}
        isPage
        bodyClassName="max-md:px-4"
      />
    </div>
  );
}
