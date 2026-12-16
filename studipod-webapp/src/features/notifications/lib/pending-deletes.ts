import { create } from 'zustand';

/**
 * A deleted notification is hidden at once and only sent to the API once its "Undo" toast has
 * gone: `waiting` while Undo can still bring it back, `deleting` while the request runs.
 */
export type PendingDelete = 'waiting' | 'deleting';
export type PendingDeletes = Readonly<Record<string, PendingDelete>>;

export type PendingDeleteAction =
  /** Deleted on screen: the row hides and the Undo toast shows. */
  | { type: 'hide'; id: string }
  /** Undo: the row comes back; nothing is sent. */
  | { type: 'undo'; id: string }
  /** The toast has gone: the delete is sent (once). */
  | { type: 'send'; id: string }
  /** The request finished: gone from the list on success, back in it on failure. */
  | { type: 'settle'; id: string };

function without(state: PendingDeletes, id: string): PendingDeletes {
  const next = { ...state };
  delete next[id];
  return next;
}

/** Each step only applies from the step before it, so repeated toast callbacks are harmless. */
export function pendingDeletesReducer(
  state: PendingDeletes,
  action: PendingDeleteAction,
): PendingDeletes {
  const current = state[action.id];
  switch (action.type) {
    case 'hide':
      return current ? state : { ...state, [action.id]: 'waiting' };
    case 'undo':
      return current === 'waiting' ? without(state, action.id) : state;
    case 'send':
      return current === 'waiting' ? { ...state, [action.id]: 'deleting' } : state;
    case 'settle':
      return current ? without(state, action.id) : state;
  }
}

/** Whether a notification is hidden because it is being deleted. */
export function isPendingDelete(state: PendingDeletes, id: string): boolean {
  return state[id] !== undefined;
}

type PendingDeletesStore = {
  pending: PendingDeletes;
  dispatch: (action: PendingDeleteAction) => void;
};

/**
 * Shared by the bell panel and the Notifications page, and kept outside any screen: the Undo
 * toast outlives the list it came from, so the delete is still sent after leaving the page.
 */
export const usePendingDeletes = create<PendingDeletesStore>((set) => ({
  pending: {},
  dispatch: (action) => set((store) => ({ pending: pendingDeletesReducer(store.pending, action) })),
}));
