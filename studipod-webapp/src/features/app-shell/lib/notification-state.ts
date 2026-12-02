import { create } from 'zustand';

type NotificationState = {
  /** Notifications marked read on this device during this visit. */
  readIds: ReadonlySet<string>;
  /** Booking requests accepted or declined in place. */
  answeredIds: ReadonlySet<string>;
  markRead: (ids: readonly string[]) => void;
  answer: (id: string) => void;
};

/**
 * What the candidate did with their notifications, shared by the bell panel and the
 * notifications page so it survives closing the panel. In memory only; the notifications
 * service will hold this once it exists.
 */
export const useNotificationState = create<NotificationState>()((set) => ({
  readIds: new Set(),
  answeredIds: new Set(),
  markRead: (ids) => set((state) => ({ readIds: new Set([...state.readIds, ...ids]) })),
  answer: (id) => set((state) => ({ answeredIds: new Set([...state.answeredIds, id]) })),
}));
