'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog, DialogActions } from '@/components/ui/dialog';
import { FieldMessage } from '@/components/ui/field-message';
import { ShellIcon } from '@/components/ui/icon';
import { notify } from '@/components/ui/toast';
import { cn } from '@/lib/utilities/cn';

import { STORY_RULES } from '../../api/stories';
import { useCreateStory } from '../../hooks/use-story-queries';
import { useStoryUi } from '../../lib/story-ui-store';
import { isAbort } from '../composer/live-upload';
import {
  isTooLong,
  sendStoryFile,
  storyKindOf,
  storyProblemOf,
  videoSeconds,
  type StoryFileKind,
  type StoryProblem,
} from './story-upload';

type Chosen = { file: File; kind: StoryFileKind; src: string; seconds: number | null };

type Sending =
  | { state: 'idle' }
  | { state: 'sending'; stage: 'preparing' | 'uploading' | 'saving'; percent: number }
  | { state: 'failed'; problem: StoryProblem };

/** The overlay: New story while it is the open story screen. */
export function StoryCreateOverlay() {
  const overlay = useStoryUi((state) => state.overlay);
  const close = useStoryUi((state) => state.close);
  return <StoryCreateDialog open={overlay?.kind === 'create'} onClose={close} />;
}

/**
 * New story: choose a photo or a video up to 60 seconds, see it as your partners will, add a
 * few words if you like, and share. The file uploads with its progress; if it fails, Retry
 * sends it again. A popup on tablet and desktop, a sheet on phones.
 */
