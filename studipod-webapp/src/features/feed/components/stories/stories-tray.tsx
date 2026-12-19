'use client';

import { useTranslations } from 'next-intl';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useStoryTray, type StoryTrayEntry } from '../../hooks/use-story-queries';
import { useStoryUi } from '../../lib/story-ui-store';
import { feedPerson, ME_ID } from '../../lib/sample-feed';
import { FeedAvatar } from '../feed-avatar';
import { StoryRing } from './story-ring';

const ITEM =
  'group flex w-[72px] shrink-0 cursor-pointer snap-start flex-col items-center gap-1.5 rounded-lg focus-visible:shadow-focus focus-visible:outline-none';
const AVATAR_MOTION = 'transition-transform duration-150 ease-out group-active:scale-[0.95]';

type StoriesTrayProps = {
  /** Posting is paused or needs a verified email: the plus dims and explains why. */
  isPostingBlocked: boolean;
  onPostingBlocked: () => void;
  className?: string;
};

/** "Your story": plays yours when you have some; the plus (or the circle without any) adds one. */
function YourStory({
  entry,
  peopleIds,
  isBlocked,
  onBlocked,
}: {
  entry: StoryTrayEntry | undefined;
  peopleIds: readonly string[];
  isBlocked: boolean;
  onBlocked: () => void;
}) {
  const t = useTranslations('Feed.Stories.tray');
  const openViewer = useStoryUi((state) => state.openViewer);
  const openCreate = useStoryUi((state) => state.openCreate);
  const me = entry?.person ?? feedPerson(ME_ID);
  const hasStories = (entry?.storyCount ?? 0) > 0;
  const create = () => (isBlocked ? onBlocked() : openCreate());
  const plus = (
    <span
      aria-hidden
      className={cn(
        'absolute right-0 bottom-0 grid size-5 place-items-center rounded-full border-2 border-surface bg-action-primary text-white',
        isBlocked && 'opacity-40',
      )}
    >
      <ShellIcon name="plus" size={12} />
    </span>
  );

  if (!hasStories) {
    return (
      <li className="shrink-0 snap-start">
        <button
          type="button"
          aria-label={t('addStory')}
          aria-haspopup="dialog"
          aria-disabled={isBlocked || undefined}
          onClick={create}
          className={ITEM}
        >
          <span className={cn('relative', AVATAR_MOTION)}>
            <StoryRing state="none">
              <FeedAvatar person={me} size={56} />
            </StoryRing>
            {plus}
          </span>
          <span className="w-full truncate text-center text-caption text-fg">{t('yourStory')}</span>
        </button>
      </li>
    );
  }

  return (
    <li className="relative shrink-0 snap-start">
      <button
        type="button"
        aria-label={t('watchYours')}
        aria-haspopup="dialog"
        onClick={() => openViewer([ME_ID, ...peopleIds], ME_ID)}
        className={ITEM}
      >
        <span className={AVATAR_MOTION}>
          <StoryRing state={entry?.hasUnseen ? 'unseen' : 'seen'}>
            <FeedAvatar person={me} size={56} />
          </StoryRing>
        </span>
        <span className="w-full truncate text-center text-caption text-fg">{t('yourStory')}</span>
      </button>
      <button
        type="button"
        aria-label={t('addStory')}
        aria-haspopup="dialog"
        aria-disabled={isBlocked || undefined}
        onClick={create}
        className="absolute top-[42px] left-[46px] grid size-6 cursor-pointer place-items-center rounded-full transition-transform duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none active:scale-90"
      >
        <span className="relative block size-5">{plus}</span>
      </button>
    </li>
  );
}

function PartnerStory({ entry, onOpen }: { entry: StoryTrayEntry; onOpen: () => void }) {
  const t = useTranslations('Feed.Stories.tray');
  const { person, hasUnseen } = entry;
  return (
    <li className="shrink-0 snap-start motion-safe:animate-pop">
      <button
        type="button"
        aria-label={
          hasUnseen ? t('watchNew', { name: person.name }) : t('watch', { name: person.name })
        }
        aria-haspopup="dialog"
        onClick={onOpen}
        className={ITEM}
      >
        <span className={AVATAR_MOTION}>
          <StoryRing state={hasUnseen ? 'unseen' : 'seen'}>
            <FeedAvatar person={person} size={56} />
          </StoryRing>
        </span>
        <span
          className={cn(
            'w-full truncate text-center text-caption',
            hasUnseen ? 'font-medium text-fg' : 'text-fg-secondary',
          )}
        >
          {person.name}
        </span>
      </button>
    </li>
  );
}

function LoadingCircles() {
  return (
    <>
      {[0, 1, 2, 3].map((key) => (
        <li key={key} aria-hidden className="flex w-[72px] shrink-0 flex-col items-center gap-1.5">
          <span className="size-[65px] animate-shimmer rounded-full bg-subtle" />
          <span className="h-3 w-12 animate-shimmer rounded bg-subtle" />
        </li>
      ))}
    </>
  );
}

/**
 * Stories at the top of the Feed: your circle first ("Your story", with a plus to add one),
 * then each study partner with a story, new ones first with a blue ring and seen ones grey.
 * The row scrolls sideways and snaps to each circle; every circle is a button, so Tab walks
 * along it. Opening one plays that partner's stories, then the next partner's.
 */
export function StoriesTray({ isPostingBlocked, onPostingBlocked, className }: StoriesTrayProps) {
  const t = useTranslations('Feed.Stories.tray');
  const tray = useStoryTray();
  const openViewer = useStoryUi((state) => state.openViewer);
  const people = tray.data?.people ?? [];
  const peopleIds = people.map((entry) => entry.person.id);

  return (
    <section
      aria-labelledby="stories-title"
      className={cn(
        'flex flex-col gap-2.5 border-b border-line bg-surface py-[13px] md:gap-3 md:rounded-2xl md:border md:p-4',
        className,
      )}
    >
      <h2
        id="stories-title"
        className="px-4 text-caption text-fg-secondary md:px-0 md:text-body-md md:font-medium md:text-fg"
      >
        {t('title')}
      </h2>
      <p className="px-4 text-caption text-fg-secondary md:px-0">{t('description')}</p>
      <ul
        aria-label={t('listLabel')}
        aria-busy={tray.isPending || undefined}
        className="scrollbar-none flex snap-x snap-mandatory scroll-px-4 gap-2 overflow-x-auto overscroll-x-contain px-4 md:scroll-px-0 md:gap-3 md:px-0"
      >
        <YourStory
          entry={tray.data?.mine}
          peopleIds={peopleIds}
          isBlocked={isPostingBlocked}
          onBlocked={onPostingBlocked}
        />
        {tray.isPending ? <LoadingCircles /> : null}
        {people.map((entry) => (
          <PartnerStory
            key={entry.person.id}
            entry={entry}
            onOpen={() => openViewer(peopleIds, entry.person.id)}
          />
        ))}
      </ul>
      {tray.isError ? (
        <p
          role="alert"
          className="flex items-center gap-2 px-4 text-caption text-fg-secondary md:px-0"
        >
          {t('loadError')}
          <button
            type="button"
            onClick={() => void tray.refetch()}
            className="cursor-pointer rounded font-medium text-action-primary underline-offset-2 hover:underline focus-visible:shadow-focus focus-visible:outline-none"
          >
            {t('tryAgain')}
          </button>
        </p>
      ) : null}
      {tray.isSuccess && people.length === 0 ? (
        <p className="px-4 text-caption text-fg-tertiary md:px-0">{t('empty')}</p>
      ) : null}
    </section>
  );
}
