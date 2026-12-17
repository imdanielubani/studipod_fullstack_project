'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { FeedAvatar } from '@/features/feed/components/feed-avatar';
import { useFeedStore } from '@/features/feed/lib/feed-store';
import { findFeedPerson } from '@/features/feed/lib/sample-feed';
import type { FeedPerson } from '@/features/feed/lib/types';

import { formatDay, type SettingsPreview } from '../../lib/sample-settings';
import { useSampleMutes } from '../../lib/sample-muted';
import { SettingsCard } from '../settings-ui';
import { BlockedUsers } from './blocked-users';

const ROW = 'flex items-center gap-3 border-line py-3 not-first:border-t';

type MutedEntry = { person: FeedPerson; mutedOn: string | null };

/** Sample mutes first, then people muted in the Feed during this visit ("Muted today"). */
function useMutedPeople(isEmptyPreview: boolean): readonly MutedEntry[] {
  const sample = useSampleMutes((state) => state.mutes);
  const feedMuted = useFeedStore((state) => state.muted);
  if (isEmptyPreview) return [];
  const sampleIds = new Set(sample.map((entry) => entry.personId));
  const fromFeed = Object.keys(feedMuted)
    .filter((id) => !sampleIds.has(id))
    .map((id) => ({ personId: id, mutedOn: null }));
  return [...sample, ...fromFeed].flatMap((entry) => {
    const person = findFeedPerson(entry.personId);
    return person ? [{ person, mutedOn: entry.mutedOn }] : [];
  });
}

/** An empty list: a round outlined icon, a title and one line. */
function EmptyList({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex animate-enter flex-col items-center gap-2 px-4 py-8 text-center">
      <span
        aria-hidden
        className="mb-1 grid size-16 place-items-center rounded-full border-2 border-fg text-fg"
      >
        <ShellIcon name="users" size={24} />
      </span>
      <p className="text-body-md font-semibold text-fg">{title}</p>
      <p className="max-w-[480px] text-body-sm text-fg-secondary">{body}</p>
    </div>
  );
}

function MutedInFeed({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Settings.Muted');
  const tc = useTranslations('Settings.Common');
  const titleId = useId();
  const muted = useMutedPeople(preview === 'empty');
  const unmuteSample = useSampleMutes((state) => state.unmute);
  const unmuteFeed = useFeedStore((state) => state.unmute);

  const unmute = (person: FeedPerson) => {
    unmuteSample(person.id);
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
        <ul aria-labelledby={titleId} className="-my-1 flex enter-stagger flex-col">
          {muted.map(({ person, mutedOn }) => (
            <li key={person.id} className={ROW}>
              <FeedAvatar person={person} size={40} />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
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
                size="md"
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

/** People blocked from the Feed during this visit, as rows at the top of Blocked users. */
function FeedBlockedRows({ people }: { people: readonly FeedPerson[] }) {
  const t = useTranslations('Settings.Muted');
  const tc = useTranslations('Settings.Common');
  const unblock = useFeedStore((state) => state.unblock);
  return (
    <>
      {people.map((person) => (
        <li key={person.id} className={ROW}>
          <FeedAvatar person={person} size={40} />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate text-body-md font-medium text-fg">{person.name}</p>
            <p className="text-body-sm text-fg-secondary">{t('feedBlocked')}</p>
          </div>
          <Button
            variant="secondary"
            size="md"
            aria-label={t('unblockLabel', { name: person.name })}
            onClick={() => {
              unblock(person.id);
              notify.success({
                id: `settings-unblock-${person.id}`,
                title: t('unblockedTitle', { name: person.name }),
                dismissLabel: tc('dismiss'),
              });
            }}
          >
            {t('unblock')}
          </Button>
        </li>
      ))}
    </>
  );
}

/**
 * Muted and blocked (design 20B · Feed, "Settings, muted and blocked"): people muted in the
 * Feed, with Unmute, over Blocked users, with Unblock. Nobody is told either way.
 */
export function MutedAndBlocked({ preview }: { preview: SettingsPreview }) {
  const feedBlocked = useFeedStore((state) => state.blocked);
  const people =
    preview === 'empty'
      ? []
      : Object.keys(feedBlocked).flatMap((id) => {
          const person = findFeedPerson(id);
          return person ? [person] : [];
        });
  return (
    <>
      <MutedInFeed preview={preview} />
      <BlockedUsers
        preview={preview}
        feedRows={<FeedBlockedRows people={people} />}
        feedCount={people.length}
      />
    </>
  );
}
