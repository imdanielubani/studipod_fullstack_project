'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { FeedAvatar } from '@/features/feed/components/feed-avatar';
import { useMutedPeopleQuery } from '@/features/feed/hooks/use-feed-queries';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import type { FeedPerson } from '@/features/feed/lib/types';

import { formatDay } from '../../lib/settings-model';
import { SettingsCard } from '../settings-ui';
import { BlockedUsers, EmptyList, LIST, ROW_TEXT } from './blocked-users';

const ROW = 'flex items-center gap-3';

type MutedEntry = { person: FeedPerson; mutedOn: string | null };

/** Everyone you muted, newest first, leaving the list as soon as you unmute. */
function useMutedPeople(): readonly MutedEntry[] {
  const feedMuted = useFeedStore((state) => state.muted);
  const live = useMutedPeopleQuery(true);
  return (live.data ?? [])
    .filter((entry) => feedMuted[entry.person.id])
    .map((entry) => ({ person: entry.person, mutedOn: entry.mutedAt }));
}

function MutedInFeed() {
  const t = useTranslations('Settings.Muted');
  const tc = useTranslations('Settings.Common');
  const titleId = useId();
  const muted = useMutedPeople();
  const unmuteFeed = useFeedStore((state) => state.unmute);

  const unmute = (person: FeedPerson) => {
    unmuteFeed(person.id);
    notify.success({
      id: `settings-unmute-${person.id}`,
      title: t('unmutedTitle', { name: person.name }),
      description: t('unmutedBody'),
      dismissLabel: tc('dismiss'),
    });
  };

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      {muted.length === 0 ? (
        <EmptyList title={t('emptyTitle')} body={t('emptyBody')} />
      ) : (
        <ul aria-labelledby={titleId} className={LIST}>
          {muted.map(({ person, mutedOn }) => (
            <li key={person.id} className={ROW}>
              <FeedAvatar person={person} size={40} />
              <div className={ROW_TEXT}>
                <p className="truncate text-body-md font-medium text-fg">{person.name}</p>
                <p className="text-body-sm text-fg-secondary">
                  {mutedOn
                    ? t('mutedOn', {
                        date: formatDay(new Date(mutedOn), { withYear: true, withWeekday: false }),
                      })
                    : t('mutedToday')}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => unmute(person)}
                aria-label={t('unmuteLabel', { name: person.name })}
              >
                {t('unmute')}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </SettingsCard>
  );
}

/**
 * Muted and blocked (design 20B · Feed, "Settings, muted and blocked"): people muted in the
 * Feed, with Unmute, over Blocked users, with Unblock. Nobody is told either way.
 */
export function MutedAndBlocked() {
  // Blocked users lists everyone blocked from the Feed too.
  return (
    <>
      <MutedInFeed />
      <BlockedUsers />
    </>
  );
}
