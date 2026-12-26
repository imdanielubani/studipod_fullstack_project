'use client';

import { Deferred } from '@/components/ui/deferred';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { notify } from '@/components/ui/toast';
import { isApiError } from '@/lib/api/api-error';

import { useFeedStore } from '../../lib/feed-store';
import { useFeedUi } from '../../lib/feed-ui-store';
import { findPost } from '../../lib/feed-people';
import type { FeedPost } from '../../lib/types';
import { useAudienceCopy } from './audience-copy';
import { ComposeStep } from './compose-step';
import { ComposerDialog } from './composer-frame';
import { shareBlocker } from './composer-model';
import { draftFromPost, type PreviewUi } from './composer-states';
import { CropStep } from './crop-step';
import { useFilePicker } from './file-picker';
import { EMPTY_POST_DRAFT, isPostDirty, type PostDraft } from './post-draft';
import { useMyExams, useRefreshAfterShare } from './composer-exams';
import { saveEdit, sharePost } from './live-share';
import { DescribeDialog, DiscardDialog } from './small-dialogs';
import { usePostDraft } from './use-post-draft';

type PostComposerProps = {
  open: boolean;
  editPostId?: string;
  onClose: () => void;
  onClosed: () => void;
};

function useEditPost(editPostId: string | undefined): FeedPost | undefined {
  const mine = useFeedStore((state) => state.myPosts.find((post) => post.id === editPostId));
  return editPostId ? (mine ?? findPost(editPostId)) : undefined;
}

function initialSetup(editPost: FeedPost | undefined): { draft: PostDraft; ui: PreviewUi } {
  if (editPost) return { draft: draftFromPost(editPost), ui: {} };
  return { draft: EMPTY_POST_DRAFT, ui: {} };
}

/**
 * New post and Edit post: writing, adding photos and videos, crop and size, describing
 * photos, who can see it, and sharing. Files upload as they are added and Share sends the
 * post; "Post shared" shows with View.
 */
export function PostComposer({ open, editPostId, onClose, onClosed }: PostComposerProps) {
  const t = useTranslations('Feed.Composer');
  const titleId = useId();
  const editPost = useEditPost(editPostId);
  const [setup] = useState(() => initialSetup(editPost));
  const myExams = useMyExams();
  const refreshFeed = useRefreshAfterShare();
  const controls = usePostDraft(setup.draft, !!editPost);
  const { draft, dispatch, addFiles } = controls;
  const isEdit = !!editPost;
  const [step, setStep] = useState(setup.ui.step ?? 'compose');
  const [describeId, setDescribeId] = useState<string | null>(
    setup.ui.dialog === 'describe' ? (setup.draft.media[0]?.id ?? null) : null,
  );
  const [isDiscardOpen, setIsDiscardOpen] = useState(setup.ui.dialog === 'discard');
  const [isSharing, setIsSharing] = useState(false);
  const [hasShareFailed, setHasShareFailed] = useState(!!setup.ui.hasShareFailed);
  const copy = useAudienceCopy(draft.audience);

  const picker = useFilePicker((files) => {
    const wasEmpty = draft.media.length === 0;
    const added = addFiles(files);
    if (wasEmpty && added > 0 && !isEdit) setStep('crop');
  });

  const requestClose = () => {
    if (isSharing) return;
    if (isPostDirty(draft, setup.draft)) setIsDiscardOpen(true);
    else onClose();
  };

  const announceSaved = () =>
    notify.success({
      title: t('toast.savedTitle'),
      description: t('toast.savedBody'),
      dismissLabel: t('toast.dismiss'),
    });

  const announceShared = (postId: string) =>
    notify.success({
      id: 'post-shared',
      title: t('toast.sharedTitle'),
      description: copy.toast,
      dismissLabel: t('toast.dismiss'),
      action: {
        label: t('toast.view'),
        onClick: () => useFeedUi.getState().open({ kind: 'viewer', postId }),
      },
    });

  /** With the API: sends the post (or the changes), then shows it in the Feed. */
  const shareLive = async () => {
    try {
      if (editPost) {
        useFeedStore.getState().updatePost(await saveEdit(editPost, draft, myExams));
        announceSaved();
      } else {
        const post = await sharePost(draft, myExams);
        useFeedStore.getState().addPost(post);
        announceShared(post.id);
      }
      refreshFeed();
      setIsSharing(false);
      onClose();
    } catch (error: unknown) {
      setIsSharing(false);
      // The server said why (posting paused, an upload gone): say that; otherwise the
      // "couldn't share" message with Try again.
      if (isApiError(error) && error.status >= 400 && error.status < 500) {
        notify.error({
          id: 'post-share-failed',
          title: error.message,
          phoneText: error.message,
          dismissLabel: t('toast.dismiss'),
        });
      } else {
        setHasShareFailed(true);
      }
    }
  };

  const share = () => {
    if (shareBlocker(draft.media, draft.caption) || isSharing) return;
    setIsSharing(true);
    void shareLive();
  };

  const describeIndex = draft.media.findIndex((item) => item.id === describeId);
  const describing = describeIndex >= 0 ? (draft.media[describeIndex] ?? null) : null;

  return (
    <ComposerDialog
      open={open}
      labelledBy={titleId}
      width={step === 'crop' ? 'wide' : 'post'}
      isDarkOnPhone={step === 'crop'}
      onDismiss={requestClose}
      onClosed={onClosed}
    >
      {step === 'crop' ? (
        <CropStep
          controls={controls}
          titleId={titleId}
          onDone={() => setStep('compose')}
          openPicker={picker.open}
        />
      ) : (
        <ComposeStep
          controls={controls}
          isEdit={isEdit}
          titleId={titleId}
          isSharing={isSharing}
          hasShareFailed={hasShareFailed}
          initialUi={setup.ui}
          onRequestClose={requestClose}
          onShare={share}
          onCrop={() => setStep('crop')}
          onDescribe={setDescribeId}
          openPicker={picker.open}
        />
      )}
      {picker.input}
      {/* Closed popups mount a frame after the composer, so it opens at once. */}
      <Deferred>
        <DescribeDialog
          key={describeId ?? 'none'}
          item={describing}
          index={describeIndex + 1}
          onCancel={() => setDescribeId(null)}
          onSave={(alt) => {
            if (describing) dispatch({ type: 'alt', id: describing.id, alt });
            setDescribeId(null);
          }}
        />
        <DiscardDialog
          open={isDiscardOpen}
          title={isEdit ? t('discard.editTitle') : t('discard.title')}
          body={
            isEdit
              ? t('discard.editBody')
              : t('discard.body', {
                  media: draft.media.length,
                  hasText: String(draft.caption.trim().length > 0),
                })
          }
          keepLabel={t('discard.keep')}
          discardLabel={t('discard.discard')}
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
