'use client';

import { useCallback, useSyncExternalStore } from 'react';

import {
  INSTALLED_DISPLAY_QUERY,
  installPlatformOf,
  isRunningInstalled,
  useInstallPromptStore,
  type InstallPlatform,
} from '../lib/install-state';

/** Running as the installed app; follows a switch into the app window (desktop Chromium). */
export function useIsRunningInstalled(): boolean {
  const subscribe = useCallback((onChange: () => void) => {
    if (typeof window.matchMedia !== 'function') return () => undefined;
    const list = window.matchMedia(INSTALLED_DISPLAY_QUERY);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, []);
  return useSyncExternalStore(
    subscribe,
    () => isRunningInstalled(),
    () => false,
  );
}

/** The browser reported StudiPod installed during this visit (this tab may still be a tab). */
export function useWasJustInstalled(): boolean {
  return useInstallPromptStore((state) => state.isInstalled);
}

const noChange = () => () => undefined;

/** How StudiPod installs here ("other" on the server). */
export function useInstallPlatform(): InstallPlatform {
  return useSyncExternalStore(
    noChange,
    () => installPlatformOf(navigator),
    () => 'other' as const,
  );
}

/** A captured install prompt is waiting for the Install button. */
export function useHasInstallPrompt(): boolean {
  return useInstallPromptStore((state) => state.event !== null);
}
