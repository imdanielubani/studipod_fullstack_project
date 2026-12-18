'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { BarTextButton, IconButton, PHONE_BAR } from './composer-frame';
import { formatDuration, REEL_MAX_SECONDS } from './composer-model';
import { filesFromDrop, isFileDrag } from './file-picker';
import type { RECENT_VIDEOS } from './reel-draft';
import { type ReelDraft } from './reel-draft';
import { ReelPreview, type CoverStill } from './reel-media';

type ReelChooseStepProps = {
  draft: ReelDraft;
  titleId: string;
  cover: CoverStill | undefined;
  onRequestClose: () => void;
  onNext: () => void;
  onFiles: (files: readonly File[]) => void;
  onSample: (sample: (typeof RECENT_VIDEOS)[number]) => void;
  /** The sample's recent videos; none with the API. */
  samples: typeof RECENT_VIDEOS;
  openPicker: () => void;
};

const TIPS = [
  ['tips.fullTitle', 'tips.fullBody'],
  ['tips.partnersTitle', 'tips.partnersBody'],
  ['tips.audienceTitle', 'tips.audienceBody'],
] as const;

/**
 * New reel, choose a video (design 20B · Feed, section 4). Tablet and desktop: a tall drop
 * area beside what makes a good reel. Phones: Recent videos in three columns, with Choose a
 * file first; videos over 90 seconds are dimmed.
 */
export function ReelChooseStep({
  draft,
  titleId,
  cover,
  onRequestClose,
  onNext,
  onFiles,
  onSample,
  samples,
  openPicker,
}: ReelChooseStepProps) {
  const t = useTranslations('Feed.ReelComposer');
  const [isDragOver, setIsDragOver] = useState(false);
  const video = draft.video;
  const problem = draft.problem;
  const problemText = problem
    ? problem.type === 'wrongType'
      ? t('wrongType', { name: problem.name })
      : t('tooBig', { name: problem.name, size: problem.size })
    : null;

  return (
    <div className="flex flex-col max-md:min-h-dvh">
      <header className={cn('flex items-center gap-1 px-6 pt-6 pb-4', PHONE_BAR)}>
        <IconButton icon="x" label={t('close')} onClick={onRequestClose} className="md:hidden" />
        <h2
          id={titleId}
          className="flex-1 text-body-md font-medium text-fg md:text-h4 md:font-semibold"
        >
          {t('title')}
        </h2>
        <BarTextButton onClick={onNext} disabled={!video} className="md:hidden">
          {t('next')}
        </BarTextButton>
        <IconButton
          icon="x"
          label={t('close')}
          onClick={onRequestClose}
          className="-mr-2 max-md:hidden"
        />
      </header>

      {problemText ? (
        <p
          role="alert"
          className="mx-6 mb-3 flex items-start gap-2 text-body-sm text-danger-fg max-md:mx-4 max-md:mt-3"
        >
          <ShellIcon name="alert" size={16} className="mt-0.5 text-icon-danger" />
          {problemText}
        </p>
      ) : null}

      <div className="grid grid-cols-[300px_1fr] gap-6 px-6 max-md:hidden">
        <div
          onDragOver={(event) => {
            if (!isFileDrag(event)) return;
            event.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(event) => {
            setIsDragOver(false);
            if (!isFileDrag(event)) return;
            event.preventDefault();
            onFiles(filesFromDrop(event));
          }}
        >
          {video ? (
            <div className="flex flex-col gap-2">
              <ReelPreview draft={draft} cover={cover} />
              <button
                type="button"
                onClick={openPicker}
                className="cursor-pointer rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
              >
                {t('replace')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openPicker}
              className={cn(
                'flex aspect-[9/16] w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 text-center transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none',
                isDragOver
                  ? 'border-solid border-line-brand bg-brand-soft'
                  : 'border-line-strong bg-subtle hover:bg-brand-soft',
              )}
            >
              <ShellIcon name="video" size={24} className="text-icon-brand" />
              <span className="text-body-md text-fg">{t('dropTitle')}</span>
              <span className="text-body-sm font-medium text-link">{t('chooseFile')}</span>
              <span className="text-caption text-fg-secondary">{t('dropRules')}</span>
            </button>
          )}
        </div>
        <dl className="flex flex-col gap-4 pt-1">
          {TIPS.map(([title, body]) => (
            <div key={title} className="flex flex-col gap-0.5">
              <dt className="text-body-md font-medium text-fg">{t(title)}</dt>
              <dd className="text-body-sm text-fg-secondary">{t(body)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        {samples.length > 0 ? (
          <div className="flex flex-col gap-1 px-4 pt-3">
            <h3 className="text-body-sm font-medium text-fg">{t('recentTitle')}</h3>
            <p className="text-caption text-fg-secondary">{t('recentBody')}</p>
          </div>
        ) : null}
        <ul className="grid grid-cols-3 gap-0.5">
          <li>
            <button
              type="button"
              onClick={openPicker}
              className="flex aspect-[9/16] w-full cursor-pointer flex-col items-center justify-center gap-2 bg-subtle text-link focus-visible:shadow-focus focus-visible:outline-none"
            >
              <ShellIcon name="video" size={24} />
              <span className="text-body-sm font-medium">{t('chooseFileShort')}</span>
            </button>
          </li>
          {samples.map((sample) => {
            const isOver = sample.seconds > REEL_MAX_SECONDS;
            const isOn = video?.name === sample.id;
            const duration = formatDuration(sample.seconds);
            return (
              <li key={sample.id}>
                <button
                  type="button"
                  disabled={isOver}
                  aria-pressed={isOn}
                  aria-label={
                    isOver ? t('overLimitLabel', { duration }) : t('recentItem', { duration })
                  }
                  onClick={() => onSample(sample)}
                  className="relative block aspect-[9/16] w-full cursor-pointer overflow-hidden focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sample.poster}
                    alt=""
                    className={cn('size-full object-cover', isOver && 'opacity-50')}
                  />
                  <span className="absolute bottom-1.5 left-1.5 rounded-sm bg-black/60 px-1.5 text-caption font-medium text-white">
                    {duration}
                  </span>
                  {isOver ? (
                    <span className="absolute top-1.5 left-1.5 text-caption font-medium text-white">
                      {t('overLimit')}
                    </span>
                  ) : null}
                  {isOn ? (
                    <span className="absolute inset-0 animate-fade-in rounded-[2px] ring-4 ring-focus ring-inset">
                      <span className="absolute top-1.5 right-1.5 grid size-6 place-items-center rounded-full bg-action-primary text-white">
                        <ShellIcon name="check" size={14} />
                      </span>
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <footer className="flex items-center gap-3 px-6 pt-5 pb-6 max-md:hidden">
        <p className="flex-1 text-body-sm text-fg-secondary">
          {video ? t('ready', { duration: formatDuration(video.durationSeconds) }) : t('addVideo')}
        </p>
        <Button variant="secondary" size="md" onClick={onRequestClose}>
          {t('cancel')}
        </Button>
        <Button size="md" onClick={onNext} disabled={!video}>
          {t('next')}
        </Button>
      </footer>
    </div>
  );
}
