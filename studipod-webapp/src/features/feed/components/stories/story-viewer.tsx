'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type TouchEvent,
} from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { STORY_RULES } from '../../api/stories';
import {
  refreshStories,
  useDeleteStory,
  useMarkStoryViewed,
  usePersonStories,
} from '../../hooks/use-story-queries';
import { useFeedStore } from '../../lib/feed-store';
import { useStoryUi } from '../../lib/story-ui-store';
import { ME_ID } from '../../lib/feed-people';
import { isBackdropClick } from '../backdrop-close';
import { ScreenButton } from '../reels/reel-controls';
import { ReelsScreen } from '../reels/reels-screen';
import { ReelsLoading, ReelsMessage, ReelsStateButton } from '../reels/reels-states';
import { DeleteStoryDialog, StoryReportDialog, StoryViewersDialog } from './story-dialogs';
import { StoryFooter, StoryHeader } from './story-viewer-parts';
import { StoryMedia } from './story-media';
import {
  firstUnseenIndex,
  nextStep,
  previousStep,
  type StoryPosition,
  type StoryStep,
} from './story-steps';
import { useStoryClock } from './use-story-clock';

/** Held this long, a press pauses the story instead of moving on. */
const HOLD_MS = 220;
/** A swipe at least this long closes (down) or changes person (sideways). */
const SWIPE_PX = 60;
/** A press that moves further than this is a swipe, not a tap. */
const TAP_SLOP_PX = 10;

type Dialogs = 'viewers' | 'delete' | 'report' | null;

/** The overlay: shows the viewer while it is the open story screen. */
export function StoryViewerOverlay() {
  const overlay = useStoryUi((state) => state.overlay);
  if (overlay?.kind !== 'viewer') return null;
  return (
    <StoryViewer
      personIds={overlay.personIds}
      personIndex={overlay.index}
      {...(overlay.storyId ? { startStoryId: overlay.storyId } : {})}
    />
  );
}

type StoryViewerProps = {
  personIds: readonly string[];
  personIndex: number;
  /** Start the first person at this story (a reply in Messages opens the one it answered). */
  startStoryId?: string;
};

/**
 * Stories, full screen on phones and a centred card on tablet and desktop: bars along the top
 * for each story, tap the right side (or →) for the next and the left (or ←) for the previous,
 * hold to pause, swipe down or Escape to close. Photos show for five seconds; videos play to
 * their end. After a person's last story the next person's start; after the last, it closes.
 */