export function StoryCreateDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Feed.Stories.create');
  const tToasts = useTranslations('Feed.Stories.toasts');
  const dismissLabel = useTranslations('Feed.Toasts')('dismiss');
  const titleId = useId();
  const bodyId = useId();
  const textId = useId();
  const problemId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  // On the sample a shared story keeps showing this device's copy of the file.
  const sharedSrcRef = useRef<string | null>(null);
  const [chosen, setChosen] = useState<Chosen | null>(null);
  const [text, setText] = useState('');
  const [choiceProblem, setChoiceProblem] = useState<StoryProblem | null>(null);
  const [sending, setSending] = useState<Sending>({ state: 'idle' });
  const create = useCreateStory();
  const isSending = sending.state === 'sending';

  // The preview's object URL goes once it is no longer shown.
  useEffect(() => {
    const src = chosen?.src;
    return () => {
      if (src?.startsWith('blob:') && src !== sharedSrcRef.current) URL.revokeObjectURL(src);
    };
  }, [chosen?.src]);

  const reset = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setChosen(null);
    setText('');
    setChoiceProblem(null);
    setSending({ state: 'idle' });
  };
  const dismiss = () => {
    reset();
    onClose();
  };

  const onChoose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const kind = storyKindOf(file);
    if (!kind) {
      setChoiceProblem('wrongType');
      return;
    }
    const src = URL.createObjectURL(file);
    const seconds = kind === 'video' ? await videoSeconds(src) : null;
    if (isTooLong(seconds)) {
      URL.revokeObjectURL(src);
      setChoiceProblem('videoTooLong');
      return;
    }
    setChoiceProblem(null);
    setSending({ state: 'idle' });
    setChosen({ file, kind, src, seconds });
  };

  const share = async () => {
    if (!chosen || isSending) return;
    const controller = new AbortController();
    abortRef.current = controller;
    setSending({ state: 'sending', stage: 'uploading', percent: 0 });
    try {
      const uploadId = await sendStoryFile({
        file: chosen.file,
        kind: chosen.kind,
        src: chosen.src,
        durationSeconds: chosen.seconds,
        signal: controller.signal,
        onProgress: (stage, percent) => setSending({ state: 'sending', stage, percent }),
      });
      setSending({ state: 'sending', stage: 'saving', percent: 100 });
      const note = text.trim();
      await create.mutateAsync({ uploadId, ...(note ? { text: note } : {}) });
      notify.success({
        id: 'story-shared',
        title: tToasts('shared'),
        description: tToasts('sharedBody'),
        phoneText: tToasts('shared'),
        dismissLabel,
      });
      sharedSrcRef.current = chosen.src;
      dismiss();
    } catch (error) {
      if (isAbort(error)) return;
      setSending({ state: 'failed', problem: storyProblemOf(error) });
    }
  };

  const problem = sending.state === 'failed' ? sending.problem : choiceProblem;
  const progressText =
    sending.state !== 'sending'
      ? null
      : sending.stage === 'saving'
        ? t('saving')
        : sending.stage === 'preparing'
          ? t('preparing', { percent: sending.percent })
          : t('uploading', { percent: sending.percent });

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isSending ? undefined : dismiss}
      isSheetOnPhone
      className="md:max-h-[calc(100dvh-48px)] md:w-[480px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id={titleId} className="text-h3 font-semibold text-fg">
            {t('title')}
          </h2>
          <p id={bodyId} className="text-body-sm text-fg-secondary">
            {t('body')}
          </p>
        </div>
        <button
          type="button"
          onClick={dismiss}
          disabled={isSending}
          aria-label={t('close')}
          className="-m-1 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-fg-tertiary transition-colors duration-150 ease-out hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:opacity-40"
        >
          <ShellIcon name="x" size={20} />
        </button>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,video/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        data-testid="story-file"
        onChange={(event) => void onChoose(event)}
      />

      {chosen ? (
        <figure
          aria-label={t('preview')}
          className="relative mx-auto aspect-[9/16] h-[min(52dvh,440px)] overflow-hidden rounded-xl bg-black motion-safe:animate-pop"
        >
          {chosen.kind === 'video' ? (
            <video
              src={chosen.src}
              muted
              playsInline
              autoPlay
              loop
              className="absolute inset-0 size-full object-contain"
            />
          ) : (
            // A file on this device, shown before it is sent.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={chosen.src} alt="" className="absolute inset-0 size-full object-contain" />
          )}
          {text.trim() ? (
            <figcaption className="absolute inset-x-4 bottom-6 mx-auto w-fit max-w-full rounded-xl bg-black/55 px-3 py-2 text-center text-body-sm font-medium break-words text-white">
              {text.trim()}
            </figcaption>
          ) : null}
          {isSending ? (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/30" aria-hidden>
              <div
                className="h-full origin-left bg-action-primary transition-transform duration-200 ease-out"
                style={{
                  transform: `scaleX(${(sending.state === 'sending' ? sending.percent : 0) / 100})`,
                }}
              />
            </div>
          ) : null}
        </figure>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex h-48 w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-line bg-subtle text-body-md font-medium text-fg transition-[background-color,transform] duration-150 ease-out hover:bg-line/40 focus-visible:shadow-focus focus-visible:outline-none active:scale-[0.99]"
        >
          <span className="grid size-12 place-items-center rounded-full bg-surface text-action-primary">
            <ShellIcon name="image" size={24} />
          </span>
          {t('choose')}
        </button>
      )}

      {chosen ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={textId} className="text-body-md font-medium text-fg">
            {t('textLabel')}
          </label>
          <input
            id={textId}
            type="text"
            value={text}
            maxLength={STORY_RULES.textMax}
            disabled={isSending}
            onChange={(event) => setText(event.target.value)}
            placeholder={t('textPlaceholder')}
            className="h-11 rounded-lg border border-line bg-surface px-3 text-body-md text-fg placeholder:text-fg-tertiary focus:border-focus focus:shadow-focus focus:outline-none disabled:opacity-60"
          />
          <p aria-hidden className="text-right text-caption text-fg-tertiary">
            {text.length}/{STORY_RULES.textMax}
          </p>
        </div>
      ) : null}

      {problem ? (
        <FieldMessage id={problemId}>
          {problem === 'failed' ? t('failed') : t(problem)}
        </FieldMessage>
      ) : null}
      <p
        role="status"
        aria-live="polite"
        className={cn('text-caption text-fg-secondary', !progressText && 'sr-only')}
      >
        {progressText}
      </p>

      <DialogActions>
        {chosen ? (
          <Button
            variant="secondary"
            size="md"
            className="max-md:h-12"
            disabled={isSending}
            onClick={() => inputRef.current?.click()}
          >
            {t('change')}
          </Button>
        ) : (
          <Button variant="secondary" size="md" className="max-md:h-12" onClick={dismiss}>
            {t('cancel')}
          </Button>
        )}
        {chosen ? (
          <Button
            size="md"
            className="max-md:h-12"
            isLoading={isSending}
            loadingLabel={t('share')}
            aria-describedby={problem ? problemId : undefined}
            onClick={() => void share()}
          >
            {sending.state === 'failed' && sending.problem === 'failed' ? t('retry') : t('share')}
          </Button>
        ) : null}
      </DialogActions>
    </Dialog>
  );
}
