'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';

import { Button } from '@/components/ui/button';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import type { CalendarConnection, CalendarProvider } from '../../api/account';
import { useCalendarConnections } from '../../hooks/use-account';
import { formatWhen } from '../../lib/account-format';
import { LoadFailed } from '../sections/load-failed';
import {
  Hint,
  Note,
  Pill,
  SettingRow,
  SettingsCard,
  SettingsSkeleton,
  TextButton,
} from '../settings-ui';
import { DisconnectCalendarDialog } from './disconnect-calendar-dialog';
import { useCalendarConnect } from './use-calendar-connect';

/** "Last synced today 8:12 AM", "Last synced yesterday", "Not synced yet". */
export function useSyncedLine(): (connection: CalendarConnection, now?: Date) => string {
  const t = useTranslations('Settings.Calendars');
  return (connection, now = new Date()) => {
    if (!connection.lastSyncedAt) return t('notSynced');
    const when = formatWhen(connection.lastSyncedAt, now);
    if (when.kind === 'today') return t('syncedToday', { time: when.text });
    if (when.kind === 'yesterday') return t('syncedYesterday');
    return t('syncedOn', { date: when.text });
  };
}

/**
 * Settings › Connected accounts › Calendars: Google Calendar and Outlook. Connecting sends
 * the browser to Google or Microsoft and back here; StudiPod then adds confirmed sessions,
 * keeps them up to date and removes cancelled ones. It never reads the calendar.
 */
export function CalendarConnections() {
  const t = useTranslations('Settings.Calendars');
  const titleId = useId();
  const connections = useCalendarConnections();
  const connect = useCalendarConnect('settings');
  const [toDisconnect, setToDisconnect] = useState<CalendarProvider | null>(null);

  return (
    <SettingsCard title={t('title')} subtitle={t('subtitle')} titleId={titleId}>
      {connections.isPending ? (
        <SettingsSkeleton />
      ) : connections.isError ? (
        <LoadFailed onRetry={() => void connections.refetch()} />
      ) : (
        <ul aria-labelledby={titleId} className="-my-1 flex flex-col">
          {connections.data.map((connection, index) => (
            <li
              key={connection.provider}
              className="animate-enter border-line py-3 not-first:border-t"
              style={{ animationDelay: `${index * 40}ms` }}
            >
              <CalendarRow
                connection={connection}
                isBusy={connect.busy === connection.provider}
                isLocked={connect.busy !== null && connect.busy !== connection.provider}
                onConnect={() => connect.start(connection.provider)}
                onDisconnect={() => setToDisconnect(connection.provider)}
              />
            </li>
          ))}
        </ul>
      )}
      {connect.problem ? (
        <Note tone="warning" icon="alert">
          <span role="alert">{connect.problem}</span>
        </Note>
      ) : null}
      <Hint className="border-t border-line pt-3">{t('hint')}</Hint>
      <DisconnectCalendarDialog provider={toDisconnect} onClose={() => setToDisconnect(null)} />
    </SettingsCard>
  );
}

export function CalendarRow({
  connection,
  isBusy,
  isLocked,
  onConnect,
  onDisconnect,
}: {
  connection: CalendarConnection;
  isBusy: boolean;
  /** Another calendar is being connected. */
  isLocked: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
}) {
  const t = useTranslations('Settings.Calendars');
  const syncedLine = useSyncedLine();
  const name = t(connection.provider);
  const isBroken = connection.status === 'broken';

  let description: string = t('notConnected');
  let action = (
    <Button
      variant="secondary"
      size="md"
      onClick={onConnect}
      isLoading={isBusy}
      loadingLabel={t('connecting')}
      disabled={isLocked}
      aria-label={t('connectLabel', { calendar: name })}
    >
      {t('connect')}
    </Button>
  );

  if (!connection.available && connection.status === 'not_connected') {
    description = t('unavailableBody');
    action = <Pill tone="neutral">{t('unavailable')}</Pill>;
  } else if (connection.status === 'connected') {
    const synced = syncedLine(connection);
    description = connection.accountEmail
      ? t('connectedLine', { email: connection.accountEmail, synced })
      : synced;
    action = (
      <TextButton
        tone="danger"
        onClick={onDisconnect}
        aria-label={t('disconnectLabel', { calendar: name })}
        aria-haspopup="dialog"
      >
        {t('disconnect')}
      </TextButton>
    );
  } else if (isBroken) {
    description = t('broken');
    action = (
      <span className="flex shrink-0 flex-col items-end gap-1.5">
        <Button
          size="md"
          onClick={onConnect}
          isLoading={isBusy}
          loadingLabel={t('connecting')}
          disabled={isLocked || !connection.available}
          aria-label={t('reconnectLabel', { calendar: name })}
        >
          {t('reconnect')}
        </Button>
        <TextButton
          tone="danger"
          onClick={onDisconnect}
          aria-label={t('disconnectLabel', { calendar: name })}
          aria-haspopup="dialog"
        >
          {t('disconnect')}
        </TextButton>
      </span>
    );
  }

  return (
    <SettingRow
      leading={
        <span
          className={cn(
            'grid size-10 shrink-0 place-items-center rounded-full',
            isBroken ? 'bg-warning-bg text-icon-warning' : 'bg-subtle text-icon-strong',
          )}
        >
          <ShellIcon name={isBroken ? 'alert' : 'calendar'} size={18} />
        </span>
      }
      title={
        <span className="flex flex-wrap items-center gap-2">
          {name}
          {connection.status === 'connected' ? <Pill tone="success">{t('connected')}</Pill> : null}
          {isBroken ? <Pill tone="warning">{t('stopped')}</Pill> : null}
        </span>
      }
      description={description}
      action={action}
    />
  );
}
