'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { ROUTES } from '@/constants/routes';
import { pushViewOf } from '@/features/notifications/components/push-channel';
import { useBrowserPush } from '@/features/notifications/hooks/use-browser-push';
import { usePreferences } from '@/features/notifications/hooks/use-notifications';
import { useIsPushRestorePending } from '@/features/notifications/lib/push-restore';
import { settingsHref } from '@/features/settings/lib/sections';
import { isActivePath } from '@/features/app-shell/lib/navigation';
import { useSessionStore } from '@/stores/session-store';

import {
  chooseAppPrompts,
  installVariantFor,
  isPushEligible,
  type AppPromptKind,
} from '../lib/eligibility';
import type { PromptKind } from '../lib/prompt-memory';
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

/** Which banners this candidate put away during this visit (null until read after mounting). */
function useDismissed(candidateId: string | undefined) {
  const dismissed = usePromptStore((state) => (candidateId ? state.dismissed[candidateId] : null));

  useEffect(() => {
    if (candidateId) usePromptStore.getState().load(candidateId);
  }, [candidateId]);

  const setDismissed = useCallback(
    (kind: PromptKind, value: boolean) => {
      if (candidateId) usePromptStore.getState().setDismissed(candidateId, kind, value);
    },
    [candidateId],
  );
  return { dismissed: dismissed ?? null, setDismissed };
}

/**
 * Decides which invitation banners show in the app (turn on push, install StudiPod), at once
 * and together, and remembers Not now until the app is next opened. Installing StudiPod
 * brings the push banner straight back. `isHeld`: the shell has no use for them now (offline).
 */
export function useAppPrompt({ isHeld }: { isHeld: boolean }) {
  const pathname = usePathname();
  const candidate = useSessionStore((state) => state.session?.candidate);
  const isReady = candidate?.onboardingCompleted === true;
  const { dismissed, setDismissed } = useDismissed(isReady ? candidate.id : undefined);

  const isInstalledHere = useIsRunningInstalled();
  const wasJustInstalled = useWasJustInstalled();
  const platform = useInstallPlatform();
  const hasInstallPrompt = useHasInstallPrompt();
  const isDialogOpen = useIsDialogOpen();

  // Installed in this tab just now (Android, desktop): push can be asked here straight away.
  const isInstalled = isInstalledHere || wasJustInstalled;
  // Push is only worth checking where it could ever show: never in an iPhone or iPad tab.
  const canAskPush = isReady && (isInstalled || platform === 'other');
  const isPushSettingsPage = isActivePath(pathname, settingsHref('notifications'));
  const preferences = usePreferences({ enabled: canAskPush });
  const push = useBrowserPush();
  const pushView = canAskPush && preferences.data ? pushViewOf(preferences.data, push.state) : null;
  // Notifications already allowed here: push comes back by itself after signing in.
  const isRestoringPush = useIsPushRestorePending(isReady ? candidate.id : undefined);

  let kinds: AppPromptKind[] = [];
  if (isReady && dismissed) {
    const install = installVariantFor({
      isInstalled,
      platform,
      hasInstallPrompt,
      isDismissed: dismissed.install,
    });
    const pushEligible =
      !isPushSettingsPage &&
      isPushEligible({
        pushView,
        isInstalled,
        platform,
        isDismissed: dismissed.push,
        isRestoringPush,
      });
    kinds = chooseAppPrompts({
      install,
      isPushEligible: pushEligible,
      isHeld: isHeld || isDialogOpen || isQuietPage(pathname),
    });
  }

  /** Not now or close: away until the app is next opened. */
  const snooze = useCallback((prompt: PromptKind) => setDismissed(prompt, true), [setDismissed]);

  // Just installed: ask for notifications now, even if Not now put push away in this visit.
  useEffect(() => {
    if (wasJustInstalled) setDismissed('push', false);
  }, [wasJustInstalled, setDismissed]);

  return { kinds, push, publicKey: preferences.data?.push.publicKey ?? null, snooze };
}
