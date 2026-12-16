import { create } from 'zustand';

type PushRestoreState = {
  /** The candidate whose sign-in has finished bringing push back (or found nothing to do). */
  settledFor: string | null;
  settle: (candidateId: string) => void;
};

/**
 * Whether the silent push subscribe after signing in (`restorePush`, run by NotificationsLive)
 * has finished for this candidate. The "Turn on notifications" banner waits for it, so it
 * doesn't flash up while push is being turned back on without asking.
 */
export const usePushRestore = create<PushRestoreState>()((set) => ({
  settledFor: null,
  settle: (candidateId) => set({ settledFor: candidateId }),
}));

/** Tests only: as at the start of a visit. */
export function resetPushRestore(): void {
  usePushRestore.setState({ settledFor: null });
}

/** Whether notifications are already allowed in this browser (so push comes back silently). */
export function isNotificationPermissionGranted(): boolean {
  return typeof Notification !== 'undefined' && Notification.permission === 'granted';
}

/**
 * True while push may still be turned back on silently for this candidate: notifications are
 * allowed here and the restore hasn't finished. Never true where permission isn't granted, so
 * the banner shows at once there, as before.
 */
export function isPushRestorePending(
  candidateId: string | undefined,
  settledFor: string | null,
  isGranted: boolean = isNotificationPermissionGranted(),
): boolean {
  if (!candidateId || !isGranted) return false;
  return settledFor !== candidateId;
}

/** `isPushRestorePending` for the signed-in candidate, kept up to date. */
export function useIsPushRestorePending(candidateId: string | undefined): boolean {
  const settledFor = usePushRestore((state) => state.settledFor);
  return isPushRestorePending(candidateId, settledFor);
}
