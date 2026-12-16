import { loadNotificationsApi } from '../api';
import { clearAppBadge } from './app-badge';
import { forgetThisBrowserPush } from './web-push';

/** Log out never waits longer than this for push to be removed. */
export const LEAVE_DEVICE_TIMEOUT_MS = 3_000;

/**
 * Before logging out: this browser stops getting push for the account (the browser drops its
 * subscription and the API forgets it while the access token still works) and the number on
 * the app icon goes. Never throws and never waits more than `timeoutMs`, so it can't block
 * log out; the API also removes the subscription when the session ends.
 */
export async function leaveThisDevice(timeoutMs = LEAVE_DEVICE_TIMEOUT_MS): Promise<void> {
  const work = (async () => {
    let api = null;
    try {
      api = await loadNotificationsApi();
    } catch {
      api = null;
    }
    await Promise.allSettled([forgetThisBrowserPush(api), clearAppBadge()]);
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, timeoutMs);
  });
  try {
    await Promise.race([work.catch(() => undefined), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
