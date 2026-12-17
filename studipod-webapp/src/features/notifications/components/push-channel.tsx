'use client';

import { useTranslations } from 'next-intl';
import { useState, useSyncExternalStore } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { Popup } from '@/features/settings/components/dialogs/popup';
import { describeDevice } from '@/features/settings/components/home/home-data';
import { TextButton } from '@/features/settings/components/settings-ui';
import { useMediaQuery } from '@/hooks/use-media-query';
import { cn } from '@/lib/utilities/cn';

import type { NotificationPreferences } from '../api';
import type { useBrowserPush } from '../hooks/use-browser-push';

type BrowserPush = ReturnType<typeof useBrowserPush>;

/** What the Push card says, from the API's set-up and this browser's state. */
export type PushView = 'checking' | 'notSetUp' | 'unsupported' | 'blocked' | 'off' | 'on';

export function pushViewOf(
  preferences: NotificationPreferences,
  state: BrowserPush['state'],
): PushView {
  if (!preferences.push.isAvailable || !preferences.push.publicKey) return 'notSetUp';
  return state ?? 'checking';
}

const STATE_TONE: Record<PushView, string> = {
  checking: 'text-fg-tertiary',
  notSetUp: 'text-fg-secondary',
  unsupported: 'text-fg-secondary',
  blocked: 'text-warning-fg',
  off: 'text-warning-fg',
  on: 'text-success-fg',
};

/**
 * Push card (design "Push · Off in this browser · Turn on"): Turn on asks the browser for
 * permission (only after this click) and subscribes; Turn off removes this browser. When push
 * can't work here it says why instead.
 */
export function PushChannelCard({
  preferences,
  push,
}: {
  preferences: NotificationPreferences;
  push: BrowserPush;
}) {
  const t = useTranslations('Notifications.Preferences');
  const view = pushViewOf(preferences, push.state);
  const browser = useBrowserName();
  const [isAsking, setIsAsking] = useState(false);
  const toast = (kind: 'success' | 'error', title: string, description: string, id: string) =>
    notify[kind]({ id, title, description, dismissLabel: t('dismiss') });

  const turnOn = async () => {
    const publicKey = preferences.push.publicKey;
    if (!publicKey) return;
    setIsAsking(false);
    const result = await push.turnOn(publicKey);
    if (result === 'on') {
      toast('success', t('pushOnTitle'), t('pushOnBodyDevice', { browser }), 'push-on');
    }
    if (result === 'dismissed') {
      toast('success', t('dismissedTitle'), t('dismissedBody'), 'push-dismissed');
    }
    if (result === 'failed') {
      toast('error', t('pushFailedTitle'), t('pushFailedBody'), 'push-failed');
    }
  };

  const sendTest = async () => {
    const result = await push.sendTest();
    if (result === 'sent') {
      toast('success', t('testSentTitle'), t('testSentBody'), 'push-test');
      return;
    }
    const body = result === 'noDevice' ? t('testNoDeviceBody') : t('testFailedBody');
    toast('error', t('testFailedTitle'), body, 'push-test');
  };

  const turnOff = async () => {
    if (await push.turnOff()) {
      toast('success', t('pushOffTitle'), t('pushOffBody'), 'push-off');
    } else {
      toast('error', t('saveFailedTitle'), t('saveFailedBody'), 'push-off-failed');
    }
  };

  const hint =
    view === 'unsupported' ? t('unsupportedBody') : view === 'notSetUp' ? t('notSetUpBody') : null;

  return (
    <ChannelCard icon="video" iconTint="text-icon-warning" title={t('push')}>
      <p aria-live="polite" className={cn('text-caption', STATE_TONE[view])}>
        {view === 'on' ? t('pushState.onDevice', { browser }) : t(`pushState.${view}`)}
      </p>
      {hint ? <p className="text-caption text-fg-secondary">{hint}</p> : null}
      {view === 'off' ? (
        <Button
          size="sm"
          onClick={() => setIsAsking(true)}
          isLoading={push.isBusy}
          loadingLabel={t('turningOn')}
          className="mt-1 self-start"
        >
          <ShellIcon name="bell" size={14} />
          {t('turnOn')}
        </Button>
      ) : null}
      {view === 'on' ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <TextButton
            onClick={() => void sendTest()}
            disabled={push.isTesting || push.isBusy}
            aria-busy={push.isTesting || undefined}
          >
            {push.isTesting ? t('sendingTest') : t('sendTest')}
          </TextButton>
          <TextButton
            onClick={() => void turnOff()}
            disabled={push.isBusy || push.isTesting}
            className="text-fg-secondary"
          >
            {t('turnOff')}
          </TextButton>
        </div>
      ) : null}
      <PushPopup
        open={isAsking}
        onTurnOn={() => void turnOn()}
        onDismiss={() => setIsAsking(false)}
      />
    </ChannelCard>
  );
}

