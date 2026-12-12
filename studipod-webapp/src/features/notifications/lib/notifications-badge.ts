import { create } from 'zustand';

type BadgeState = {
  /** Unread notifications, or null until Notifications has answered. */
  unreadCount: number | null;
  setUnreadCount: (count: number | null) => void;
};

/**
 * The bell's count for the app frame (top bar, phone bar). NotificationsSync keeps it in step
 * with the API and the socket, so the frame reads it without loading anything itself.
 */
export const useNotificationsBadge = create<BadgeState>()((set) => ({
  unreadCount: null,
  setUnreadCount: (unreadCount) => set({ unreadCount }),
}));
