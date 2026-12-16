import type { PastSession } from '@/features/sessions/lib/sample-sessions';

/**
 * Home's "How was your session with …?" prompt. It asks about the most recent completed
 * session whose feedback is still open and that wasn't put away (History is newest first), and
 * goes once the rating is given or feedback closes. Its X hides that session's prompt on this device only: a flag
 * per session id in `localStorage` (`studipod.home.rateDismissed.<session id>`); nothing
 * personal is stored.
 */

const KEY_PREFIX = 'studipod.home.rateDismissed.';

/** Tells the open Home a prompt was put away (the `storage` event only reaches other tabs). */
const CHANGE_EVENT = 'studipod:rate-prompt';

export function rateDismissedKey(sessionId: string): string {
  return `${KEY_PREFIX}${sessionId}`;
}

/**
 * The session to ask about: the newest completed one with feedback still open that wasn't put
 * away, else none. Putting the newest away moves on to the next most recent one still open.
 */
export function sessionToRate(
  history: readonly PastSession[],
  isDismissed: (sessionId: string) => boolean = () => false,
): PastSession | null {
  return (
    history.find(
      (entry) =>
        entry.outcome === 'completed' &&
        entry.feedback?.status === 'open' &&
        !isDismissed(entry.id),
    ) ?? null
  );
}

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Whether the prompt for this session was put away on this device. */
export function isRateDismissed(sessionId: string): boolean {
  try {
    return storage()?.getItem(rateDismissedKey(sessionId)) === '1';
  } catch {
    return false;
  }
}

/** Puts this session's prompt away on this device (storage blocked: for this page only). */
export function dismissRate(sessionId: string): void {
  try {
    storage()?.setItem(rateDismissedKey(sessionId), '1');
  } catch {
    // Storage blocked or full: the prompt still hides until the page is left.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** For `useSyncExternalStore`: a prompt put away here or in another tab. */
export function subscribeRateDismissals(onChange: () => void): () => void {
  window.addEventListener('storage', onChange);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}