const subscribeNever = () => () => {};

/** "Chrome" from this browser's user agent ("your browser" before it's known). */
export function useBrowserName() {
  return useSyncExternalStore(
    subscribeNever,
    () => describeDevice(navigator.userAgent).browser,
    () => describeDevice('').browser,
  );
}

const PUSH_POINTS = ['reminder', 'requests', 'messages'] as const;

/** "Get reminders on this computer" before the browser asks for permission. */
export function PushPopup({
  open,
  onTurnOn,
  onDismiss,
}: {
  open: boolean;
  onTurnOn: () => void;
  onDismiss: () => void;
}) {
  const t = useTranslations('Notifications.Preferences.PushPopup');
  const isPhone = !useMediaQuery('(min-width: 768px)', true);
  return (
    <Popup
      open={open}
      width="lg"
      title={isPhone ? t('titlePhone') : t('title')}
      description={t('body')}
      onDismiss={onDismiss}
    >
      <ul className="flex flex-col gap-2.5">
        {PUSH_POINTS.map((point) => (
          <li key={point} className="flex items-center gap-2 text-body-md text-fg">
            <ShellIcon name="check-circle" size={16} className="shrink-0 text-icon-success" />
            {t(`points.${point}`)}
          </li>
        ))}
      </ul>
      <p className="text-caption text-fg-secondary">{t('permission')}</p>
      <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
        <Button variant="secondary" size="md" onClick={onDismiss} className="max-md:h-11">
          {t('notNow')}
        </Button>
        <Button size="md" onClick={onTurnOn} className="gap-1.5 max-md:h-11">
          <ShellIcon name="bell" size={16} />
          {t('turnOn')}
        </Button>
      </div>
    </Popup>
  );
}

/** "Push notifications are blocked in this browser" with "I’ve allowed it" (design error state). */
export function PushBlockedBanner({ push }: { push: BrowserPush }) {
  const t = useTranslations('Notifications.Preferences');
  const recheck = async () => {
    if ((await push.recheck()) === 'blocked') {
      notify.error({
        id: 'push-still-blocked',
        title: t('stillBlockedTitle'),
        description: t('stillBlockedBody'),
        dismissLabel: t('dismiss'),
      });
    }
  };
  return (
    <div
      role="alert"
      className="flex animate-enter flex-col gap-3 rounded-xl border border-warning-subtle bg-warning-bg px-4 py-3 sm:flex-row sm:items-center"
    >
      <ShellIcon name="alert" size={20} className="shrink-0 text-icon-warning max-sm:hidden" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <p className="text-body-md font-medium text-fg">{t('blockedTitle')}</p>
        <p className="text-body-sm text-fg-secondary">{t('blockedBody')}</p>
      </div>
      <Button variant="secondary" size="md" onClick={() => void recheck()} className="gap-1.5">
        <ShellIcon name="refresh" size={16} />
        {t('recheck')}
      </Button>
    </div>
  );
}

/** One of the three channel cards over the table (In-app, Email, Push). */
export function ChannelCard({
  icon,
  iconTint,
  title,
  children,
}: {
  icon: 'bell' | 'mail' | 'video';
  iconTint: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-surface p-4"
    >
      <p className="flex items-center gap-2 text-body-md font-medium text-fg">
        <ShellIcon name={icon} size={16} className={iconTint} />
        {title}
      </p>
      {children}
    </section>
  );
}
