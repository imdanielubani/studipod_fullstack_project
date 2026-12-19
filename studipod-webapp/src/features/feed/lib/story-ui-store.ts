import { create } from 'zustand';

/**
 * What the stories screens show: the viewer over the page, playing through people in the order
 * the row (or a profile) gave them, and New story. Only one at a time.
 */
export type StoryOverlay =
  | {
      kind: 'viewer';
      personIds: readonly string[];
      index: number;
      /** Start at this story (a reply in Messages opens the story it answered). */
      storyId?: string;
    }
  | { kind: 'create' }
  | null;

type StoryUiState = {
  overlay: StoryOverlay;
  /** Opens one person's stories, then the people after them in `personIds`. */
  openViewer: (personIds: readonly string[], personId: string, storyId?: string) => void;
  openCreate: () => void;
  /** Moves the viewer to another person in its list. */
  showPerson: (index: number) => void;
  close: () => void;
};

export const useStoryUi = create<StoryUiState>((set) => ({
  overlay: null,
  openViewer: (personIds, personId, storyId) => {
    const index = Math.max(0, personIds.indexOf(personId));
    set({
      overlay: {
        kind: 'viewer',
        personIds: personIds.includes(personId) ? personIds : [personId],
        index: personIds.includes(personId) ? index : 0,
        ...(storyId ? { storyId } : {}),
      },
    });
  },
  openCreate: () => set({ overlay: { kind: 'create' } }),
  showPerson: (index) =>
    set((state) =>
      state.overlay?.kind === 'viewer' ? { overlay: { ...state.overlay, index } } : state,
    ),
  close: () => set({ overlay: null }),
}));
