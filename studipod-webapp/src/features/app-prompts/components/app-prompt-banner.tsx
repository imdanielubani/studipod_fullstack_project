'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { notificationsKeys } from '@/features/notifications/hooks/use-notifications';
import type { TurnOnResult } from '@/features/notifications/lib/web-push';
import { settingsHref } from '@/features/settings/lib/sections';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { useAppPrompt } from '../hooks/use-app-prompt';
import type { AppPromptKind } from '../lib/eligibility';
import { promptInstall } from '../lib/install-state';
import { PromptCard } from './prompt-card';

/** What the slot shows: a prompt, or the help after the browser blocked notifications. */
type Shown = AppPromptKind | 'blockedHelp';

/** How long the card takes to leave (matches `animate-leave`). */
export const PROMPT_LEAVE_MS = 160;

/**
 * Keeps the last card on screen while it plays its exit, then removes it. A different card
 * replaces it at once.
 */
function usePresence(target: Shown | null) {
  const [shown, setShown] = useState<Shown | null>(target);
  const [isLeaving, setIsLeaving] = useState(false);

  if (target !== null && (target !== shown || isLeaving)) {
    setShown(target);
    setIsLeaving(false);
  }
  if (target === null && shown !== null && !isLeaving) setIsLeaving(true);

  useEffect(() => {
    if (!isLeaving) return;
    const timer = window.setTimeout(() => {
      setShown(null);
      setIsLeaving(false);
    }, PROMPT_LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [isLeaving]);

  return { shown, isLeaving };
}

/**
 * The shell's invitation banner: install StudiPod (the browser's prompt, or the Home Screen
 * steps on iPhone and iPad), or turn on push notifications. At most one, install first; see
 * `useAppPrompt` and docs/pwa/install.md for when each shows.
 */
export function AppPromptBanner({ isHeld = false }: { isHeld?: boolean }) {
  const t = useTranslations('AppPrompts');
  const queryClient = useQueryClient();
  const { kind, push, publicKey, snooze } = useAppPrompt({ isHeld });
  const [isBlockedHelp, setIsBlockedHelp] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const { shown, isLeaving } = usePresence(isBlockedHelp ? 'blockedHelp' : kind);
  const helpButton = useRef<HTMLButtonElement>(null);

  // The Turn on button is gone once the help replaces it: keep keyboard users in the card.
  useEffect(() => {
    if (isBlockedHelp) focusWithoutKeyboard(helpButton.current, { preventScroll: true });
  }, [isBlockedHelp]);

  const toast = (tone: 'success' | 'error', id: string, title: string, description: string) =>
    notify[tone]({ id, title, description, dismissLabel: t('dismiss') });

  const turnOn = async () => {
    if (!publicKey) return;
    let result: TurnOnResult;
    try {
      result = await push.turnOn(publicKey);
    } catch {
      result = 'failed';
    }
    // Settings › Notifications reads the same browser state; its preferences load again too.
    void queryClient.invalidateQueries({ queryKey: notificationsKeys.preferences });
    if (result === 'on')
      toast('success', 'app-prompt-push-on', t('Push.onTitle'), t('Push.onBody'));
    if (result === 'blocked') setIsBlockedHelp(true);
    if (result === 'dismissed') snooze('push');
    if (result === 'failed' || result === 'unsupported') {
      toast('error', 'app-prompt-push-failed', t('Push.failedTitle'), t('Push.failedBody'));
    }
  };

  const install = async () => {
    setIsInstalling(true);
    const outcome = await promptInstall();
    setIsInstalling(false);
    if (outcome === 'accepted') {
      toast('success', 'app-prompt-installed', t('Install.doneTitle'), t('Install.doneBody'));
    }
    if (outcome === 'dismissed') snooze('install');
  };

  if (!shown) return null;

  const notNow = (prompt: 'push' | 'install') => (
    <Button variant="secondary" size="md" className="bg-surface" onClick={() => snooze(prompt)}>
      {t('notNow')}
    </Button>
  );

  if (shown === 'blockedHelp') {
    return (
      <PromptCard
        id="app-prompt-blocked"
        icon="alert"
        tone="warning"
        title={t('Blocked.title')}
        body={t('Blocked.body')}
        isLeaving={isLeaving}
        actions={
          <>
            <Link
              href={settingsHref('notifications')}
              className={buttonVariants({
                variant: 'secondary',
                size: 'md',
                className: 'bg-surface',
              })}
            >
              {t('Blocked.settings')}
            </Link>
            <Button ref={helpButton} size="md" onClick={() => setIsBlockedHelp(false)}>
              {t('Blocked.gotIt')}
            </Button>
          </>
        }
      />
    );
  }

  if (shown === 'push') {
    return (
      <PromptCard
        id="app-prompt-push"
        icon="bell"
        title={t('Push.title')}
        body={t('Push.body')}
        isLeaving={isLeaving}
        actions={
          <>
            <Button
              size="md"
              onClick={() => void turnOn()}
              isLoading={push.isBusy}
              loadingLabel={t('Push.turningOn')}
            >
              {t('Push.turnOn')}
            </Button>
            {notNow('push')}
          </>
        }
      />
    );
  }

  if (shown === 'prompt') {
    return (
      <PromptCard
        id="app-prompt-install"
        icon="download"
        title={t('Install.title')}
        body={t('Install.body')}
        isLeaving={isLeaving}
        actions={
          <>
            <Button size="md" onClick={() => void install()} isLoading={isInstalling}>
              {t('Install.install')}
            </Button>
            {notNow('install')}
          </>
        }
      />
    );
  }

  return (
    <PromptCard
      id="app-prompt-ios"
      icon="plus-square"
      title={t('Ios.title')}
      body={t('Ios.body')}
      isLeaving={isLeaving}
      extra={<IosSteps />}
      actions={
        <>
          <Button size="md" onClick={() => snooze('install')}>
            {t('Ios.gotIt')}
          </Button>
          {notNow('install')}
        </>
      }
    />
  );
}

/** Share, then Add to Home Screen, each with the icon Safari shows. */
function IosSteps() {
  const t = useTranslations('AppPrompts.Ios');
  return (
    <ol className="mt-1 flex flex-col gap-1.5 text-body-sm text-fg">
      <li className="flex items-center gap-2">
        <StepNumber value={1} />
        <span>
          {t.rich('stepShare', {
            icon: () => (
              <ShellIcon
                name="share"
                size={16}
                className="ml-1 inline-block align-[-3px] text-icon-brand"
              />
            ),
          })}
        </span>
      </li>
      <li className="flex items-center gap-2">
        <StepNumber value={2} />
        <span>
          {t.rich('stepAdd', {
            icon: () => (
              <ShellIcon
                name="plus-square"
                size={16}
                className="ml-1 inline-block align-[-3px] text-icon-brand"
              />
            ),
          })}
        </span>
      </li>
    </ol>
  );
}

function StepNumber({ value }: { value: number }) {
  return (
    <span
      aria-hidden
      className="grid size-5 shrink-0 place-items-center rounded-full bg-surface text-caption font-semibold text-fg-secondary"
    >
      {value}
    </span>
  );
}
