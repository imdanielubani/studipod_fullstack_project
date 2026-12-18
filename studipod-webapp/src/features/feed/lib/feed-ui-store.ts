import { create } from 'zustand';

/** What a share, report or send acts on. */
export type FeedTarget =
  | { type: 'post'; id: string }
  | { type: 'reel'; id: string }
  | { type: 'profile'; id: string }
  | { type: 'comment'; id: string; parentId: string };

/**
 * The Feed's popups and sheets: popups on tablet and desktop, bottom sheets or full screens
 * on phones (design 20B sections 6 to 10). Only one is open at a time; opening another
 * replaces it.
 */
export type FeedOverlay =
  | {
      kind: 'composer';
      mode: 'post' | 'reel';
      editPostId?: string;
      /** Opens the composer in one of its states (`?composer=<state>`, see composer-states). */
      preview?: string;
    }
  | {
      kind: 'viewer';
      postId: string;
      showComments?: boolean;
      fromProfile?: boolean;
      /**
       * The posts around this one, in the order the list showed them (a profile grid or the
       * Feed). The viewer moves through them: swipe or scroll on phones and tablets, arrows
       * on desktop. Without it, a profile's own posts or the Feed are used.
       */
      sequence?: readonly string[];
    }
  /** A post's comments over the Feed: a bottom sheet on phones and tablets, a popup on desktop. */
  | { kind: 'comments'; postId: string }
  | { kind: 'likedBy'; postId: string }
  /** From the post viewer the popup reads "Send post"; elsewhere "Share post". */
  | { kind: 'share'; target: FeedTarget; isFromViewer?: boolean }
  | { kind: 'postMenu'; postId: string }
  | { kind: 'deletePost'; postId: string }
  | { kind: 'report'; target: FeedTarget }
  | { kind: 'block'; personId: string };

type FeedUiState = {
  overlay: FeedOverlay | null;
  open: (overlay: FeedOverlay) => void;
  close: () => void;
};

export const useFeedUi = create<FeedUiState>((set) => ({
  overlay: null,
  open: (overlay) => set({ overlay }),
  close: () => set({ overlay: null }),
}));

/** The open overlay when it is of this kind, otherwise null. */
export function useFeedOverlay<K extends FeedOverlay['kind']>(
  kind: K,
): Extract<FeedOverlay, { kind: K }> | null {
  return useFeedUi((state) =>
    state.overlay?.kind === kind ? (state.overlay as Extract<FeedOverlay, { kind: K }>) : null,
  );
}
