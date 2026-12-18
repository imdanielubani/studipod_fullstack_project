'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SHELL_ROUTES } from '@/features/app-shell/lib/navigation';
import { PhoneTitle } from '@/features/settings/components/settings-frame';
import { SettingsSkeleton } from '@/features/settings/components/settings-ui';
import type { SettingsPreview } from '@/features/settings/lib/sample-settings';
import { settingsHref } from '@/features/settings/lib/sections';
import { useMediaQuery } from '@/hooks/use-media-query';
import { useSessionStore } from '@/stores/session-store';

import type { NotificationPreferences as Preferences, PreferencesChange } from '../api';
import { useBrowserPush } from '../hooks/use-browser-push';
import { notificationsApi, usePreferences, useUpdatePreferences } from '../hooks/use-notifications';
import { findRow, useNotificationRows } from '../lib/notification-rows';
import { resyncPush } from '../lib/web-push';
import { NotificationTable, PhoneNotificationList, PhoneRowDetail } from './notification-table';
import {
  ChannelCard,
  PushBlockedBanner,
  PushChannelCard,
  PushPopup,
  pushViewOf,
  useBrowserName,
} from './push-channel';
import { QuietHoursCard } from './quiet-hours-card';

const TABLET_UP = '(min-width: 768px)';

/**
 * Settings › Notifications (design "Notification settings", 17 Dec 2026): the three channels,
 * then in-app, email and push for each kind of notification, then quiet hours. Push and quiet
 * hours save to the account, and so does push for Feed activity; the other choices for each
 * kind of notification are kept on this screen for now. Phones list each kind, and each opens
 * its own page (`?row=`).
 */
export function NotificationPreferences({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Notifications.Preferences');
  const query = usePreferences();
  const update = useUpdatePreferences();
  const push = useBrowserPush();
  const tn = useTranslations('Settings.Nav.items');
  const isPhone = !useMediaQuery(TABLET_UP, true);
  const openRow = findRow(useSearchParams().get('row'));
  const email = useSessionStore((state) => state.session?.candidate.email ?? '');
  const startRows = useNotificationRows((state) => state.startFor);
  useEffect(() => {
    if (query.data) startRows(email || 'guest', query.data);
  }, [query.data, email, startRows]);

  // A subscription this browser already has goes to the API again (it may have been renewed).
  const isPushOn = push.state === 'on';
  useEffect(() => {
    if (!isPushOn) return;
    void (async () => {
      try {
        await resyncPush(await notificationsApi());
      } catch {
        // The next visit tries again; the switch already shows what the browser has.
      }
    })();
  }, [isPushOn]);

  const save = (change: PreferencesChange) =>
    update.mutate(change, {
      onSuccess: () =>
        notify.success({
          id: 'notification-settings-saved',
          title: t('savedTitle'),
          description: t('savedBody'),
          dismissLabel: t('dismiss'),
        }),
      onError: () =>
        notify.error({
          id: 'notification-settings-failed',
          title: t('saveFailedTitle'),
          description: t('saveFailedBody'),
          dismissLabel: t('dismiss'),
        }),
    });

  if (preview === 'loading' || (query.isPending && preview !== 'error')) {
    return <SettingsSkeleton />;
  }
  if (preview === 'error' || !query.data) {
    return <PreferencesError onRetry={() => void query.refetch()} isRetrying={query.isFetching} />;
  }

  const preferences = query.data;
  const view = pushViewOf(preferences, push.state);
  const pushColumn = {
    isOn: view === 'on',
    isAvailable: view !== 'notSetUp',
    hasNote: view === 'off' || view === 'blocked',
  };
  if (isPhone && openRow) {
    return <PhoneRowDetail entry={openRow} email={email} isPushOn={view === 'on'} />;
  }

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      <h2 className="sr-only">{t('title')}</h2>

      {view === 'blocked' ? <PushBlockedBanner push={push} /> : null}

      <PhoneTitle title={tn('notifications')} backHref={SHELL_ROUTES.settings} />
      <div className="grid gap-3 max-md:hidden @2xl:grid-cols-3">
        <ChannelCard icon="bell" iconTint="text-icon-brand" title={t('inApp')}>
          <p className="text-caption text-fg-secondary">{t('inAppBody')}</p>
        </ChannelCard>
        <EmailCard email={email} />
        <PushChannelCard preferences={preferences} push={push} />
      </div>
      <PhoneChannels email={email} preferences={preferences} push={push} />

      {isPhone ? <PhoneNotificationList /> : <NotificationTable push={pushColumn} />}

      <QuietHoursCard
        quietHours={preferences.quietHours}
        onChange={(quietHours) => save({ quietHours })}
      />
    </div>
  );
}

