'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState, type DragEvent, type RefObject } from 'react';

import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { ChoiceMenu } from './choice-menu';
import {
  MAX_MEDIA,
  mediaMessage,
  PHOTO_ACCEPT,
  VIDEO_ACCEPT,
  MEDIA_ACCEPT,
} from './composer-model';
import { filesFromDrop, isFileDrag } from './file-picker';
import { MediaMessageLine } from './media-message';
import { AddTile, MediaTile } from './media-tiles';
import type { PostDraftControls } from './use-post-draft';

type MediaSectionProps = {
  controls: PostDraftControls;
  openPicker: (accept: string) => void;
  onDescribe: (id: string) => void;
  onCrop: () => void;
  /** Opens the "Add to your post" menu from elsewhere (the phone toolbar). */
  addMenuOpen: boolean;
  setAddMenuOpen: (open: boolean) => void;
  phoneAddRef: RefObject<HTMLButtonElement | null>;
};

/**
 * Photos and videos (design 20B · Feed, New post): the drop area while empty, then the tiles
 * with "+ Add" until there are 10, and the line that explains problems. Files can be dropped
 * anywhere on the area on tablet and desktop.
 */
export function MediaSection({
  controls,
  openPicker,
  onDescribe,
  onCrop,
  addMenuOpen,
  setAddMenuOpen,
  phoneAddRef,
}: MediaSectionProps) {
  const t = useTranslations('Feed.Composer');
  const { draft, dispatch, addFiles, remove, isSizeLocked } = controls;
  const addRef = useRef<HTMLButtonElement>(null);
  const dragged = useRef<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const count = draft.media.length;
  const message = mediaMessage(draft.media, draft.caption, draft.notice);

  const onDrop = (event: DragEvent) => {
    setIsDragOver(false);
    if (!isFileDrag(event)) return;
    event.preventDefault();
    addFiles(filesFromDrop(event));
  };

  const move = (id: string, to: number) => {
    dispatch({ type: 'move', id, to });
    setAnnouncement(t('media.moved', { position: to + 1, total: count }));
  };

  const pick = (id: string) => {
    setAddMenuOpen(false);
    openPicker(id === 'photo' ? PHOTO_ACCEPT : VIDEO_ACCEPT);
  };

  return (
    <section
      aria-label={t('photosAndVideos')}
      className="flex flex-col gap-2"
      onDragOver={(event) => {
        if (!isFileDrag(event)) return;
        event.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragOver(false);
      }}
      onDrop={onDrop}
    >
      <div className="flex items-baseline justify-between max-md:hidden">
        <h3 className="text-body-md font-medium text-fg">{t('photosAndVideos')}</h3>
        <span className="flex items-center gap-3 text-caption text-fg-secondary">
          {count > 0 && !isSizeLocked ? (
            <button
              type="button"
              onClick={onCrop}
              className="cursor-pointer rounded-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
            >
              {t('editSize')}
            </button>
          ) : null}
          {count === 0 ? t('required') : t('countOf', { count })}
        </span>
      </div>

      {count === 0 ? (
        <button
          type="button"
          onClick={() => openPicker(MEDIA_ACCEPT)}
          className={cn(
            'flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none max-md:hidden',
            message?.type === 'captionOnly'
              ? 'border-danger bg-danger-bg'
              : 'border-line-strong bg-subtle hover:bg-brand-soft',
            isDragOver && 'border-solid border-line-brand bg-brand-soft',
          )}
        >
          <ShellIcon name="image" size={22} className="text-icon-brand" />
          <span className="text-body-md text-fg">
            {isDragOver ? (
              t('dropHere')
            ) : (
              <>
                {t('dropTitle')} <span className="font-medium text-link">{t('chooseFiles')}</span>
              </>
            )}
          </span>
          <span className="text-caption text-fg-secondary">{t('dropRules')}</span>
        </button>
      ) : (
        <ul
          className={cn(
            'flex flex-wrap gap-2 rounded-lg transition-colors duration-150 ease-out md:max-w-[446px] md:gap-2.5',
            isDragOver &&
              'bg-brand-soft outline-2 outline-offset-4 outline-line-brand outline-dashed',
          )}
        >
          {draft.media.map((item, index) => (
            <MediaTile
              key={item.id}
              item={item}
              index={index}
              total={count}
              onOpen={() =>
                item.status === 'failed'
                  ? dispatch({ type: 'retry', id: item.id })
                  : onDescribe(item.id)
              }
              onRemove={() => remove(item)}
              onRatio={(ratio) => dispatch({ type: 'ratio', id: item.id, ratio })}
              onMove={(to) => move(item.id, to)}
              onDragStartTile={() => {
                dragged.current = item.id;
              }}
              onDropTile={() => {
                if (dragged.current) move(dragged.current, index);
                dragged.current = null;
              }}
            />
          ))}
          {count < MAX_MEDIA ? (
            <AddTile
              buttonRef={addRef}
              onClick={() => setAddMenuOpen(!addMenuOpen)}
              label={t('addMedia')}
              word={t('add')}
              isExpanded={addMenuOpen}
            />
          ) : null}
        </ul>
      )}

      <div className="relative empty:hidden">
        <ChoiceMenu
          open={addMenuOpen}
          title={t('addMenu.title')}
          showTitleOnDesktop
          cancelLabel={t('cancel')}
          items={[
            {
              id: 'photo',
              icon: 'image',
              iconClassName: 'bg-brand-soft text-icon-brand',
              title: t('addMenu.photo'),
              body: t('addMenu.photoBody'),
            },
            {
              id: 'video',
              icon: 'video',
              iconClassName: 'bg-danger-bg text-icon-danger',
              title: t('addMenu.video'),
              body: t('addMenu.videoBody'),
            },
          ]}
          onSelect={pick}
          onClose={() => setAddMenuOpen(false)}
          anchorRef={count > 0 && count < MAX_MEDIA ? addRef : phoneAddRef}
          className="top-0 right-0"
        />
      </div>

      <MediaMessageLine message={message} onRetry={(id) => dispatch({ type: 'retry', id })} />
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}
