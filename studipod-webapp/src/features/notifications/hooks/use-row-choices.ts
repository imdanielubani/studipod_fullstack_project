'use client';

import { useTranslations } from 'next-intl';

import { notify } from '@/components/ui/toast';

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
 * One row's choices and how to change them: email and push from its saved groups, and a change
 * saves to every one of them. The switch moves at once; if the API refuses, it moves back with
 * an error toast. Channels that are always on or never sent don't change.
 */
export function useRowChoices(entry: NotificationRow) {
  const t = useTranslations('Notifications.Preferences');
  const preferences = usePreferences().data;
  const update = useUpdatePreferences();
  const saved = useSavedToast();

  const stateOf = (channel: Channel): ChannelState =>
    preferences ? channelState(entry, channel, preferences) : 'always';

  const set = (channel: Channel, isOn: boolean) => {
    if (channel === 'inApp' || !preferences || stateOf(channel) !== 'switch') return;
    update.mutate(rowChange(entry, channel, isOn), {
      onSuccess: saved,
      onError: () =>
        notify.error({
          id: 'notification-settings-failed',
          title: t('saveFailedTitle'),
          description: t('saveFailedBody'),
          dismissLabel: t('dismiss'),
        }),
    });
  };

  return {
    choices: preferences ? rowChoices(entry, preferences) : undefined,
    stateOf,
    set,
  };
}
