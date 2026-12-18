'use client';

import { Suspense, useState } from 'react';

import { useFeedOverlay, useFeedUi, type FeedOverlay } from '../../lib/feed-ui-store';
import {
  BLOCKED_STATES,
  isComposerState,
  REEL_STATES,
  type ComposerState,
} from './composer-states';
import { usePostingStatus } from './composer-exams';
import { ComposerPreviewOpener } from './composer-preview';
import { PostComposer } from './post-composer';
import { ReelComposer } from './reel-composer';
import { BlockedDialog } from './small-dialogs';

type ComposerOverlayState = Extract<FeedOverlay, { kind: 'composer' }>;
type Session = { key: number; overlay: ComposerOverlayState };

/**
 * New post, Edit post and New reel (design 20B · Feed, "6 · New post" and "4 · Creating
 * posts and reels"), opened with `useFeedUi` `{ kind: 'composer', mode, editPostId? }`.
 * Each opening starts a fresh draft; the last one stays mounted while it animates out.
 */
export function ComposerOverlay() {
  const overlay = useFeedOverlay('composer');
  const close = useFeedUi((state) => state.close);
  const [session, setSession] = useState<Session | null>(null);

  if (overlay && overlay !== session?.overlay) {
    setSession({ key: (session?.key ?? 0) + 1, overlay });
  }

  const isOpen = !!overlay && overlay === session?.overlay;
  const onClosed = () =>
    setSession((current) => (current?.overlay === composerOverlayNow() ? current : null));

  return (
    <>
      <Suspense fallback={null}>
        <ComposerPreviewOpener />
      </Suspense>
      {session ? (
        <ComposerContent
          key={session.key}
          overlay={session.overlay}
          open={isOpen}
          onClose={close}
          onClosed={onClosed}
        />
      ) : null}
    </>
  );
}

/** The composer overlay open right now, read outside render (after a closing animation). */
function composerOverlayNow(): ComposerOverlayState | null {
  const current = useFeedUi.getState().overlay;
  return current?.kind === 'composer' ? current : null;
}

type ContentProps = {
  overlay: ComposerOverlayState;
  open: boolean;
  onClose: () => void;
  onClosed: () => void;
};

/**
 * Why a new post or reel can't be started, with the API: email not confirmed, or posting
 * paused. Editing your own post is always allowed.
 */
function useLiveBlock(isNew: boolean): 'verifyEmail' | 'cantPost' | null {
  const status = usePostingStatus();
  if (!isNew || !status || status.canPost) return null;
  return status.reason === 'emailNotVerified' ? 'verifyEmail' : 'cantPost';
}

function ComposerContent({ overlay, open, onClose, onClosed }: ContentProps) {
  const preview: ComposerState | undefined = isComposerState(overlay.preview)
    ? overlay.preview
    : undefined;
  const liveBlock = useLiveBlock(!overlay.editPostId);
  if (liveBlock || (preview && BLOCKED_STATES.includes(preview))) {
    return (
      <BlockedDialog
        open={open}
        reason={liveBlock ?? (preview === 'verifyEmail' ? 'verifyEmail' : 'cantPost')}
        onClose={onClose}
        onClosed={onClosed}
      />
    );
  }
  if (overlay.mode === 'reel' || (preview && REEL_STATES.includes(preview))) {
    return <ReelComposer open={open} preview={preview} onClose={onClose} onClosed={onClosed} />;
  }
  return (
    <PostComposer
      open={open}
      editPostId={overlay.editPostId}
      preview={preview}
      onClose={onClose}
      onClosed={onClosed}
    />
  );
}
