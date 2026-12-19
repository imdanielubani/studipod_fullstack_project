'use client';

import { useTranslations } from 'next-intl';
import { useId } from 'react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ShellIcon } from '@/components/ui/icon';
import { cn } from '@/lib/utilities/cn';

import { useAudienceCopy } from './audience-copy';
import { AudiencePicker } from './audience-picker';
import { IconButton, PHONE_BAR } from './composer-frame';
import { CAPTION_MAX, formatDuration, type AudienceChoice } from './composer-model';
import type { ReelDraft } from './reel-draft';
import { FinishingBar } from './finishing-bar';
import { CoverPicker, ReelPreview, type CoverStill } from './reel-media';
import { TrimSlider } from './trim-slider';

type ReelDetailsStepProps = {
  draft: ReelDraft;
  titleId: string;
  stills: readonly CoverStill[];
  frames: readonly string[] | null;
  isSharing: boolean;
  /** 0 to 100 while the video is made smaller on this device (with the API); null otherwise. */
  prepareProgress?: number | null;
  /** 0 to 100 while the video uploads (with the API); null otherwise. */
  uploadProgress?: number | null;
  /** The video is sent; the server is checking it and the reel is being shared. */
  isUploadFinishing?: boolean;
  onBack: () => void;
  onRequestClose: () => void;
  /** Cancel: stops an upload in progress, otherwise the same as closing. */
  onCancel?: () => void;
  onShare: () => void;
  onCaption: (caption: string) => void;
  onCover: (index: number) => void;
  onOpenCoverSheet: () => void;
  onAudience: (audience: AudienceChoice) => void;
  onComments: (areCommentsOff: boolean) => void;
  onTrim: (start: number, end: number) => void;
};

const ROW =
  'flex w-full cursor-pointer items-center gap-3 border-b border-line py-3 text-left focus-visible:shadow-focus focus-visible:outline-none';

/**
 * New reel, details (design 20B · Feed, section 4). Tablet and desktop: the reel with its
 * trim strip on the left; caption, cover frames and who can see it on the right; then
 * Cancel and Share reel. Phones: the cover beside the caption, then Cover, Who can see it
 * and Comments rows, with Share in the top bar.
 */
