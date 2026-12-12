'use client';

import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { notify } from '@/components/ui/toast';
import { ShellIcon } from '@/features/app-shell/components/shell-icon';
import { cn } from '@/lib/utilities/cn';

import { useCalendarStore, type SyncSettings } from '../lib/calendar-store';
import { CALENDAR_CARD } from './calendar-bits';

/**
 * The Google Calendar flows: Connect (or Reconnect after sync stopped) asks what StudiPod
 * may do, then "Continue with Google" connects; Sync settings changes those choices or
 * disconnects. UI only: no Google screen opens and nothing is sent.
 */
export function useSyncFlow(): {
  openConnect: () => void;
  openSettings: () => void;
  dialogs: ReactNode;
} {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  return {
    openConnect: () => setIsConnecting(true),
    openSettings: () => setIsSettingsOpen(true),
    dialogs: (
      <>
        <ConnectGoogleDialog open={isConnecting} onClose={() => setIsConnecting(false)} />
        <SyncSettingsDialog open={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
      </>
    ),
  };
}

export function useConnectedToast(): (settings: SyncSettings) => void {
  const t = useTranslations('Calendar.toasts');
  return (settings) =>
    notify.success({
      id: 'google-calendar-connected',
      title: t('connectedTitle'),
      description: settings.blockBusy ? t('connectedBody') : t('connectedBodyNoBusy'),
      dismissLabel: t('dismiss'),
    });
}

function ConnectGoogleDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('Calendar.connect');
  const titleId = useId();
  const bodyId = useId();
  const sync = useCalendarStore((state) => state.sync);
  const saved = useCalendarStore((state) => state.settings);
  const connect = useCalendarStore((state) => state.connect);
  const showConnected = useConnectedToast();
  const [choices, setChoices] = useState<SyncSettings>(saved);
  // Start from the saved choices each time it opens.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (open) setChoices(saved);
  }

  const set = (key: keyof SyncSettings) => (value: boolean) =>
    setChoices((current) => ({ ...current, [key]: value }));

  const continueWithGoogle = () => {
    connect(choices);
    onClose();
    showConnected(choices);
  };

  return (
    <Dialog
      open={open}
      labelledBy={titleId}
      describedBy={bodyId}
      onDismiss={onClose}
      className="md:w-[500px]"
    >
      <div className="flex items-start justify-between gap-4">
        <h2 id={titleId} className="text-h3 font-semibold text-fg">
          {sync === 'stopped' ? t('reconnectTitle') : t('title')}
        </h2>
        <CloseButton label={t('close')} onClick={onClose} />
      </div>
      <p id={bodyId} className="text-body-md text-fg-secondary">
        {t('body')}
      </p>
      <div className="flex flex-col gap-4">
        <Switch
          label={t('sessions')}
          description={t('sessionsBody')}
          checked={choices.addSessions}
          onChange={set('addSessions')}
        />
        <Switch
          label={t('examDays')}
          description={t('examDaysBody')}
          checked={choices.addExamDays}
          onChange={set('addExamDays')}
        />
        <Switch
          label={t('busy')}
          description={t('busyBody')}
          checked={choices.blockBusy}
          onChange={set('blockBusy')}
        />
      </div>
      <p className="flex items-start gap-2 rounded-md bg-subtle px-3 py-2.5 text-body-sm text-fg-secondary">
        <ShellIcon name="info" size={16} className="mt-0.5 shrink-0" />
        <span>{t('note')}</span>
      </p>
      <div className="flex flex-col-reverse gap-3 md:flex-row md:justify-end">
        <Button variant="secondary" size="md" onClick={onClose} className="max-md:h-12">
          {t('cancel')}
        </Button>
        <Button size="md" onClick={continueWithGoogle} className="max-md:h-12">
          {t('continue')}
        </Button>
      </div>
    </Dialog>
  );
}

function SyncSettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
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
      <SyncSettingsPanel onDisconnected={onClose} />
      <Button size="md" onClick={onClose} className="self-end max-md:h-12 max-md:w-full">
        {t('done')}
      </Button>
    </Dialog>
  );
}

/**
 * Google Calendar's status with its three switches and Disconnect (design "Mobile / Sync
 * calendar"). Used on the phone page and in the Sync settings popup.
 */
export function SyncSettingsPanel({
  onDisconnected,
  onReconnect,
  isCard = false,
}: {
  onDisconnected?: () => void;
  onReconnect?: () => void;
  isCard?: boolean;
}) {
  const t = useTranslations('Calendar.syncPanel');
  const tToast = useTranslations('Calendar.toasts');
  const sync = useCalendarStore((state) => state.sync);
  const settings = useCalendarStore((state) => state.settings);
  const setSetting = useCalendarStore((state) => state.setSetting);
  const disconnect = useCalendarStore((state) => state.disconnect);
  const isStopped = sync === 'stopped';

  const disconnectGoogle = () => {
    disconnect();
    onDisconnected?.();
    notify.success({
      id: 'google-calendar-disconnected',
      title: tToast('disconnectedTitle'),
      description: tToast('disconnectedBody'),
      dismissLabel: tToast('dismiss'),
    });
  };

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
          <span className={cn('text-caption', isStopped ? 'text-danger-fg' : 'text-success-fg')}>
            {isStopped ? t('stopped') : t('connected')}
          </span>
        </span>
        {isStopped && onReconnect ? (
          <Button size="sm" onClick={onReconnect} className="ml-auto">
            {t('reconnect')}
          </Button>
        ) : null}
      </div>
      <Switch
        label={t('sessions')}
        checked={settings.addSessions}
        onChange={(value) => setSetting('addSessions', value)}
      />
      <Switch
        label={t('examDays')}
        checked={settings.addExamDays}
        onChange={(value) => setSetting('addExamDays', value)}
      />
      <Switch
        label={t('busy')}
        checked={settings.blockBusy}
        onChange={(value) => setSetting('blockBusy', value)}
      />
      <button
        type="button"
        onClick={disconnectGoogle}
        className="-mx-1 min-h-11 cursor-pointer self-start rounded-sm px-1 text-body-md font-medium text-danger-fg hover:underline focus-visible:shadow-focus focus-visible:outline-none md:min-h-0"
      >
        {t('disconnect')}
      </button>
    </div>
  );
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="-m-1.5 grid size-9 shrink-0 cursor-pointer place-items-center rounded-md text-icon-strong transition-colors duration-150 hover:bg-subtle focus-visible:shadow-focus focus-visible:outline-none"
    >
      <ShellIcon name="x" size={18} />
    </button>
  );
}
