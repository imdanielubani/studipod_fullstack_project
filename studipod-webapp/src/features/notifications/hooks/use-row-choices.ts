'use client';

import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';

import type { PreferencesChange } from '../api';
import {
  channelState,
  rowChange,
  rowChoices,
  type Channel,
  type ChannelState,
  type NotificationRow,
} from '../lib/notification-rows';
import { usePreferences, useUpdatePreferences } from './use-notifications';

/** The "Changes saved" toast every choice on Settings › Notifications shows. */
export function useSavedToast() {
  const t = useTranslations('Notifications.Preferences');
  return () =>
    notify.success({
      id: 'notification-settings-saved',
      title: t('savedTitle'),
      description: t('savedBody'),
      dismissLabel: t('dismiss'),
    });
}

/**
 * Saves a preferences change: it shows at once, "Changes saved" when the API agrees, and if
 * the API refuses it moves back with an error toast.
 */
export function useSavePreferences() {
  const t = useTranslations('Notifications.Preferences');
  const update = useUpdatePreferences();
  const saved = useSavedToast();
  return (change: PreferencesChange) =>
    update.mutate(change, {
      onSuccess: saved,
      onError: () =>
        notify.error({
          id: 'notification-settings-failed',
          title: t('saveFailedTitle'),
          description: t('saveFailedBody'),
          dismissLabel: t('dismiss'),
        }),
    });
}

/**
 * One row's choices and how to change them: email and push from its saved groups, and a change
 * saves to every one of them. The switch moves at once; if the API refuses, it moves back with
 * an error toast. Channels that are always on or never sent don't change.
 */
export function useRowChoices(entry: NotificationRow) {
  const preferences = usePreferences().data;
  const save = useSavePreferences();

  const stateOf = (channel: Channel): ChannelState =>
    preferences ? channelState(entry, channel, preferences) : 'always';

  const set = (channel: Channel, isOn: boolean) => {
    if (channel === 'inApp' || !preferences || stateOf(channel) !== 'switch') return;
    save(rowChange(entry, channel, isOn));
  };

  return {
    choices: preferences ? rowChoices(entry, preferences) : undefined,
    stateOf,
    set,
  };
}
