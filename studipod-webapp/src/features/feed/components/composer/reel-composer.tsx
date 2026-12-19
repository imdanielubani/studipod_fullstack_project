'use client';

import { Deferred } from '@/components/ui/deferred';
import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';
import { isApiError } from '@/lib/api/api-error';

import { isFeedLive } from '../../api';
import { useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { useAudienceCopy } from './audience-copy';
import { ComposerDialog } from './composer-frame';
import { localId, VIDEO_ACCEPT } from './composer-model';
import { SAMPLE_REEL_CAPTION, type ComposerState } from './composer-states';
import { useFilePicker } from './file-picker';
import { useMyExams, useRefreshAfterShare } from './composer-exams';
import { dataUrlToBlob, isAbort, uploadFile } from './live-upload';
import { shareReel } from './live-share';
import {
  buildReelPost,
  clampTrim,
  EMPTY_REEL_DRAFT,
  isReelLengthAllowed,
  RECENT_VIDEOS,
  reelFileProblem,
  STRIP_COUNT,
  withVideo,
  type ReelDraft,
} from './reel-draft';
import { ReelChooseStep } from './reel-choose-step';
import { ReelDetailsStep } from './reel-details-step';
import { ReelEditStep } from './reel-edit-step';
import { CoverPicker, coverStills } from './reel-media';
import { DiscardDialog } from './small-dialogs';
import { readVideo, useVideoFrames } from './video-frames';

/** The sample's pretend network time for sharing. */
const SHARE_DELAY_MS = 700;
/** Used when a browser can't read a chosen video's length. */
const UNKNOWN_LENGTH_SECONDS = 30;

type Step = 'choose' | 'edit' | 'details';

function sampleVideo(sample: (typeof RECENT_VIDEOS)[number]) {
  return {
    src: null,
    poster: sample.poster,
    durationSeconds: sample.seconds,
    name: sample.id,
    isObjectUrl: false,
  };
}

function initialReel(preview: ComposerState | undefined): { draft: ReelDraft; step: Step } {
  if (preview !== 'reelEdit' && preview !== 'reelDetails')
    return { draft: EMPTY_REEL_DRAFT, step: 'choose' };
  const draft = withVideo(
    EMPTY_REEL_DRAFT,
    sampleVideo(RECENT_VIDEOS[0] as (typeof RECENT_VIDEOS)[number]),
  );
  return {
    draft: {
      ...draft,
      end: 42,
      coverIndex: 1,
      caption: preview === 'reelDetails' ? SAMPLE_REEL_CAPTION : '',
    },
    step: preview === 'reelEdit' ? 'edit' : 'details',
  };
}

type ReelComposerProps = {
  open: boolean;
  preview?: ComposerState;
  onClose: () => void;
  onClosed: () => void;
};

/**
 * New reel: choose a video, trim it and pick a cover (phones edit on their own page), add a
 * caption and who can see it, then share. With the API, Share uploads the video with the
 * chosen cover (showing its progress) and shares the trimmed part; on the sample nothing is
 * sent and the reel joins your posts for this visit. "Reel shared" says where people will
 * see it.
 */
export function ReelComposer({ open, preview, onClose, onClosed }: ReelComposerProps) {
  const t = useTranslations('Feed.ReelComposer');
  const titleId = useId();
  const isTabletUp = useMediaQuery(TABLET_UP);
  const [setup] = useState(() => initialReel(preview));
  const [draft, setDraft] = useState(setup.draft);
  const [step, setStep] = useState<Step>(setup.step);
  const [isCoverOpen, setIsCoverOpen] = useState(false);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  /** 0 to 100 while the video is made smaller on this device, before it uploads. */
  const [prepareProgress, setPrepareProgress] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  /** The video is sent; the server is checking it and the reel is being shared. */
  const [isUploadFinishing, setIsUploadFinishing] = useState(false);
  const isLive = isFeedLive();
  const myExams = useMyExams();
  const refreshFeed = useRefreshAfterShare();
  const upload = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const shared = useRef<string | null>(null);
  const timer = useRef<number | null>(null);
  const copy = useAudienceCopy(draft.audience);
  const video = draft.video;
  const frames = useVideoFrames(video?.src ?? null, 0, video?.durationSeconds ?? 0, STRIP_COUNT);
  const stills = coverStills(draft, frames);
  const shownStep: Step = step === 'edit' && isTabletUp ? 'details' : step;

  useEffect(() => {
    const created = urls.current;
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
      upload.current?.abort();
      created.forEach((url) => {
        if (url !== shared.current) URL.revokeObjectURL(url);
      });
    };
  }, []);

  const chooseFiles = (files: readonly File[]) => {
    const file = files[0];
    if (!file) return;
    const problem = reelFileProblem(file);
    if (problem) {
      setDraft((current) => ({ ...current, problem }));
      return;
    }
    const src = URL.createObjectURL(file);
    urls.current.add(src);
    void readVideo(src, [0]).then((info) => {
      setDraft((current) =>
        withVideo(current, {
          src,
          // The sample stands in with a sample still; with the API there is no stand-in.
          poster: info?.frames[0] ?? (isLive ? '' : (RECENT_VIDEOS[0]?.poster ?? '')),
          durationSeconds:
            info && info.durationSeconds > 0 ? info.durationSeconds : UNKNOWN_LENGTH_SECONDS,
          name: file.name,
          isObjectUrl: true,
          file,
        }),
      );
    });
  };
  const picker = useFilePicker(chooseFiles);

  const update = (change: Partial<ReelDraft>) => setDraft((current) => ({ ...current, ...change }));
  const trim = (start: number, end: number) =>
    setDraft((current) => ({
      ...current,
      ...clampTrim(
        current.video?.durationSeconds ?? 0,
        start,
        end,
        start !== current.start ? 'start' : 'end',
      ),
    }));

  const requestClose = () => {
    if (isSharing) return;
    if (draft.video || draft.caption.trim()) setIsDiscardOpen(true);
    else onClose();
  };

  const announce = (postId: string) =>
    notify.success({
      id: 'reel-shared',
      title: t('toastTitle'),
      description: copy.toast,
      dismissLabel: t('dismiss'),
      action: {
        label: t('view'),
        onClick: () => useFeedUi.getState().open({ kind: 'viewer', postId }),
      },
    });

  const failed = (message: string) =>
    notify.error({
      id: 'reel-share-failed',
      title: message,
      phoneText: message,
      dismissLabel: t('dismiss'),
    });

  /**
   * With the API: uploads the video and its cover, then shares the trimmed part. Cancel stops
   * the upload (see `cancelUpload`); once the file is sent, the share goes ahead.
   */
  const shareLive = async (file: File, src: string) => {
    const controller = new AbortController();
    upload.current = controller;
    setUploadProgress(0);
    setPrepareProgress(null);
    setIsUploadFinishing(false);
    // The trim when Share was pressed: a converted video holds only this part.
    const range = { start: draft.start, end: draft.end };
    try {
      const cover = stills[draft.coverIndex]?.src ?? '';
      const poster = cover.startsWith('data:') ? (dataUrlToBlob(cover) ?? undefined) : undefined;
      const uploaded = await uploadFile({
        file,
        kind: 'video',
        src,
        ...(poster ? { poster } : {}),
        trim: range,
        signal: controller.signal,
        onPreparing: (percent) => {
          if (!controller.signal.aborted) setPrepareProgress(percent);
        },
        onProgress: (percent) => {
          if (controller.signal.aborted) return;
          setPrepareProgress(null);
          setIsUploadFinishing(false);
          setUploadProgress(percent);
        },
        onSent: () => {
          if (controller.signal.aborted) return;
          setPrepareProgress(null);
          setIsUploadFinishing(true);
        },
      });
      // Cancelled just as it finished: the reel is not shared.
      if (controller.signal.aborted) return;
      if (upload.current === controller) upload.current = null;
      setPrepareProgress(null);
      setUploadProgress(100);
      setIsUploadFinishing(true);
      // A converted reel is only the trimmed part: it plays from its start to its end.
      const sent = uploaded.isTrimmed
        ? { ...draft, start: 0, end: range.end - range.start }
        : { ...draft, ...range };
      const post = await shareReel(sent, uploaded.id, myExams);
      useFeedStore.getState().addPost(post);
      announce(post.id);
      refreshFeed();
      setIsSharing(false);
      setUploadProgress(null);
      setPrepareProgress(null);
      setIsUploadFinishing(false);
      onClose();
    } catch (error: unknown) {
      // Cancelled or closed: Cancel already put things back, and there is nothing to say.
      if (isAbort(error) || controller.signal.aborted) return;
      setIsSharing(false);
      setUploadProgress(null);
      setPrepareProgress(null);
      setIsUploadFinishing(false);
      failed(
        isApiError(error) && error.status >= 400 && error.status < 500
          ? error.message
          : t('couldntShare'),
      );
    } finally {
      if (upload.current === controller) upload.current = null;
    }
  };

  const share = () => {
    if (!video || isSharing) return;
    if (isLive) {
      if (!video.file || !video.src) return;
      if (!isReelLengthAllowed(draft)) {
        failed(t('tooShort'));
        return;
      }
      setIsSharing(true);
      void shareLive(video.file, video.src);
      return;
    }
    setIsSharing(true);
    timer.current = window.setTimeout(() => {
      const poster = stills[draft.coverIndex]?.src ?? video.poster;
      const post = buildReelPost(
        draft,
        localId('reel'),
        poster,
        draft.caption.trim() || t('defaultAlt'),
      );
      if (video.isObjectUrl) shared.current = video.src;
      useFeedStore.getState().addPost(post);
      announce(post.id);
      setIsSharing(false);
      onClose();
    }, SHARE_DELAY_MS);
  };

  /**
   * Cancel while the video uploads: stops the upload and clears the progress and the video,
   * so they can choose again. No message: they asked for it. False when nothing is uploading.
   */
  const cancelUpload = (): boolean => {
    const controller = upload.current;
    if (!controller) return false;
    upload.current = null;
    controller.abort();
    setIsSharing(false);
    setUploadProgress(null);
    setPrepareProgress(null);
    setIsUploadFinishing(false);
    const src = draft.video?.isObjectUrl ? draft.video.src : null;
    if (src) {
      URL.revokeObjectURL(src);
      urls.current.delete(src);
    }
    setDraft((current) => ({ ...current, video: null, start: 0, end: 0, coverIndex: 0 }));
    setStep('choose');
    return true;
  };

  const cancel = () => {
    if (!cancelUpload()) requestClose();
  };

  const next = () => setStep(isTabletUp ? 'details' : 'edit');

  return (
    <ComposerDialog
      open={open}
      labelledBy={titleId}
      width="wide"
      isDarkOnPhone={shownStep === 'edit'}
      onDismiss={requestClose}
      onClosed={onClosed}
    >
      {shownStep === 'choose' ? (
        <ReelChooseStep
          draft={draft}
          titleId={titleId}
          cover={stills[0]}
          onRequestClose={requestClose}
          onNext={next}
          onFiles={chooseFiles}
          onSample={(sample) => setDraft((current) => withVideo(current, sampleVideo(sample)))}
          samples={isLive ? [] : RECENT_VIDEOS}
          openPicker={() => picker.open(VIDEO_ACCEPT, false)}
        />
      ) : null}
      {shownStep === 'edit' ? (
        <ReelEditStep
          draft={draft}
          titleId={titleId}
          cover={stills[draft.coverIndex]}
          frames={frames}
          onBack={() => setStep('choose')}
          onNext={() => setStep('details')}
          onTrim={trim}
          onCover={() => setIsCoverOpen(true)}
          onToggleSound={() => update({ isMuted: !draft.isMuted })}
        />
      ) : null}
      {shownStep === 'details' ? (
        <ReelDetailsStep
          draft={draft}
          titleId={titleId}
          stills={stills}
          frames={frames}
          isSharing={isSharing}
          prepareProgress={prepareProgress}
          uploadProgress={uploadProgress}
          isUploadFinishing={isUploadFinishing}
          onBack={() => setStep(isTabletUp ? 'choose' : 'edit')}
          onRequestClose={requestClose}
          onCancel={cancel}
          onShare={share}
          onCaption={(caption) => update({ caption })}
          onCover={(coverIndex) => update({ coverIndex })}
          onOpenCoverSheet={() => setIsCoverOpen(true)}
          onAudience={(audience) => update({ audience })}
          onComments={(areCommentsOff) => update({ areCommentsOff })}
          onTrim={trim}
        />
      ) : null}
      {picker.input}
      <CoverSheet
        open={isCoverOpen}
        onClose={() => setIsCoverOpen(false)}
        picker={
          <CoverPicker
            stills={stills}
            selected={draft.coverIndex}
            onSelect={(coverIndex) => update({ coverIndex })}
          />
        }
      />
      {/* Closed popups mount a frame after the composer, so it opens at once. */}
      <Deferred>
        <DiscardDialog
          open={isDiscardOpen}
          title={t('discardTitle')}
          body={t('discardBody')}
          keepLabel={t('keep')}
          discardLabel={t('discard')}
          onKeep={() => setIsDiscardOpen(false)}
          onDiscard={() => {
            setIsDiscardOpen(false);
            onClose();
          }}
        />
      </Deferred>
    </ComposerDialog>
  );
}

function CoverSheet({
  open,
  onClose,
  picker,
}: {
  open: boolean;
  onClose: () => void;
  picker: ReactNode;
}) {
  const t = useTranslations('Feed.ReelComposer');
  const titleId = useId();
  return (
    <Dialog open={open} labelledBy={titleId} onDismiss={onClose} isSheetOnPhone>
      <h2 id={titleId} className="text-h4 font-semibold text-fg">
        {t('cover')}
      </h2>
      {picker}
      <Button fullWidth onClick={onClose}>
        {t('done')}
      </Button>
    </Dialog>
  );
}