export function ReelDetailsStep(props: ReelDetailsStepProps) {
  const { draft, titleId, stills, frames, isSharing, uploadProgress = null } = props;
  const prepareProgress = props.prepareProgress ?? null;
  const t = useTranslations('Feed.ReelComposer');
  const captionId = useId();
  const footerId = useId();
  const copy = useAudienceCopy(draft.audience);
  const cover = stills[draft.coverIndex];
  const video = draft.video;
  if (!video) return null;

  return (
    <div className="flex flex-col max-md:min-h-dvh">
      <header className={cn('flex items-center gap-1 px-6 pt-6 pb-4', PHONE_BAR)}>
        <IconButton
          icon="chev-left"
          label={t('back')}
          onClick={props.onBack}
          className="md:hidden"
        />
        <h2
          id={titleId}
          className="flex-1 text-body-md font-medium text-fg md:text-h4 md:font-semibold"
        >
          {t('title')}
        </h2>
        <Button
          size="sm"
          onClick={props.onShare}
          isLoading={isSharing}
          aria-describedby={footerId}
          className="h-[38px] rounded-[10px] px-[18px] md:hidden"
        >
          {t('share')}
        </Button>
        <IconButton
          icon="x"
          label={t('close')}
          onClick={props.onRequestClose}
          className="-mr-2 max-md:hidden"
        />
      </header>

      {prepareProgress !== null ? (
        <UploadProgress
          key="preparing"
          percent={prepareProgress}
          text={t('preparing', { percent: prepareProgress })}
          label={t('preparingLabel')}
          onCancel={props.onCancel}
        />
      ) : null}
      {prepareProgress === null && uploadProgress !== null && props.isUploadFinishing ? (
        <FinishingProgress />
      ) : null}
      {prepareProgress === null && uploadProgress !== null && !props.isUploadFinishing ? (
        <UploadProgress
          key="uploading"
          percent={uploadProgress}
          text={t('uploading', { percent: uploadProgress })}
          label={t('uploadingLabel')}
          onCancel={props.onCancel}
        />
      ) : null}
      <div className="grid gap-6 px-6 max-md:grid-cols-[108px_1fr] max-md:gap-3 max-md:px-4 max-md:pt-2 md:grid-cols-[300px_1fr]">
        <div className="flex flex-col gap-3">
          <ReelPreview draft={draft} cover={cover} className="max-md:pointer-events-none" />
          <div className="max-md:hidden">
            <TrimSlider
              duration={video.durationSeconds}
              start={draft.start}
              end={draft.end}
              onChange={props.onTrim}
              frames={frames}
              poster={video.poster}
            />
          </div>
        </div>

        <div className="flex flex-col gap-5 max-md:gap-0">
          <div className="flex flex-col gap-1.5 md:gap-2">
            <label
              htmlFor={captionId}
              className="text-body-md font-medium text-fg max-md:text-body-sm"
            >
              {t('caption')}
            </label>
            <textarea
              id={captionId}
              data-autofocus
              value={draft.caption}
              maxLength={CAPTION_MAX}
              onChange={(event) => props.onCaption(event.target.value)}
              placeholder={t('captionPlaceholder')}
              className="min-h-[72px] w-full resize-none rounded-lg border border-line-strong bg-surface px-3 py-2.5 text-body-md text-fg outline-none placeholder:text-fg-tertiary focus:border-line-brand focus:shadow-focus max-md:min-h-20"
            />
          </div>
          <div className="flex flex-col gap-2 max-md:hidden">
            <span className="text-body-md font-medium text-fg">{t('cover')}</span>
            <CoverPicker stills={stills} selected={draft.coverIndex} onSelect={props.onCover} />
          </div>
          <div className="flex flex-col items-start gap-2 max-md:hidden">
            <span className="text-body-md font-medium text-fg">{t('whoCanSee')}</span>
            <AudiencePicker choice={draft.audience} onChange={props.onAudience} />
          </div>
          <div className="max-md:hidden">
            <Checkbox
              label={t('comments')}
              labelClassName="text-body-md text-fg"
              checked={!draft.areCommentsOff}
              onChange={(event) => props.onComments(!event.target.checked)}
            />
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-[18px] px-4 pt-[18px] md:hidden">
        <button type="button" onClick={props.onOpenCoverSheet} className={ROW}>
          <ShellIcon name="image" size={20} className="text-icon-strong" />
          <span className="flex-1 text-body-md font-medium text-fg">{t('cover')}</span>
          <span className="text-body-sm text-fg-secondary">
            {t('coverFrame', { time: formatDuration(cover?.time ?? 0) })}
          </span>
          <ShellIcon name="chev-right" size={16} className="text-icon" />
        </button>
        <AudiencePicker
          choice={draft.audience}
          onChange={props.onAudience}
          appearance="row"
          rowLabel={t('whoCanSee')}
        />
        <button
          type="button"
          role="switch"
          aria-checked={!draft.areCommentsOff}
          onClick={() => props.onComments(!draft.areCommentsOff)}
          className={ROW}
        >
          <ShellIcon name="comment" size={20} className="text-icon-strong" />
          <span className="flex-1 text-body-md font-medium text-fg">{t('comments')}</span>
          <span className="text-body-sm text-fg-secondary">
            {draft.areCommentsOff ? t('commentsOff') : t('commentsOn')}
          </span>
          <ShellIcon name="chev-right" size={16} className="text-icon" />
        </button>
      </div>

      <footer className="mt-5 flex items-center gap-3 border-t border-line px-6 pt-4 pb-6 max-md:hidden">
        <p id={footerId} className="flex-1 text-body-sm text-fg-secondary">
          {copy.shared}
        </p>
        <Button variant="secondary" size="md" onClick={props.onCancel ?? props.onRequestClose}>
          {t('cancel')}
        </Button>
        <Button size="md" onClick={props.onShare} isLoading={isSharing} loadingLabel={t('sharing')}>
          {t('shareReel')}
        </Button>
      </footer>
    </div>
  );
}

/** After 100%: the server checks the video and shares the reel; no percentage to show. */
function FinishingProgress() {
  const t = useTranslations('Feed.ReelComposer');
  return (
    <div className="flex animate-enter flex-col gap-1.5 px-6 pb-4 max-md:px-4 max-md:pt-2">
      <p aria-live="polite" className="text-body-sm text-fg-secondary">
        {t('finishing')}
      </p>
      <FinishingBar
        label={t('finishingLabel')}
        trackClassName="bg-subtle"
        fillClassName="bg-action-primary"
      />
    </div>
  );
}

/**
 * The video on its way: "Preparing your video 30%" while it is made smaller on this device,
 * then "Uploading your reel 45%", each with a bar that fills. Each phase slides in. Phones
 * (no Cancel in a footer) get Cancel upload beside it.
 */
function UploadProgress({
  percent,
  text,
  label,
  onCancel,
}: {
  percent: number;
  text: string;
  label: string;
  onCancel?: () => void;
}) {
  const t = useTranslations('Feed.ReelComposer');
  return (
    <div className="flex animate-enter flex-col gap-1.5 px-6 pb-4 max-md:px-4 max-md:pt-2">
      <div className="flex items-center gap-3">
        <p aria-live="polite" className="flex-1 text-body-sm text-fg-secondary tabular-nums">
          {text}
        </p>
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="-my-2 inline-flex h-11 cursor-pointer items-center rounded-sm px-1 text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:hidden"
          >
            {t('cancelUpload')}
          </button>
        ) : null}
      </div>
      <span
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="block h-1 w-full overflow-hidden rounded-full bg-subtle"
      >
        <span
          className="block h-full origin-left rounded-full bg-action-primary transition-transform duration-150 ease-out motion-reduce:transition-none"
          style={{ transform: `scaleX(${percent / 100})` }}
        />
      </span>
    </div>
  );
}
