'use client';

import { useTranslations } from 'next-intl';
import { useRef } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon, type ShellIconName } from '@/components/ui/icon';

import { IconButton } from './composer-frame';
import type { ReelDraft } from './reel-draft';
import { ReelPreview, type CoverStill } from './reel-media';
import { TrimSlider } from './trim-slider';

type ReelEditStepProps = {
  draft: ReelDraft;
  titleId: string;
  cover: CoverStill | undefined;
  frames: readonly string[] | null;
  onBack: () => void;
  onNext: () => void;
  onTrim: (start: number, end: number) => void;
  onCover: () => void;
  onToggleSound: () => void;
};

function SideButton({
  icon,
  label,
  onClick,
  isPressed,
}: {
  icon: ShellIconName;
  label: string;
  onClick: () => void;
  isPressed?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isPressed}
      className="flex cursor-pointer flex-col items-center gap-1 rounded-md text-caption font-medium text-white focus-visible:shadow-focus focus-visible:outline-none"
    >
      <span className="grid size-11 place-items-center rounded-full bg-black/45 transition-transform duration-150 ease-out active:scale-95">
        <ShellIcon name={icon} size={20} />
      </span>
      {label}
    </button>
  );
}

/**
 * New reel, edit (phones; design 20B · Feed, section 4): the video full screen with Trim,
 * Cover and Sound down the right, and the trim strip with Next at the bottom. Tablet and
 * desktop trim in the details popup instead.
 */
export function ReelEditStep({
  draft,
  titleId,
  cover,
  frames,
  onBack,
  onNext,
  onTrim,
  onCover,
  onToggleSound,
}: ReelEditStepProps) {
  const t = useTranslations('Feed.ReelComposer');
  const startRef = useRef<HTMLSpanElement>(null);
  const video = draft.video;
  if (!video) return null;

  return (
    <div className="relative flex min-h-dvh flex-col bg-black text-white">
      <h2 id={titleId} className="sr-only">
        {t('title')}
      </h2>
      <div className="relative flex-1">
        <ReelPreview
          draft={draft}
          cover={cover}
          isBare
          className="absolute inset-0 aspect-auto size-full"
        />
        <IconButton
          icon="x"
          label={t('back')}
          onClick={onBack}
          className="absolute top-2 left-2 text-white hover:bg-white/10"
        />
        <div className="absolute top-16 right-3 flex flex-col gap-4">
          <SideButton icon="video" label={t('trim')} onClick={() => startRef.current?.focus()} />
          <SideButton icon="image" label={t('cover')} onClick={onCover} />
          <SideButton
            icon={draft.isMuted ? 'volume-off' : 'volume'}
            label={draft.isMuted ? t('soundOff') : t('sound')}
            onClick={onToggleSound}
            isPressed={!draft.isMuted}
          />
        </div>
      </div>
      <div className="flex flex-col gap-3 bg-black px-4 pt-4 pb-[max(16px,env(safe-area-inset-bottom))]">
        <TrimSlider
          duration={video.durationSeconds}
          start={draft.start}
          end={draft.end}
          onChange={onTrim}
          frames={frames}
          poster={video.poster}
          isOnDark
          startRef={startRef}
        />
        <Button size="md" onClick={onNext} className="self-end">
          {t('next')}
        </Button>
      </div>
    </div>
  );
}