export function StoryViewer({ personIds, personIndex, startStoryId }: StoryViewerProps) {
  const t = useTranslations('Feed.Stories.viewer');
  const tToasts = useTranslations('Feed.Stories.toasts');
  const dismissLabel = useTranslations('Feed.Toasts')('dismiss');
  const client = useQueryClient();
  const close = useStoryUi((state) => state.close);
  const showPerson = useStoryUi((state) => state.showPerson);
  const personId = personIds[personIndex] ?? ME_ID;
  const query = usePersonStories(personId);
  const stories = query.data?.stories ?? [];
  const person = query.data?.person;
  const isMine = personId === ME_ID;
  const markViewed = useMarkStoryViewed();
  const deleteStory = useDeleteStory();
  const isMuted = useFeedStore((state) => state.isMuted);
  const setMuted = useFeedStore((state) => state.setMuted);

  // Where this person's stories start: their first unseen one (yours from the first).
  const [start, setStart] = useState<{ personId: string; story: number } | null>(null);
  if (query.isSuccess && start?.personId !== personId) {
    const asked = startStoryId ? stories.findIndex((entry) => entry.id === startStoryId) : -1;
    setStart({
      personId,
      story: asked >= 0 ? asked : isMine ? 0 : firstUnseenIndex(stories),
    });
  }
  const [storyIndex, setStoryIndex] = useState<{ personId: string; index: number } | null>(null);
  const index =
    storyIndex?.personId === personId
      ? storyIndex.index
      : start?.personId === personId
        ? start.story
        : 0;
  const story = stories[Math.min(index, stories.length - 1)];
  const position: StoryPosition = { person: personIndex, story: index };

  const [isPaused, setIsPaused] = useState(false);
  const [isHeld, setIsHeld] = useState(false);
  // Writing a reply (or "Sent" showing) holds the story on screen: it doesn't move on, but a
  // video keeps playing (looping at its end) behind the keyboard, like Instagram.
  const [isReplying, setIsReplying] = useState(false);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [videoProgress, setVideoProgress] = useState({ id: '', value: 0 });
  // Sideways slide direction for the next person's card.
  const [direction, setDirection] = useState<1 | -1>(1);

  const shut = useCallback(() => {
    close();
    void refreshStories(client);
  }, [close, client]);

  const go = useCallback(
    (step: StoryStep) => {
      setIsPaused(false);
      if (step.kind === 'close') shut();
      else if (step.kind === 'story') setStoryIndex({ personId, index: step.story });
      else if (step.kind === 'restart') setStoryIndex({ personId, index: 0 });
      else {
        setDirection(step.person > personIndex ? 1 : -1);
        showPerson(step.person);
      }
    },
    [personId, personIndex, shut, showPerson],
  );
  const goNext = () => go(nextStep(position, stories.length, personIds.length));
  const goPrevious = () => go(previousStep(position));

  // Playing: the video runs. Running: the story also moves on by itself when it is done.
  const isPlaying = !!story && !isPaused && !isHeld && dialog === null;
  const isRunning = isPlaying && !isReplying;
  const isVideo = story?.kind === 'video' && !!story.url;
  const photoProgress = useStoryClock({
    storyKey: story?.id ?? '',
    durationMs: story && !isVideo ? STORY_RULES.photoMs : null,
    isRunning,
    onDone: goNext,
  });
  const progress = isVideo
    ? videoProgress.id === story?.id
      ? videoProgress.value
      : 0
    : photoProgress;

  // Opening a partner's story tells the server you saw it (once).
  const storyId = story?.id;
  const isSeen = story?.isSeen ?? true;
  const { mutate: mark } = markViewed;
  useEffect(() => {
    if (storyId && !isMine && !isSeen) mark({ personId, storyId });
  }, [storyId, isMine, isSeen, personId, mark]);

  // A person with no stories left (all gone): move on.
  const isEmpty = query.isSuccess && stories.length === 0;
  useEffect(() => {
    if (!isEmpty || personIds.length <= 1) return;
    if (personIndex + 1 < personIds.length) showPerson(personIndex + 1);
    else shut();
  }, [isEmpty, personIndex, personIds.length, showPerson, shut]);

  const press = useRef<{ x: number; y: number; at: number; timer: number | null } | null>(null);
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, a')) return;
    const timer = window.setTimeout(() => setIsHeld(true), HOLD_MS);
    press.current = { x: event.clientX, y: event.clientY, at: Date.now(), timer };
  };
  const releasePress = () => {
    const current = press.current;
    if (current?.timer) window.clearTimeout(current.timer);
    press.current = null;
    return current;
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const current = releasePress();
    if (!current) return;
    if (isHeld) {
      setIsHeld(false);
      return;
    }
    const moved = Math.hypot(event.clientX - current.x, event.clientY - current.y);
    if (moved > TAP_SLOP_PX) return;
    const box = event.currentTarget.getBoundingClientRect();
    const isLeft = box.width > 0 && event.clientX - box.left < box.width / 3;
    if (isLeft) goPrevious();
    else goNext();
  };
  const onPointerCancel = () => {
    releasePress();
    setIsHeld(false);
  };

  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (event: TouchEvent) => {
    const touch = event.touches[0];
    touchStart.current = touch ? { x: touch.clientX, y: touch.clientY } : null;
  };
  const onTouchEnd = (event: TouchEvent) => {
    const begin = touchStart.current;
    const touch = event.changedTouches[0];
    touchStart.current = null;
    if (!begin || !touch) return;
    const dx = touch.clientX - begin.x;
    const dy = touch.clientY - begin.y;
    if (dy > SWIPE_PX && dy > Math.abs(dx)) shut();
    else if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0)
        go(
          personIndex + 1 < personIds.length
            ? { kind: 'person', person: personIndex + 1 }
            : { kind: 'close' },
        );
      else if (personIndex > 0) go({ kind: 'person', person: personIndex - 1 });
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // Keys typed in the reply field are words, not story controls.
    if ((event.target as HTMLElement).closest('input, textarea')) return;
    const isControl = !!(event.target as HTMLElement).closest('button, a');
    if (event.key === 'Escape') shut();
    else if (event.key === 'ArrowRight') goNext();
    else if (event.key === 'ArrowLeft') goPrevious();
    else if ((event.key === ' ' && !isControl) || event.key === 'k') setIsPaused((value) => !value);
    else return;
    event.preventDefault();
  };

  const onDelete = () => {
    if (!story) return;
    const remaining = stories.length - 1;
    deleteStory.mutate(
      { personId, storyId: story.id },
      {
        onSuccess: () => {
          setDialog(null);
          notify.success({
            id: 'story-deleted',
            title: tToasts('deleted'),
            phoneText: tToasts('deleted'),
            dismissLabel,
          });
          if (remaining <= 0) go(nextStep({ person: personIndex, story: 0 }, 0, personIds.length));
          else setStoryIndex({ personId, index: Math.min(index, remaining - 1) });
        },
        onError: () =>
          notify.error({
            id: 'story-deleted',
            title: tToasts('deleteFailed'),
            phoneText: tToasts('deleteFailed'),
            dismissLabel,
          }),
      },
    );
  };

  const label = person ? (isMine ? t('yours') : person.name) : t('label');

  if (query.isError || (isEmpty && personIds.length <= 1)) {
    return (
      <ReelsScreen label={t('label')} onKeyDown={(event) => event.key === 'Escape' && shut()}>
        <div className="flex h-full items-center justify-center md:py-10">
          <ReelsMessage
            isAlert={query.isError}
            icon={query.isError ? 'alert' : 'eye-off'}
            title={query.isError ? t('errorTitle') : t('goneTitle')}
            body={query.isError ? t('errorBody') : t('goneBody')}
            action={
              query.isError ? (
                <ReelsStateButton onClick={() => void query.refetch()}>
                  {t('tryAgain')}
                </ReelsStateButton>
              ) : (
                <ReelsStateButton onClick={shut}>{t('backToFeed')}</ReelsStateButton>
              )
            }
          />
        </div>
      </ReelsScreen>
    );
  }

  const arrow =
    'hidden size-10 shrink-0 bg-white/90 text-[#0f172a] shadow-elevation-md hover:bg-white md:grid';

  return (
    <ReelsScreen label={label} onKeyDown={onKeyDown}>
      <ScreenButton
        label={t('close')}
        onClick={shut}
        className="absolute top-6 right-6 z-20 hidden size-10 bg-white/10 hover:bg-white/15 md:grid"
      >
        <ShellIcon name="x" size={20} />
      </ScreenButton>
      <div
        onClick={(event) => {
          if (isBackdropClick(event)) shut();
        }}
        className="flex h-full items-center justify-center gap-4 md:px-6 md:py-8 lg:gap-6"
      >
        <ScreenButton
          label={t('previous')}
          onClick={goPrevious}
          isDisabled={personIndex === 0 && index === 0}
          className={arrow}
        >
          <ShellIcon name="chev-left" size={18} />
        </ScreenButton>
        <section
          key={personId}
          aria-roledescription="story"
          aria-label={label}
          data-viewer-content=""
          style={{ ['--vt-offset' as string]: `${direction * 32}px` }}
          className={cn(
            'relative h-full w-full overflow-hidden bg-black motion-safe:animate-[vt-slide-in_180ms_var(--motion-ease-out)_backwards] md:aspect-[9/16] md:h-[min(100%,860px)] md:w-auto md:max-w-[calc(100vw-160px)] md:rounded-2xl',
          )}
        >
          {!story ? (
            <ReelsLoading />
          ) : (
            <>
              <div
                onPointerDown={onPointerDown}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerCancel}
                onPointerLeave={onPointerCancel}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
                onContextMenu={(event) => event.preventDefault()}
                data-testid="story-stage"
                className="absolute inset-0 touch-pan-y select-none"
              >
                <StoryMedia
                  story={story}
                  isPlaying={isPlaying}
                  isLooping={isReplying}
                  isMuted={isMuted}
                  onProgress={(value) => setVideoProgress({ id: story.id, value })}
                  onEnded={goNext}
                />
                {story.text ? (
                  <p
                    className={cn(
                      'absolute inset-x-6 mx-auto w-fit max-w-full rounded-xl bg-black/55 px-3 py-2 text-center text-body-md font-medium break-words text-white',
                      isMine ? 'bottom-28' : 'bottom-44',
                    )}
                  >
                    {story.text}
                  </p>
                ) : null}
              </div>
              <StoryHeader
                person={person}
                isMine={isMine}
                story={story}
                count={stories.length}
                index={index}
                progress={progress}
                isPaused={isPaused || isHeld}
                isVideo={isVideo}
                isMuted={isMuted}
                onTogglePause={() => setIsPaused((value) => !value)}
                onToggleSound={() => setMuted(!isMuted)}
                onClose={shut}
              />
              <StoryFooter
                person={person}
                isMine={isMine}
                story={story}
                onViewers={() => setDialog('viewers')}
                onDelete={() => setDialog('delete')}
                onReport={() => setDialog('report')}
                onReplyActive={setIsReplying}
              />
            </>
          )}
        </section>
        <ScreenButton label={t('next')} onClick={goNext} className={arrow}>
          <ShellIcon name="chev-right" size={18} />
        </ScreenButton>
      </div>
      <p aria-live="polite" className="sr-only">
        {story ? t('progress', { current: index + 1, total: stories.length }) : t('loading')}
      </p>
      <StoryViewersDialog
        storyId={dialog === 'viewers' && story ? story.id : null}
        onClose={() => setDialog(null)}
      />
      <DeleteStoryDialog
        isOpen={dialog === 'delete'}
        isDeleting={deleteStory.isPending}
        onCancel={() => setDialog(null)}
        onConfirm={onDelete}
      />
      <StoryReportDialog
        storyId={dialog === 'report' && story ? story.id : null}
        ownerName={person?.name ?? ''}
        onClose={() => setDialog(null)}
      />
    </ReelsScreen>
  );
}
