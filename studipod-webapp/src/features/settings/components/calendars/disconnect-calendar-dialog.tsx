'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Checkbox } from '@/components/ui/checkbox';

import type { CalendarProvider } from '../../api/account';
import { useDisconnectCalendar } from '../../hooks/use-account';
import { AsyncConfirmPopup } from '../dialogs/async-confirm-popup';
import { useLastValue } from '../dialogs/popup';
import { useSettingsToast } from '../settings-ui';

/**
 * Disconnect Google Calendar or Outlook. "Also remove StudiPod sessions from this calendar"
 * starts ticked: unticked, the sessions already added stay where they are.
 */
export function DisconnectCalendarDialog({
  provider,
  onClose,
  onDisconnected,
}: {
  /** The calendar to disconnect; null keeps the popup closed. */
  provider: CalendarProvider | null;
  onClose: () => void;
  onDisconnected?: () => void;
}) {
  const t = useTranslations('Settings.Calendars');
  const tc = useTranslations('Settings.Common');
  const toast = useSettingsToast();
  const disconnect = useDisconnectCalendar();
  const [removeEvents, setRemoveEvents] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  const shown = useLastValue(provider);
  const calendar = shown ? t(shown) : '';
  // Each time it opens: ticked again, and no old problem.
  const [openedFor, setOpenedFor] = useState(provider);
  if (openedFor !== provider) {
    setOpenedFor(provider);
    if (provider) {
      setRemoveEvents(true);
      setProblem(null);
    }
  }

  return (
    <AsyncConfirmPopup
      open={provider !== null}
      title={t('Disconnect.title', { calendar })}
      description={t('Disconnect.body', { calendar })}
      cancelLabel={tc('cancel')}
      confirmLabel={t('Disconnect.submit')}
      confirmingLabel={t('Disconnect.busy')}
      tone="danger"
      isBusy={disconnect.isPending}
      problem={problem}
      onCancel={onClose}
      onConfirm={() => {
        if (!provider) return;
        const name = t(provider);
        disconnect.mutate(
          { provider, removeEvents },
          {
            onSuccess: () => {
              onClose();
              onDisconnected?.();
              toast(
                'calendar-disconnected',
                t('Disconnect.doneTitle', { calendar: name }),
                removeEvents ? t('Disconnect.doneBody') : t('Disconnect.doneBodyKept'),
              );
            },
            onError: () => setProblem(t('Disconnect.failed')),
          },
        );
      }}
    >
      <Checkbox
        label={t('Disconnect.removeEvents')}
        checked={removeEvents}
        disabled={disconnect.isPending}
        onChange={(event) => setRemoveEvents(event.target.checked)}
      />
    </AsyncConfirmPopup>
  );
}
