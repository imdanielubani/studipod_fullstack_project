import type { PushView } from '@/features/notifications/components/push-channel';

import type { InstallPlatform } from './install-state';
import { isSnoozed, type PromptMemory } from './prompt-memory';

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
  memory: PromptMemory;
  now: number;
};

/**
 * Install banner: never once installed; the browser's prompt where one was captured
 * (Android and desktop Chromium); the steps in Safari on iPhone and iPad; nothing in other
 * browsers. Not now keeps it away for 30 days, and after the second it stops.
 */
export function installVariantFor(input: InstallInput): InstallVariant | null {
  if (input.isInstalled || isSnoozed(input.memory.install, 'install', input.now)) return null;
  if (input.hasInstallPrompt) return 'prompt';
  return input.platform === 'iosSafari' ? 'iosSteps' : null;
}

export type PushInput = {
  /** From the API's preferences and this browser (`pushViewOf`); null while loading. */
  pushView: PushView | null;
  isInstalled: boolean;
  platform: InstallPlatform;
  memory: PromptMemory;
  now: number;
};

/**
 * Push banner, from the first open (installed app or browser tab): whenever push is set up on
 * the API and this browser could turn it on but hasn't (`off`). Never in an iPhone or iPad
 * browser tab, where push only works in the Home Screen app (the install banner covers it).
 * Not now keeps it away for 14 days, and after the third it stops (Settings › Notifications
 * still has Turn on).
 */
export function isPushEligible(input: PushInput): boolean {
  if (input.pushView !== 'off') return false;
  if (!input.isInstalled && input.platform !== 'other') return false;
  return !isSnoozed(input.memory.push, 'push', input.now);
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
