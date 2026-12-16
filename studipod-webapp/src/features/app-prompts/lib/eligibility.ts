import type { PushView } from '@/features/notifications/components/push-channel';

import type { InstallPlatform } from './install-state';

/**
 * Which banners invite the candidate to install StudiPod and to turn on push. Both show as
 * soon as they apply, together when both do. Pure rules, so every case is easy to test;
 * `useAppPrompt` gathers the inputs.
 */

/** Install with the browser's prompt, or the Share › Add to Home Screen steps on iOS Safari. */
export type InstallVariant = 'prompt' | 'iosSteps';
export type AppPromptKind = InstallVariant | 'push';

export type InstallInput = {
  isInstalled: boolean;
  platform: InstallPlatform;
  /** A captured `beforeinstallprompt` is waiting. */
  hasInstallPrompt: boolean;
  /** Put away with Not now or close during this visit. */
  isDismissed: boolean;
};

/**
 * Install banner: never once installed; the browser's prompt where one was captured
 * (Android and desktop Chromium); the steps in Safari on iPhone and iPad; nothing in other
 * browsers. Not now (or close) puts it away until the app is next opened.
 */
export function installVariantFor(input: InstallInput): InstallVariant | null {
  if (input.isInstalled || input.isDismissed) return null;
  if (input.hasInstallPrompt) return 'prompt';
  return input.platform === 'iosSafari' ? 'iosSteps' : null;
}

export type PushInput = {
  /** From the API's preferences and this browser (`pushViewOf`); null while loading. */
  pushView: PushView | null;
  isInstalled: boolean;
  platform: InstallPlatform;
  /** Put away with Not now or close during this visit. */
  isDismissed: boolean;
  /**
   * Notifications are already allowed here and push is being turned back on without asking
   * after signing in: wait, so the banner doesn't flash up first.
   */
  isRestoringPush?: boolean;
};

/**
 * Push banner, from the first open (installed app or browser tab): whenever push is set up on
 * the API and this browser could turn it on but hasn't (`off`). Never in an iPhone or iPad
 * browser tab, where push only works in the Home Screen app (the install banner covers it).
 * Not now (or close) puts it away until the app is next opened (Settings › Notifications
 * still has Turn on). Installing StudiPod in this visit brings it straight back. While push
 * is being turned back on after signing in (notifications already allowed), it waits.
 */
export function isPushEligible(input: PushInput): boolean {
  if (input.pushView !== 'off' || input.isDismissed || input.isRestoringPush) return false;
  return input.isInstalled || input.platform === 'other';
}

export type ChoiceInput = {
  install: InstallVariant | null;
  isPushEligible: boolean;
  /** Onboarding, a popup or an open conversation (no room): nothing until it ends. */
  isHeld: boolean;
};

/** Every banner that applies, at once: push first, then install. */
export function chooseAppPrompts(input: ChoiceInput): AppPromptKind[] {
  if (input.isHeld) return [];
  const kinds: AppPromptKind[] = [];
  if (input.isPushEligible) kinds.push('push');
  if (input.install) kinds.push(input.install);
  return kinds;
}