function EmailCard({ email }: { email: string }) {
  const t = useTranslations('Notifications.Preferences');
  return (
    <ChannelCard icon="mail" iconTint="text-icon-brand" title={t('email')}>
      <p className="truncate text-caption text-fg-secondary">{t('emailVerified', { email })}</p>
      <Link
        href={settingsHref('personal')}
        className="self-start rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('changeEmail')}
      </Link>
    </ChannelCard>
  );
}

function PreferencesError({ onRetry, isRetrying }: { onRetry: () => void; isRetrying: boolean }) {
  const t = useTranslations('Notifications.Preferences');
  return (
    <div
      role="alert"
      className="flex animate-enter flex-col items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-10 text-center"
    >
      <ShellIcon name="alert" size={24} className="text-icon-danger" />
      <p className="text-body-md font-semibold text-fg">{t('errorTitle')}</p>
      <p className="max-w-[340px] text-body-sm text-fg-secondary">{t('errorBody')}</p>
      <Button variant="secondary" size="md" onClick={onRetry} isLoading={isRetrying}>
        {isRetrying ? null : <ShellIcon name="refresh" size={16} />}
        {t('retry')}
      </Button>
    </div>
  );
}

/** Phones: one card with In-app, Email and Push (design "Push · Off on this phone · Turn on"). */
function PhoneChannels({
  email,
  preferences,
  push,
}: {
  email: string;
  preferences: Preferences;
  push: ReturnType<typeof useBrowserPush>;
}) {
  const t = useTranslations('Notifications.Preferences');
  const view = pushViewOf(preferences, push.state);
  const browser = useBrowserName();
  const [isAsking, setIsAsking] = useState(false);
  const turnOn = async () => {
    setIsAsking(false);
    const publicKey = preferences.push.publicKey;
    if (!publicKey) return;
    const result = await push.turnOn(publicKey);
    const toast = (kind: 'success' | 'error', title: string, description: string) =>
      notify[kind]({ id: 'push-on', title, description, dismissLabel: t('dismiss') });
    if (result === 'on') toast('success', t('pushOnTitle'), t('pushOnBodyDevice', { browser }));
    if (result === 'dismissed') toast('success', t('dismissedTitle'), t('dismissedBody'));
    if (result === 'failed') toast('error', t('pushFailedTitle'), t('pushFailedBody'));
  };
  const pushLine = view === 'off' ? t('pushState.offPhone') : t(`pushState.${view}`);
  return (
    <section
      aria-label={t('title')}
      className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 md:hidden"
    >
      <PhoneChannel icon="bell" title={t('inApp')} line={t('inAppPhone')} />
      <PhoneChannel icon="mail" title={t('email')} line={email} />
      <div className="flex items-center gap-3">
        <PhoneChannel
          icon="video"
          title={t('push')}
          line={pushLine}
          lineClassName={view === 'on' ? 'text-success-fg' : 'text-warning-fg'}
        />
        {view === 'off' ? (
          <Button
            size="md"
            onClick={() => setIsAsking(true)}
            isLoading={push.isBusy}
            loadingLabel={t('turningOn')}
          >
            {t('turnOn')}
          </Button>
        ) : null}
      </div>
      <PushPopup
        open={isAsking}
        onTurnOn={() => void turnOn()}
        onDismiss={() => setIsAsking(false)}
      />
    </section>
  );
}

function PhoneChannel({
  icon,
  title,
  line,
  lineClassName = 'text-fg-secondary',
}: {
  icon: 'bell' | 'mail' | 'video';
  title: string;
  line: string;
  lineClassName?: string;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-start gap-3">
      <ShellIcon
        name={icon}
        size={18}
        className={icon === 'video' ? 'mt-0.5 text-icon-warning' : 'mt-0.5 text-icon-brand'}
      />
      <div className="flex min-w-0 flex-col">
        <p className="text-body-md font-medium text-fg">{title}</p>
        <p
          aria-live={icon === 'video' ? 'polite' : undefined}
          className={`truncate text-caption ${lineClassName}`}
        >
          {line}
        </p>
      </div>
    </div>
  );
}
