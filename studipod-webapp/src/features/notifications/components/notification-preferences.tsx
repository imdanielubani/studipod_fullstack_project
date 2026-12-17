'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { Button } from '@/components/ui/button';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { SettingsSkeleton } from '@/features/settings/components/settings-ui';
import type { SettingsPreview } from '@/features/settings/lib/sample-settings';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';
import { useSessionStore } from '@/stores/session-store';

import type {
  GroupPreference,
  NotificationPreferences as Preferences,
  PreferencesChange,
} from '../api';
import { useBrowserPush } from '../hooks/use-browser-push';
import { notificationsApi, usePreferences, useUpdatePreferences } from '../hooks/use-notifications';
import { resyncPush } from '../lib/web-push';
import { ChannelCard, PushBlockedBanner, PushChannelCard, pushViewOf } from './push-channel';
import { QuietHoursCard } from './quiet-hours-card';

/**
 * Settings › Notifications (design 22 "Notification settings"): the three channels, then
 * email and push for each group of messages, then quiet hours. Every change saves at once,
 * shows straight away and is put back with a toast if the API refuses it. Account messages are
 * always sent.
 */
export function NotificationPreferences({ preview }: { preview: SettingsPreview }) {
  const t = useTranslations('Notifications.Preferences');
  const query = usePreferences();
  const update = useUpdatePreferences();
  const push = useBrowserPush();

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

  return (
    <div className="flex animate-fade-in flex-col gap-4">
      {/* Tablet and desktop show this line under the page's name; phones show it here. */}
      <header className="flex flex-col gap-1 md:hidden">
        <h2 className="sr-only">{t('title')}</h2>
        <p className="text-body-md text-fg-secondary">{t('subtitle')}</p>
      </header>

      {view === 'blocked' ? <PushBlockedBanner push={push} /> : null}

      <div className="grid gap-3 @2xl:grid-cols-3">
        <ChannelCard icon="bell" iconTint="text-icon-brand" title={t('inApp')}>
          <p className="text-caption text-fg-secondary">{t('inAppBody')}</p>
        </ChannelCard>
        <EmailCard />
        <PushChannelCard preferences={preferences} push={push} />
      </div>

      <GroupsTable
        preferences={preferences}
        isPushOn={view === 'on'}
        isPushAvailable={view !== 'notSetUp'}
        hasPushNote={view === 'off' || view === 'blocked'}
        onChange={(entry) => save({ groups: [entry] })}
      />

      <QuietHoursCard
        quietHours={preferences.quietHours}
        onChange={(quietHours) => save({ quietHours })}
      />
    </div>
  );
}

function EmailCard() {
  const t = useTranslations('Notifications.Preferences');
  const email = useSessionStore((state) => state.session?.candidate.email ?? '');
  return (
    <ChannelCard icon="mail" iconTint="text-icon-brand" title={t('email')}>
      <p className="truncate text-caption text-fg-secondary">{email}</p>
      <Link
        href={settingsHref('personal')}
        className="self-start rounded-sm text-body-sm font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none"
      >
        {t('changeEmail')}
      </Link>
    </ChannelCard>
  );
}

type GroupsTableProps = {
  preferences: Preferences;
  isPushOn: boolean;
  isPushAvailable: boolean;
  /** Push can work here once it is turned on (or allowed). */
  hasPushNote: boolean;
  onChange: (entry: { group: GroupPreference['group']; email?: boolean; push?: boolean }) => void;
};

const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_56px_56px] items-center gap-x-4 md:gap-x-8';

/** Email and push for each group (design table "What · In-app · Email · Push"). */
function GroupsTable({
  preferences,
  isPushOn,
  isPushAvailable,
  hasPushNote,
  onChange,
}: GroupsTableProps) {
  const t = useTranslations('Notifications.Preferences');
  return (
    <section
      aria-label={t('what')}
      className="overflow-hidden rounded-2xl border border-line bg-surface"
    >
      <div
        aria-hidden
        className={cn(
          COLUMNS,
          'border-b border-line px-4 py-2.5 text-[11px] leading-4 font-semibold tracking-[0.88px] text-fg-tertiary uppercase md:px-5',
        )}
      >
        <span>{t('what')}</span>
        <span className="text-center">{t('email')}</span>
        <span className="text-center">{t('push')}</span>
      </div>
      <ul>
        {preferences.groups.map((entry) => {
          const title = t(`groups.${entry.group}.title`);
          return (
            <li
              key={entry.group}
              className={cn(COLUMNS, 'border-b border-line px-4 py-3 last:border-b-0 md:px-5')}
            >
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-body-md font-medium text-fg">{title}</p>
                <p className="text-body-sm text-fg-secondary">{t(`groups.${entry.group}.body`)}</p>
              </div>
              {entry.canChange ? (
                <>
                  <ChannelSwitch
                    label={t('switchLabel', { channel: t('email'), group: title })}
                    checked={entry.email}
                    onChange={(email) => onChange({ group: entry.group, email })}
                  />
                  <ChannelSwitch
                    label={t('switchLabel', { channel: t('push'), group: title })}
                    checked={entry.push}
                    isMuted={!isPushOn}
                    disabled={!isPushAvailable}
                    onChange={(push) => onChange({ group: entry.group, push })}
                  />
                </>
              ) : (
                <>
                  <Always label={t('always')} />
                  <Always label={t('always')} />
                </>
              )}
            </li>
          );
        })}
      </ul>
      {hasPushNote ? (
        <p className="flex items-start gap-2 border-t border-line bg-canvas px-4 py-2.5 text-caption text-fg-secondary md:px-5">
          <ShellIcon name="info" size={14} className="mt-px text-icon" />
          {t('pushNote')}
        </p>
      ) : null}
    </section>
  );
}

function Always({ label }: { label: string }) {
  return (
    <span className="flex items-center justify-center gap-1 text-caption text-fg-secondary">
      <ShellIcon name="check" size={12} className="text-icon" />
      {label}
    </span>
  );
}

/** A bare switch for a table cell, named by its row and column. */
function ChannelSwitch({
  label,
  checked,
  onChange,
  disabled = false,
  isMuted = false,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Saved, but not working yet (push is off in this browser). */
  isMuted?: boolean;
}) {
  return (
    <span className="flex justify-center">
      <button
        type="button"
        role="switch"
        aria-label={label}
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative grid h-11 w-12 shrink-0 cursor-pointer place-items-center rounded-full',
          'focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'relative h-6 w-10 rounded-full transition-[background-color,opacity] duration-160 ease-out',
            checked ? 'bg-action-primary' : 'bg-line-strong',
            isMuted && 'opacity-50',
          )}
        >
          <span
            className={cn(
              'absolute top-0.5 left-0.5 size-5 rounded-full bg-surface shadow-elevation-xs transition-transform duration-160 ease-out',
              checked && 'translate-x-4',
            )}
          />
        </span>
      </button>
    </span>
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
