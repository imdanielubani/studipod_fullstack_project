'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { ASPECT_CLASS } from '../post/post-media';
import { BarTextButton, IconButton } from './composer-frame';
import { MAX_MEDIA, MEDIA_ACCEPT, resolveAspect, type AspectChoice } from './composer-model';
import { CropFrame } from './crop-frame';
import { DurationBadge, MediaThumb } from './media-tiles';
import type { PostDraftControls } from './use-post-draft';

const SIZES: ReadonlyArray<{
  value: AspectChoice;
  label: 'original' | 'square' | 'portrait' | 'landscape';
  short: 'original' | 'squareShort' | 'portraitShort' | 'landscapeShort';
  frame: string;
}> = [
  { value: 'original', label: 'original', short: 'original', frame: 'h-3 w-3.5' },
  { value: '1:1', label: 'square', short: 'squareShort', frame: 'size-3' },
  { value: '4:5', label: 'portrait', short: 'portraitShort', frame: 'h-3.5 w-2.5' },
  { value: '16:9', label: 'landscape', short: 'landscapeShort', frame: 'h-2.5 w-4' },
];

type CropStepProps = {
  controls: PostDraftControls;
  titleId: string;
  onDone: () => void;
  openPicker: (accept: string) => void;
};

/**
 * Crop and size (design 20B · Feed, section 4): one size for the whole post (Original, 1:1
 * Square, 4:5 Portrait or 16:9 Landscape), the chosen photo in that frame on a dark stage
 * with thirds, and the post's photos underneath to pick which one to place. Drag or arrow
 * keys move a photo, the wheel or plus and minus zoom.
 */
export function CropStep({ controls, titleId, onDone, openPicker }: CropStepProps) {
  const t = useTranslations('Feed.Composer.crop');
  const tc = useTranslations('Feed.Composer');
  const { draft, dispatch } = controls;
  const [selectedId, setSelectedId] = useState(draft.media[0]?.id ?? null);
  const selectedIndex = Math.max(
    0,
    draft.media.findIndex((item) => item.id === selectedId),
  );
  const selected = draft.media[selectedIndex];
  const aspect = resolveAspect(draft.aspect, draft.media);

  return (
    <div className="flex flex-col max-md:min-h-dvh max-md:bg-[#0b1220] max-md:text-white">
      <header className="flex items-center gap-1 px-4 pt-4 pb-3 max-md:h-14 max-md:px-2 max-md:py-0 md:px-6 md:pt-6 md:pb-4">
        <IconButton icon="chev-left" label={t('back')} onClick={onDone} className="max-md:hidden" />
        <IconButton
          icon="x"
          label={t('back')}
          onClick={onDone}
          className="text-white hover:bg-white/10 md:hidden"
        />
        <h2 id={titleId} className="flex-1 text-body-md font-medium md:text-h4 md:font-semibold">
          {t('title')}
        </h2>
        <Button size="sm" onClick={onDone} className="h-[38px] max-md:hidden">
          {t('next')}
        </Button>
        <BarTextButton onClick={onDone} className="text-white hover:bg-white/10 md:hidden">
          {t('next')}
        </BarTextButton>
      </header>

      <div className="flex flex-1 flex-col gap-4 max-md:gap-5 max-md:pt-10 md:px-6 md:pb-6">
        <div className="grid h-[min(62vh,520px)] place-items-center overflow-hidden bg-[#0b1220] max-md:h-auto max-md:min-h-[390px] md:rounded-lg">
          {selected ? (
            <div
              className={cn(
                'relative w-full',
                aspect === '16:9' ? 'md:w-full' : 'md:h-full md:w-auto',
                ASPECT_CLASS[aspect],
              )}
            >
              <CropFrame
                item={selected}
                index={selectedIndex}
                onChange={(crop) => dispatch({ type: 'crop', id: selected.id, crop })}
              />
            </div>
          ) : null}
        </div>

        <div role="group" aria-label={t('sizes')} className="flex flex-wrap gap-2 max-md:px-4">
          {SIZES.map((size) => {
            const isOn = draft.aspect === size.value;
            return (
              <button
                key={size.value}
                type="button"
                aria-pressed={isOn}
                aria-label={t(size.label)}
                onClick={() => dispatch({ type: 'aspect', aspect: size.value })}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-body-sm font-medium transition-colors duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none md:h-[34px]',
                  isOn
                    ? 'border-line-brand bg-brand-soft text-link max-md:border-white max-md:bg-white max-md:text-fg'
                    : 'border-line-strong bg-surface text-fg hover:bg-subtle max-md:border-white/20 max-md:bg-white/10 max-md:text-white',
                )}
              >
                <span
                  aria-hidden
                  className={cn('rounded-[2px] border-[1.5px] border-current', size.frame)}
                />
                <span className="max-md:hidden">{t(size.label)}</span>
                <span className="md:hidden">{t(size.short)}</span>
              </button>
            );
          })}
        </div>

        <ul className="flex flex-wrap gap-2 max-md:px-4">
          {draft.media.map((item, index) => (
            <li key={item.id} className="relative size-14">
              <button
                type="button"
                aria-pressed={item.id === selected?.id}
                aria-label={t('select', { kind: item.kind, index: index + 1 })}
                onClick={() => setSelectedId(item.id)}
                className={cn(
                  'block size-full cursor-pointer overflow-hidden rounded-md ring-offset-2 transition-shadow duration-150 ease-out focus-visible:shadow-focus focus-visible:outline-none max-md:ring-offset-[#0b1220]',
                  item.id === selected?.id && 'ring-2 ring-focus',
                )}
              >
                <MediaThumb
                  item={item}
                  onRatio={
                    item.ratio
                      ? undefined
                      : (ratio) => dispatch({ type: 'ratio', id: item.id, ratio })
                  }
                />
                {item.kind === 'video' ? (
                  <DurationBadge
                    duration={item.duration}
                    className="bottom-0.5 left-0.5 px-1 text-[10px]"
                  />
                ) : null}
              </button>
            </li>
          ))}
          {draft.media.length < MAX_MEDIA ? (
            <li className="size-14">
              <button
                type="button"
                aria-label={tc('addMedia')}
                onClick={() => openPicker(MEDIA_ACCEPT)}
                className="grid size-full cursor-pointer place-items-center rounded-md border border-dashed border-line-strong text-icon-strong hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none max-md:border-white/50 max-md:text-white"
              >
                <ShellIcon name="plus" size={18} />
              </button>
            </li>
          ) : null}
        </ul>

        <p className="text-caption text-fg-secondary max-md:px-4 max-md:pb-6 max-md:text-white/80">
          <span className="max-md:hidden">{t('hint')}</span>
          <span className="md:hidden">{t('hintPhone')}</span>
        </p>
      </div>
    </div>
  );
}
