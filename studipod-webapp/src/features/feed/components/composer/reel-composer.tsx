'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { notify } from '@/components/ui/toast';
import { TABLET_UP, useMediaQuery } from '@/hooks/use-media-query';

import { useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { useAudienceCopy } from './audience-copy';
import { ComposerDialog } from './composer-frame';
import { localId, VIDEO_ACCEPT } from './composer-model';
import { SAMPLE_REEL_CAPTION, type ComposerState } from './composer-states';
import { useFilePicker } from './file-picker';
import {
  buildReelPost,
  clampTrim,
  EMPTY_REEL_DRAFT,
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
 * caption and who can see it, then share. Nothing is uploaded; the reel joins your posts for
 * this visit and "Reel shared" says where people will see it.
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
          poster: info?.frames[0] ?? RECENT_VIDEOS[0]?.poster ?? '',
          durationSeconds:
            info && info.durationSeconds > 0 ? info.durationSeconds : UNKNOWN_LENGTH_SECONDS,
          name: file.name,
          isObjectUrl: true,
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

  const share = () => {
    if (!video || isSharing) return;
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
      notify.success({
        id: 'reel-shared',
        title: t('toastTitle'),
        description: draft.audience.audience === 'partners' ? t('toastPartners') : copy.toast,
        dismissLabel: t('dismiss'),
        action: {
          label: t('view'),
          onClick: () => useFeedUi.getState().open({ kind: 'viewer', postId: post.id }),
        },
      });
      setIsSharing(false);
      onClose();
    }, SHARE_DELAY_MS);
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
          onBack={() => setStep(isTabletUp ? 'choose' : 'edit')}
          onRequestClose={requestClose}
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
