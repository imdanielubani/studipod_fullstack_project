'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { ROUTES } from '@/constants/routes';
import { pushViewOf } from '@/features/notifications/components/push-channel';
import { useBrowserPush } from '@/features/notifications/hooks/use-browser-push';
import { usePreferences } from '@/features/notifications/hooks/use-notifications';
import { settingsHref } from '@/features/settings/lib/sections';
import { isActivePath } from '@/features/app-shell/lib/navigation';
import { useSessionStore } from '@/stores/session-store';

import {
  chooseAppPrompts,
  installVariantFor,
  isPushEligible,
  type AppPromptKind,
} from '../lib/eligibility';
import { withSnooze, type PromptKind, type PromptMemory } from '../lib/prompt-memory';
import { usePromptStore } from '../lib/prompt-store';
import {
  useHasInstallPrompt,
  useInstallPlatform,
  useIsRunningInstalled,
  useWasJustInstalled,
} from './use-install-state';

/** Pages where neither banner shows: onboarding, and an open conversation (the composer). */
function isQuietPage(pathname: string): boolean {
  if (isActivePath(pathname, ROUTES.onboarding)) return true;
  return pathname.startsWith('/messages/');
}

/** A popup (`<dialog open>`) is on screen: wait until it closes. */
function subscribeDialogs(onChange: () => void): () => void {
  if (typeof MutationObserver === 'undefined') return () => undefined;
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['open'],
  });
  return () => observer.disconnect();
}

function useIsDialogOpen(): boolean {
  return useSyncExternalStore(
    subscribeDialogs,
    () => document.querySelector('dialog[open]') !== null,
    () => false,
  );
}

/** This candidate's prompt memory on this device (null until read after mounting). */
function usePromptMemory(candidateId: string | undefined) {
  const memory = usePromptStore((state) => (candidateId ? state.memories[candidateId] : null));
  const now = usePromptStore((state) => state.now);

  useEffect(() => {
    if (candidateId) usePromptStore.getState().load(candidateId);
  }, [candidateId]);

  const update = useCallback(
    (change: (current: PromptMemory, at: number) => PromptMemory) => {
      if (candidateId) usePromptStore.getState().update(candidateId, change);
    },
    [candidateId],
  );
  return { memory: memory ?? null, now, update };
}

/**
 * Decides which invitation banners show in the app (turn on push, install StudiPod), at once
 * and together, and remembers Not now. `isHeld`: the shell has no use for them now (offline).
 */
export function useAppPrompt({ isHeld }: { isHeld: boolean }) {
  const pathname = usePathname();
  const candidate = useSessionStore((state) => state.session?.candidate);
  const isReady = candidate?.onboardingCompleted === true;
  const { memory, now, update } = usePromptMemory(isReady ? candidate.id : undefined);

  const isInstalledHere = useIsRunningInstalled();
  const wasJustInstalled = useWasJustInstalled();
  const platform = useInstallPlatform();
  const hasInstallPrompt = useHasInstallPrompt();
  const isDialogOpen = useIsDialogOpen();

  // Push is only worth checking where it could ever show: never in an iPhone or iPad tab.
  const canAskPush = isReady && (isInstalledHere || platform === 'other');
  const isPushSettingsPage = isActivePath(pathname, settingsHref('notifications'));
  const preferences = usePreferences({ enabled: canAskPush });
  const push = useBrowserPush();
  const pushView = canAskPush && preferences.data ? pushViewOf(preferences.data, push.state) : null;

  let kinds: AppPromptKind[] = [];
  if (isReady && memory && now !== null) {
    const install = installVariantFor({
      isInstalled: isInstalledHere || wasJustInstalled,
      platform,
      hasInstallPrompt,
      memory,
      now,
    });
    const pushEligible =
      !isPushSettingsPage &&
      isPushEligible({
        pushView,
        isInstalled: isInstalledHere,
        platform,
        memory,
        now,
      });
    kinds = chooseAppPrompts({
      install,
      isPushEligible: pushEligible,
      isHeld: isHeld || isDialogOpen || isQuietPage(pathname),
    });
  }

  const snooze = useCallback(
    (prompt: PromptKind) => update((current, at) => withSnooze(current, prompt, at)),
    [update],
  );

  return { kinds, push, publicKey: preferences.data?.push.publicKey ?? null, snooze };
}
