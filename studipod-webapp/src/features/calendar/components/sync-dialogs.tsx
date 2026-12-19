'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { useSyncedLine } from '@/features/settings/components/calendars/calendar-connections';
import { DisconnectCalendarDialog } from '@/features/settings/components/calendars/disconnect-calendar-dialog';
import { useCalendarConnect } from '@/features/settings/components/calendars/use-calendar-connect';
import { settingsHref } from '@/features/settings/lib/sections';
import { cn } from '@/lib/utilities/cn';

import { useCalendarStore } from '../lib/calendar-store';
import { useGoogleSync } from '../lib/use-google-sync';
import { CALENDAR_CARD } from './calendar-bits';

/**
 * The Google Calendar flows on the Calendar page, on the same connection as Settings ›
 * Connected accounts: Connect (or Reconnect after sync stopped) says what StudiPod does,
 * then "Continue with Google" opens Google and comes back to Calendar › Sync. Sync settings
 * shows the connection and Disconnect.
 */
export function useSyncFlow(): {
  openConnect: () => void;
  openSettings: () => void;
  openDisconnect: () => void;
  dialogs: ReactNode;
} {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const clearPreviewSync = useCalendarStore((state) => state.clearPreviewSync);
  const openDisconnect = () => {
    setIsSettingsOpen(false);
    setIsDisconnecting(true);
  };
  return {
    openConnect: () => setIsConnecting(true),
    openSettings: () => setIsSettingsOpen(true),
    openDisconnect,
    dialogs: (
      <>
        <ConnectGoogleDialog open={isConnecting} onClose={() => setIsConnecting(false)} />
        <SyncSettingsDialog
          open={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onDisconnect={openDisconnect}
        />
        <DisconnectCalendarDialog
          provider={isDisconnecting ? 'google' : null}
          onClose={() => setIsDisconnecting(false)}
          onDisconnected={clearPreviewSync}
        />
      </>
    ),
  };
}

function ConnectGoogleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Calendar.connect');
  const titleId = useId();
  const bodyId = useId();
  const sync = useGoogleSync();
  const clearPreviewSync = useCalendarStore((state) => state.clearPreviewSync);
  const connect = useCalendarConnect('calendar', { onConnected: onClose });
  const isBusy = connect.busy === 'google';

  const continueWithGoogle = () => {
    clearPreviewSync();
    connect.start('google');
  };

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={isBusy ? undefined : onClose}
      className="md:w-[500px]"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {sync.status === 'stopped' ? t('reconnectTitle') : t('title')}
        </h2>
        <CloseButton label={t('close')} onClick={onClose} isDisabled={isBusy} />
      </div>
      <p id={bodyId} className="text-body-md text-fg-secondary">
        {t('body')}
      </p>
      <ul className="flex flex-col gap-3 text-body-sm text-fg">
        {(['adds', 'updates', 'neverReads'] as const).map((key, index) => (
          <li
            key={key}
            className="flex animate-enter items-start gap-2.5"
            style={{ animationDelay: `${index * 40}ms` }}
          >
            <ShellIcon
              name={key === 'neverReads' ? 'lock' : 'check'}
              size={16}
              className="mt-0.5 shrink-0 text-icon-brand"
            />
            <span>{t(key)}</span>
          </li>
        ))}
      </ul>
      {sync.isAvailable ? (
        <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-fg-secondary">
          <ShellIcon name="info" size={16} className="mt-0.5 shrink-0" />
          <span>{t('note')}</span>
        </p>
      ) : (
        <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-fg-secondary">
          <ShellIcon name="info" size={16} className="mt-0.5 shrink-0" />
          <span>{t('unavailable')}</span>
        </p>
      )}
      {connect.problem ? (
        <p
          role="alert"
          className="flex animate-enter items-start gap-2 rounded-md bg-warning-bg px-3 py-2.5 text-body-sm text-fg"
        >
          <ShellIcon name="alert" size={16} className="mt-0.5 shrink-0 text-icon-warning" />
          <span>{connect.problem}</span>
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
        <Button
          variant="secondary"
          size="md"
          onClick={onClose}
          disabled={isBusy}
          className="max-md:h-12"
        >
          {t('cancel')}
        </Button>
        <Button
          size="md"
          onClick={continueWithGoogle}
          isLoading={isBusy}
          loadingLabel={t('opening')}
          disabled={!sync.isAvailable}
          className="max-md:h-12"
        >
          {t('continue')}
        </Button>
      </div>
    </Dialog>
  );
}

function SyncSettingsDialog({
  open,
  onClose,
  onDisconnect,
}: {
  open: boolean;
  onClose: () => void;
  onDisconnect: () => void;
}) {
  const t = useTranslations('Calendar.syncPanel');
  const titleId = useId();
  return (
    <Dialog open={open} labelledBy={titleId} onDismiss={onClose}>
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {t('title')}
        </h2>
        <CloseButton label={t('close')} onClick={onClose} />
      </div>
      <SyncSettingsPanel onDisconnect={onDisconnect} />
      <Button size="md" onClick={onClose} className="self-end max-md:h-12 max-md:w-full">
        {t('done')}
      </Button>
    </Dialog>
  );
}

/**
 * Google Calendar's status (design "Mobile / Sync calendar"): connected with the account and
 * when it last synced, or stopped with Reconnect; Disconnect, and the way to Outlook and the
 * rest in Settings. Used on the phone page and in the Sync settings popup.
 */
export function SyncSettingsPanel({
  onDisconnect,
  onReconnect,
  isCard = false,
}: {
  onDisconnect: () => void;
  onReconnect?: () => void;
  isCard?: boolean;
}) {
  const t = useTranslations('Calendar.syncPanel');
  const sync = useGoogleSync();
  const syncedLine = useSyncedLine();
  const isStopped = sync.status === 'stopped';
  const connection = sync.connection?.status === 'connected' ? sync.connection : null;
  let detail = t('connected');
  if (connection) {
    const synced = syncedLine(connection);
    detail = connection.accountEmail ? `${connection.accountEmail} · ${synced}` : synced;
  }

  return (
    <div className={cn('flex flex-col gap-4', isCard && cn(CALENDAR_CARD, 'p-4'))}>
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className={cn(
            'grid size-9 shrink-0 place-items-center rounded-full',
            isStopped ? 'bg-danger-bg text-icon-danger' : 'bg-success-bg text-icon-success',
          )}
        >
          <ShellIcon name={isStopped ? 'alert' : 'check'} size={18} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-body-md font-medium text-fg">{t('google')}</span>
          <span
            className={cn(
              'text-caption break-words',
              isStopped ? 'text-danger-fg' : 'text-success-fg',
            )}
          >
            {isStopped ? t('stopped') : detail}
          </span>
        </span>
        {isStopped && onReconnect ? (
          <Button size="sm" onClick={onReconnect} className="ml-auto">
            {t('reconnect')}
          </Button>
        ) : null}
      </div>
      <p className="text-body-sm text-fg-secondary">{t('oneWay')}</p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Link
          href={settingsHref('connected')}
          className="-mx-1 flex min-h-11 items-center rounded-sm px-1 text-body-md font-medium text-link hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-0"
        >
          {t('manage')}
        </Link>
        <button
          type="button"
          onClick={onDisconnect}
          aria-haspopup="dialog"
          className="-mx-1 min-h-11 cursor-pointer rounded-sm px-1 text-body-md font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-0"
        >
          {t('disconnect')}
        </button>
      </div>
    </div>
  );
}

function CloseButton({
  label,
  onClick,
  isDisabled = false,
}: {
  label: string;
  onClick: () => void;
  isDisabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDisabled}
      aria-label={label}
      className="-m-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
    >
      <ShellIcon name="x" size={18} />
    </button>
  );
}
