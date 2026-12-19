'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { cn } from '@/lib/utilities/cn';

import { useStoryRing } from '../../hooks/use-story-queries';
import { useStoryUi } from '../../lib/story-ui-store';
import { ME_ID } from '../../lib/sample-feed';
import type { FeedPerson } from '../../lib/types';

type ProfileStoryRingProps = {
  person: Pick<FeedPerson, 'id' | 'name' | 'relationship'>;
  className?: string;
  /** The profile photo as it shows without stories. */
  children: ReactNode;
};

/**
 * A profile photo with stories: a ring round it (brand while some are new, grey once all are
 * seen), and tapping it plays their stories. Only partners and you can see someone's stories,
 * so for anyone else, or without stories, the photo shows as it is.
 */
export function ProfileStoryRing({ person, className, children }: ProfileStoryRingProps) {
  const t = useTranslations('Feed.Stories.profile');
  const relationship = person.id === ME_ID ? 'you' : person.relationship;
  const ring = useStoryRing(person.id, relationship);
  const openViewer = useStoryUi((state) => state.openViewer);
  if (!ring.hasStories) return <>{children}</>;
  const label =
    person.id === ME_ID
      ? t('ringYours')
      : ring.hasUnseen
        ? t('ringNew', { name: person.name })
        : t('ring', { name: person.name });
  return (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      data-story-ring={ring.hasUnseen ? 'unseen' : 'seen'}
      onClick={() => openViewer([person.id], person.id)}
      className={cn(
        'grid shrink-0 cursor-pointer place-items-center rounded-full p-[3px] transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.97] motion-safe:animate-pop',
        ring.hasUnseen
          ? 'bg-linear-to-tr from-[#1d4ed8] via-[#2563eb] to-[#38bdf8]'
          : 'bg-[#cbd5e1]',
        className,
      )}
    >
      {/* The photo fills the ring, whatever size it has on its own. */}
      <span className="grid size-full place-items-center rounded-full bg-surface [&>*]:size-full">
        {children}
      </span>
    </button>
  );
}
