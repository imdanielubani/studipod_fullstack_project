'use client';

import { useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { Button, buttonVariants } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { notificationsKeys } from '@/features/notifications/hooks/use-notifications';
import type { TurnOnResult } from '@/features/notifications/lib/web-push';
import { settingsHref } from '@/features/settings/lib/sections';
import { focusWithoutKeyboard } from '@/lib/utilities/focus';

import { useAppPrompt } from '../hooks/use-app-prompt';
import { blockedHelpPlatformOf, type BlockedHelpPlatform } from '../lib/blocked-help';
import type { AppPromptKind } from '../lib/eligibility';
import { promptInstall } from '../lib/install-state';
import { PromptCard } from './prompt-card';

/** What a card slot shows: a prompt, or the help after the browser blocked notifications. */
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

type AppPrompt = ReturnType<typeof useAppPrompt>;
type Toast = (tone: 'success' | 'error', id: string, title: string, description: string) => void;

function useToast(): Toast {
  const t = useTranslations('AppPrompts');
  return (tone, id, title, description) =>
    notify[tone]({ id, title, description, dismissLabel: t('dismiss') });
}

/** The close (X) button's name: "Close", read with the card's title. */
function useCloseLabel(): string {
  return useTranslations('AppPrompts')('close');
}

const noChange = () => () => undefined;

/** The steps for this browser ("other" on the server). */
function useBlockedHelpPlatform(): BlockedHelpPlatform {
  return useSyncExternalStore(
    noChange,
    () => blockedHelpPlatformOf(navigator),
    () => 'other' as const,
  );
}

function NotNow({ onClick }: { onClick: () => void }) {
  const t = useTranslations('AppPrompts');
  return (
    <Button variant="secondary" size="md" className="bg-surface" onClick={onClick}>
      {t('notNow')}
    </Button>
  );
}

/**
 * The shell's invitation banners, shown as soon as they apply and together when both do: turn
 * on push notifications (in a browser tab and in the installed app), and install StudiPod (the
 * browser's prompt, or the Home Screen steps on iPhone and iPad). Each leaves on its own; see
 * `useAppPrompt` and docs/pwa/install.md for when each shows.
 */
export function AppPromptBanner({ isHeld = false }: { isHeld?: boolean }) {
  const prompt = useAppPrompt({ isHeld });
  const install = prompt.kinds.find((kind) => kind !== 'push') ?? null;
  return (
    <>
      <PushBanner isWanted={prompt.kinds.includes('push')} prompt={prompt} />
      <InstallBanner variant={install} snooze={prompt.snooze} />
    </>
  );
}

/** Turn on notifications, or the help once the browser blocked them. */
function PushBanner({ isWanted, prompt }: { isWanted: boolean; prompt: AppPrompt }) {
  const t = useTranslations('AppPrompts');
  const toast = useToast();
  const closeLabel = useCloseLabel();
  const queryClient = useQueryClient();
  const { push, publicKey, snooze } = prompt;
  const [isBlockedHelp, setIsBlockedHelp] = useState(false);
  const { shown, isLeaving } = usePresence(
    isBlockedHelp ? 'blockedHelp' : isWanted ? 'push' : null,
  );
  const helpButton = useRef<HTMLButtonElement>(null);

  // The Turn on button is gone once the help replaces it: keep keyboard users in the card.
  useEffect(() => {
    if (isBlockedHelp) focusWithoutKeyboard(helpButton.current, { preventScroll: true });
  }, [isBlockedHelp]);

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

  if (!shown) return null;

  if (shown === 'blockedHelp') {
    return (
      <PromptCard
        id="app-prompt-blocked"
        icon="alert"
        tone="warning"
        title={t('Blocked.title')}
        body={t('Blocked.body')}
        extra={<BlockedSteps />}
        isLeaving={isLeaving}
        onClose={() => setIsBlockedHelp(false)}
        closeLabel={closeLabel}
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

  return (
    <PromptCard
      id="app-prompt-push"
      icon="bell"
      title={t('Push.title')}
      body={t('Push.body')}
      isLeaving={isLeaving}
      onClose={() => snooze('push')}
      closeLabel={closeLabel}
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
          <NotNow onClick={() => snooze('push')} />
        </>
      }
    />
  );
}

/** Install with the browser's prompt, or the Home Screen steps on iPhone and iPad. */
function InstallBanner({
  variant,
  snooze,
}: {
  variant: AppPromptKind | null;
  snooze: AppPrompt['snooze'];
}) {
  const t = useTranslations('AppPrompts');
  const toast = useToast();
  const closeLabel = useCloseLabel();
  const [isInstalling, setIsInstalling] = useState(false);
  const { shown, isLeaving } = usePresence(variant);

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

  if (shown === 'prompt') {
    return (
      <PromptCard
        id="app-prompt-install"
        icon="download"
        title={t('Install.title')}
        body={t('Install.body')}
        isLeaving={isLeaving}
        onClose={() => snooze('install')}
        closeLabel={closeLabel}
        actions={
          <>
            <Button size="md" onClick={() => void install()} isLoading={isInstalling}>
              {t('Install.install')}
            </Button>
            <NotNow onClick={() => snooze('install')} />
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
      onClose={() => snooze('install')}
      closeLabel={closeLabel}
      actions={
        <>
          <Button size="md" onClick={() => snooze('install')}>
            {t('Ios.gotIt')}
          </Button>
          <NotNow onClick={() => snooze('install')} />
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

/** How to allow notifications again in this browser, in two short steps and a last one. */
function BlockedSteps() {
  const t = useTranslations('AppPrompts.Blocked');
  const platform = useBlockedHelpPlatform();
  return (
    <ol data-blocked-help={platform} className="mt-1 flex flex-col gap-1.5 text-body-sm text-fg">
      <li className="flex items-start gap-2">
        <StepNumber value={1} />
        <span>{t(`steps.${platform}.one`)}</span>
      </li>
      <li className="flex items-start gap-2">
        <StepNumber value={2} />
        <span>{t(`steps.${platform}.two`)}</span>
      </li>
      <li className="flex items-start gap-2">
        <StepNumber value={3} />
        <span>{t('finish')}</span>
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
