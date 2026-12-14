import { create } from 'zustand';

/**
 * Whether StudiPod runs as an installed app, which platform it runs on, and the browser's
 * install prompt (`beforeinstallprompt`, Chromium only) kept for the Install button.
 */

/** Chromium's install prompt event (not in the DOM typings). */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** Display modes an installed web app opens in (the manifest asks for standalone). */
export const INSTALLED_DISPLAY_QUERY =
  '(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)';

type NavigatorLike = {
  userAgent: string;
  maxTouchPoints?: number;
  /** iOS Safari: true when opened from the Home Screen. */
  standalone?: boolean;
};

/** Opened from the Home Screen, the dock or an app window, not a browser tab. */
export function isRunningInstalled(
  win: Pick<Window, 'matchMedia'> | undefined = typeof window === 'undefined' ? undefined : window,
  nav: NavigatorLike | undefined = typeof navigator === 'undefined' ? undefined : navigator,
): boolean {
  if (nav?.standalone === true) return true;
  if (!win || typeof win.matchMedia !== 'function') return false;
  return win.matchMedia(INSTALLED_DISPLAY_QUERY).matches;
}

/**
 * iPhone, iPod or iPad. iPadOS 13+ Safari asks for desktop sites and reports itself as a Mac,
 * so a "Macintosh" with a touch screen is an iPad (real Macs report no touch points).
 */
export function isIosDevice(nav: NavigatorLike): boolean {
  if (/iPhone|iPad|iPod/i.test(nav.userAgent)) return true;
  return /Macintosh/i.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1;
}

/** Other browsers on iOS: they use Safari's engine but add their own name to the agent. */
const OTHER_IOS_BROWSERS =
  /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|YaBrowser|DuckDuckGo|Brave|FBAN|FBAV|Instagram|Line\/|Snapchat|Twitter/i;

/** Safari itself on iPhone or iPad (not Chrome, Firefox or an in-app browser there). */
export function isIosSafari(nav: NavigatorLike): boolean {
  return (
    isIosDevice(nav) && /Safari/i.test(nav.userAgent) && !OTHER_IOS_BROWSERS.test(nav.userAgent)
  );
}

/** How StudiPod can be installed in this browser. */
export type InstallPlatform = 'iosSafari' | 'iosOther' | 'other';

export function installPlatformOf(nav: NavigatorLike | undefined): InstallPlatform {
  if (!nav) return 'other';
  if (isIosSafari(nav)) return 'iosSafari';
  return isIosDevice(nav) ? 'iosOther' : 'other';
}

type InstallPromptState = {
  /** The captured prompt, until it is used or the app is installed. */
  event: BeforeInstallPromptEvent | null;
  /** The browser reported the install (`appinstalled`) during this visit. */
  isInstalled: boolean;
};

export const useInstallPromptStore = create<InstallPromptState>(() => ({
  event: null,
  isInstalled: false,
}));

function onBeforeInstallPrompt(event: Event): void {
  // Keep the browser's own mini bar away: StudiPod offers Install at a better moment.
  event.preventDefault();
  useInstallPromptStore.setState({ event: event as BeforeInstallPromptEvent });
}

function onAppInstalled(): void {
  useInstallPromptStore.setState({ event: null, isInstalled: true });
}

let isCapturing = false;

/**
 * Starts listening for the install prompt and the install itself. Safe to call more than once;
 * called as early as the client code loads, so an early event is never missed.
 */
export function captureInstallPrompt(target: Window | undefined = globalThis.window): void {
  if (isCapturing || !target) return;
  isCapturing = true;
  target.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  target.addEventListener('appinstalled', onAppInstalled);
}

/** Tests only: stop listening and forget the event. */
export function resetInstallCapture(target: Window | undefined = globalThis.window): void {
  target?.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
  target?.removeEventListener('appinstalled', onAppInstalled);
  isCapturing = false;
  useInstallPromptStore.setState({ event: null, isInstalled: false });
}

/** What happened after Install: the browser's answer, or no prompt to show. */
export type InstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

/**
 * Shows the browser's install prompt (this must follow a click). A prompt can be shown once,
 * so it is forgotten whatever the answer.
 */
export async function promptInstall(): Promise<InstallOutcome> {
  const { event } = useInstallPromptStore.getState();
  if (!event) return 'unavailable';
  useInstallPromptStore.setState({ event: null });
  try {
    await event.prompt();
    const choice = await event.userChoice;
    if (choice.outcome === 'accepted') useInstallPromptStore.setState({ isInstalled: true });
    return choice.outcome;
  } catch {
    return 'unavailable';
  }
}
