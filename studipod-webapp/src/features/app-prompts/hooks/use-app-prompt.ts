'use client';

import { useQuery } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import { ROUTES } from '@/constants/routes';
import { messagesApi, messagesKeys } from '@/features/messaging/hooks/use-messages';
import { useMessagesStore } from '@/features/messaging/lib/messages-store';
import { pushViewOf } from '@/features/notifications/components/push-channel';
import { useBrowserPush } from '@/features/notifications/hooks/use-browser-push';
import { usePreferences } from '@/features/notifications/hooks/use-notifications';
import { useSessionsStore } from '@/features/sessions/lib/sessions-store';
import { settingsHref } from '@/features/settings/lib/sections';
import { isActivePath } from '@/features/app-shell/lib/navigation';
import { useSessionStore } from '@/stores/session-store';

import {
  chooseAppPrompt,
  installVariantFor,
  isPushEligible,
  type AppPromptKind,
} from '../lib/eligibility';
import {
  FIRST_VISIT_QUIET_MS,
  withMoment,
  withSnooze,
  type PromptKind,
  type PromptMemory,
} from '../lib/prompt-memory';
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
  const firstSeenAt = memory?.firstSeenAt ?? null;

  useEffect(() => {
    if (candidateId) usePromptStore.getState().load(candidateId);
  }, [candidateId]);

  // The first visit's quiet time ends: look again.
  useEffect(() => {
    if (firstSeenAt === null) return;
    const quietLeft = firstSeenAt + FIRST_VISIT_QUIET_MS - Date.now();
    if (quietLeft <= 0) return;
    const timer = window.setTimeout(() => usePromptStore.getState().tick(), quietLeft);
    return () => window.clearTimeout(timer);
  }, [firstSeenAt]);

  const update = useCallback(
    (change: (current: PromptMemory, at: number) => PromptMemory) => {
      if (candidateId) usePromptStore.getState().update(candidateId, change);
    },
    [candidateId],
  );
  return { memory: memory ?? null, now, update };
}

/**
 * A meaningful moment: the candidate has a confirmed or past session (the sessions store is
 * loaded on every page by the shell) or a conversation (the Messages store once loaded, or a
 * single look at the conversation list). Only checked while it could change the answer.
 */
function useMeaningfulMoment(isNeeded: boolean): boolean {
  const hasSession = useSessionsStore(
    (state) =>
      state.upcoming.some((session) => session.status === 'confirmed') || state.history.length > 0,
  );
  const hasStoredConversation = useMessagesStore(
    (state) => state.mode === 'live' && state.conversations.length > 0,
  );
  const known = hasSession || hasStoredConversation;
  const list = useQuery({
    queryKey: [...messagesKeys.conversations, 'any'] as const,
    queryFn: async () => (await messagesApi()).conversations('all'),
    enabled: isNeeded && !known,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return known || (list.data?.items.length ?? 0) > 0;
}

/**
 * Decides which invitation banner shows in the app (install StudiPod, or turn on push) and
 * remembers Not now. `isHeld`: another banner or notice is showing, so this one waits.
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

  const isPushPossible =
    pushView === 'off' && !isInstalledHere && memory !== null && memory.momentAt === null;
  const hasMoment = useMeaningfulMoment(isPushPossible);
  useEffect(() => {
    if (hasMoment && memory?.momentAt === null) update(withMoment);
  }, [hasMoment, memory?.momentAt, update]);

  let kind: AppPromptKind | null = null;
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
        hasMeaningfulMoment: hasMoment || memory.momentAt !== null,
        memory,
        now,
      });
    kind = chooseAppPrompt({
      install,
      isPushEligible: pushEligible,
      memory,
      now,
      isHeld: isHeld || isDialogOpen || isQuietPage(pathname),
    });
  }

  const snooze = useCallback(
    (prompt: PromptKind) => update((current, at) => withSnooze(current, prompt, at)),
    [update],
  );

  return { kind, push, publicKey: preferences.data?.push.publicKey ?? null, snooze };
}
