import type { PushView } from '@/features/notifications/components/push-channel';

import type { InstallPlatform } from './install-state';
import { isFirstVisitQuiet, isSnoozed, type PromptMemory } from './prompt-memory';

/**
 * Which banner (if any) invites the candidate to install StudiPod or turn on push. Pure rules,
 * so every case is easy to test; `useAppPrompt` gathers the inputs.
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
  /** A conversation or a booked session exists (or did once). */
  hasMeaningfulMoment: boolean;
  memory: PromptMemory;
  now: number;
};

/**
 * Push banner: only when push is set up on the API and this browser could turn it on but
 * hasn't (`off`). Installed: from the first open. In a browser tab: after the first
 * conversation or booked session. Never in an iPhone or iPad browser tab (push needs the
 * Home Screen app there; the install banner covers it). Not now keeps it away for 14 days,
 * and after the third it stops (Settings › Notifications still has Turn on).
 */
export function isPushEligible(input: PushInput): boolean {
  if (input.pushView !== 'off') return false;
  if (!input.isInstalled && input.platform !== 'other') return false;
  if (isSnoozed(input.memory.push, 'push', input.now)) return false;
  return input.isInstalled || input.hasMeaningfulMoment;
}

export type ChoiceInput = {
  install: InstallVariant | null;
  isPushEligible: boolean;
  memory: PromptMemory;
  now: number;
  /** Onboarding, a popup, another banner or a page that has no room: nothing now. */
  isHeld: boolean;
};

/** One banner at most: install first when it applies, otherwise push. */
export function chooseAppPrompt(input: ChoiceInput): AppPromptKind | null {
  if (input.isHeld || isFirstVisitQuiet(input.memory, input.now)) return null;
  if (input.install) return input.install;
  return input.isPushEligible ? 'push' : null;
}
